import { randomUUID } from "node:crypto";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";

const hasDatabase = Boolean(process.env.TEST_DATABASE_URL);

describe.skipIf(!hasDatabase)("administrator password reset and unlock", () => {
  let prisma: typeof import("@/lib/db").prisma;
  let hashPassword: typeof import("@/lib/security/password").hashPassword;
  let verifyPassword: typeof import("@/lib/security/password").verifyPassword;
  let checkPasswordPolicy: typeof import("@/lib/security/password").checkPasswordPolicy;
  let companyA = "";
  let companyB = "";
  let actorId = "";
  const targetIds: string[] = [];

  beforeAll(async () => {
    ({ prisma } = await import("@/lib/db"));
    ({ hashPassword, verifyPassword, checkPasswordPolicy } = await import("@/lib/security/password"));
    const stamp = Date.now();
    const a = await prisma.company.create({
      data: {
        name: "Admin Reset A",
        slug: `admin-reset-a-${stamp}`,
        max_employees: 10,
        time_zone: "Africa/Cairo",
        contact_phone: "+20 100 000 0000",
        contact_email: "reset-a@example.com",
        verify_base_url: `https://reset-a-${stamp}.example.com`,
      },
    });
    const b = await prisma.company.create({
      data: {
        name: "Admin Reset B",
        slug: `admin-reset-b-${stamp}`,
        max_employees: 10,
        time_zone: "Africa/Cairo",
        contact_phone: "+20 100 000 0001",
        contact_email: "reset-b@example.com",
        verify_base_url: `https://reset-b-${stamp}.example.com`,
      },
    });
    companyA = a.id;
    companyB = b.id;
    const actor = await prisma.adminUser.create({
      data: {
        company_id: companyA,
        name: "Reset Actor",
        email: `reset-actor-${stamp}@example.com`,
        password_hash: await hashPassword("Actor!Password2026"),
        role: "SUPER_ADMIN",
        must_change_password: false,
      },
    });
    actorId = actor.id;
  });

  afterEach(async () => {
    if (targetIds.length === 0) return;
    await prisma.auditLog.deleteMany({ where: { entity_id: { in: targetIds } } });
    await prisma.userSession.deleteMany({ where: { admin_id: { in: targetIds } } });
    await prisma.recoveryCode.deleteMany({ where: { admin_id: { in: targetIds } } });
    await prisma.adminUser.deleteMany({ where: { id: { in: targetIds } } });
    targetIds.length = 0;
  });

  afterAll(async () => {
    await prisma.auditLog.deleteMany({ where: { admin_id: actorId } });
    await prisma.adminUser.deleteMany({ where: { company_id: { in: [companyA, companyB] } } });
    await prisma.company.deleteMany({ where: { id: { in: [companyA, companyB] } } });
    await prisma.$disconnect();
  });

  interface TargetOptions {
    companyId?: string;
    password?: string;
    isActive?: boolean;
    totpEnabled?: boolean;
    failedLogins?: number;
    lockedUntil?: Date | null;
  }

  async function createTarget(options: TargetOptions = {}) {
    const target = await prisma.adminUser.create({
      data: {
        company_id: options.companyId ?? companyA,
        name: "Reset Target",
        email: `reset-target-${randomUUID()}@example.com`,
        password_hash: await hashPassword(options.password ?? "Old!Password2026"),
        role: "ADMIN",
        must_change_password: false,
        is_active: options.isActive ?? true,
        totp_enabled: options.totpEnabled ?? false,
        totp_secret: options.totpEnabled ? "encrypted-totp-secret" : null,
        failed_logins: options.failedLogins ?? 0,
        locked_until: options.lockedUntil ?? null,
      },
    });
    targetIds.push(target.id);
    return target;
  }

  it("generates a policy-compliant password, forces a change, clears lockout and revokes sessions", async () => {
    const { resetAdminPassword } = await import("@/lib/services/admins");
    const target = await createTarget({
      totpEnabled: true,
      failedLogins: 4,
      lockedUntil: new Date(Date.now() + 10 * 60 * 1000),
    });
    await prisma.userSession.createMany({
      data: [1, 2].map(() => ({
        admin_id: target.id,
        jti: randomUUID(),
        ip_hash: "ip-hash",
        expires_at: new Date(Date.now() + 3_600_000),
      })),
    });

    const result = await resetAdminPassword(companyA, target.id, {}, actorId, null);

    expect(result.generated).toBe(true);
    expect(result.twoFactorReset).toBe(false);
    expect(result.password).toHaveLength(16);
    expect(checkPasswordPolicy(result.password)).toBeNull();

    const updated = await prisma.adminUser.findUniqueOrThrow({ where: { id: target.id } });
    expect(updated.password_hash).not.toBe(target.password_hash);
    expect(await verifyPassword(updated.password_hash, result.password)).toBe(true);
    expect(updated.must_change_password).toBe(true);
    expect(updated.failed_logins).toBe(0);
    expect(updated.locked_until).toBeNull();
    expect(updated.totp_enabled).toBe(true);
    expect(updated.totp_secret).toBe("encrypted-totp-secret");
    expect(await prisma.userSession.count({ where: { admin_id: target.id, revoked_at: null } })).toBe(0);

    const audit = await prisma.auditLog.findFirstOrThrow({
      where: { admin_id: actorId, action: "admin.password_reset", entity_id: target.id },
    });
    expect(audit.entity).toBe("AdminUser");
    const metadata = audit.metadata as Record<string, unknown>;
    expect(metadata).toMatchObject({ email: target.email, twoFactorReset: false, generated: true });
    expect(Object.keys(metadata)).not.toContain("password");
    expect(JSON.stringify(metadata)).not.toContain(result.password);
    expect(JSON.stringify(metadata)).not.toContain(updated.password_hash);
  });

  it("accepts a typed password and leaves two-factor authentication alone", async () => {
    const { resetAdminPassword } = await import("@/lib/services/admins");
    const target = await createTarget({ totpEnabled: true });

    const result = await resetAdminPassword(
      companyA,
      target.id,
      { newPassword: "Custom!Password2026" },
      actorId,
      null,
    );

    expect(result.generated).toBe(false);
    expect(result.twoFactorReset).toBe(false);
    const updated = await prisma.adminUser.findUniqueOrThrow({ where: { id: target.id } });
    expect(await verifyPassword(updated.password_hash, "Custom!Password2026")).toBe(true);
    expect(updated.totp_enabled).toBe(true);
    expect(updated.totp_secret).toBe("encrypted-totp-secret");
  });

  it("resets two-factor authentication only when requested", async () => {
    const { resetAdminPassword } = await import("@/lib/services/admins");
    const target = await createTarget({ totpEnabled: true });
    await prisma.recoveryCode.create({
      data: { admin_id: target.id, code_hash: await hashPassword("ABCDE-12345") },
    });
    await prisma.userSession.create({
      data: {
        admin_id: target.id,
        jti: randomUUID(),
        ip_hash: "ip-hash",
        expires_at: new Date(Date.now() + 3_600_000),
      },
    });

    const result = await resetAdminPassword(companyA, target.id, { resetTwoFactor: true }, actorId, null);

    expect(result.twoFactorReset).toBe(true);
    const updated = await prisma.adminUser.findUniqueOrThrow({ where: { id: target.id } });
    expect(updated.totp_enabled).toBe(false);
    expect(updated.totp_secret).toBeNull();
    expect(await prisma.recoveryCode.count({ where: { admin_id: target.id } })).toBe(0);
    expect(await prisma.userSession.count({ where: { admin_id: target.id, revoked_at: null } })).toBe(0);
    const audit = await prisma.auditLog.findFirstOrThrow({
      where: { admin_id: actorId, action: "admin.password_reset", entity_id: target.id },
    });
    expect((audit.metadata as Record<string, unknown>).twoFactorReset).toBe(true);
  });

  it("refuses to reset the actor's own password", async () => {
    const { AdminManagementError, resetAdminPassword } = await import("@/lib/services/admins");
    const before = await prisma.adminUser.findUniqueOrThrow({ where: { id: actorId } });

    await expect(
      resetAdminPassword(companyA, actorId, { newPassword: "Self!Password2026" }, actorId, null),
    ).rejects.toMatchObject({ code: "CANNOT_RESET_SELF" });

    const after = await prisma.adminUser.findUniqueOrThrow({ where: { id: actorId } });
    expect(after.password_hash).toBe(before.password_hash);
    expect(after.must_change_password).toBe(false);
    expect(AdminManagementError).toBeTruthy();
  });

  it("rejects targets that belong to another company", async () => {
    const { resetAdminPassword } = await import("@/lib/services/admins");
    const target = await createTarget({ companyId: companyB });
    const before = await prisma.adminUser.findUniqueOrThrow({ where: { id: target.id } });

    await expect(
      resetAdminPassword(companyA, target.id, { newPassword: "Cross!Password2026" }, actorId, null),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });

    const after = await prisma.adminUser.findUniqueOrThrow({ where: { id: target.id } });
    expect(after.password_hash).toBe(before.password_hash);
  });

  it("rejects a typed password that fails the policy", async () => {
    const { resetAdminPassword } = await import("@/lib/services/admins");
    const target = await createTarget();
    const before = await prisma.adminUser.findUniqueOrThrow({ where: { id: target.id } });

    await expect(
      resetAdminPassword(companyA, target.id, { newPassword: "short1" }, actorId, null),
    ).rejects.toMatchObject({ code: "INVALID_PASSWORD" });

    const after = await prisma.adminUser.findUniqueOrThrow({ where: { id: target.id } });
    expect(after.password_hash).toBe(before.password_hash);
  });

  it("resets an inactive account without reactivating it", async () => {
    const { resetAdminPassword } = await import("@/lib/services/admins");
    const target = await createTarget({ isActive: false });

    const result = await resetAdminPassword(companyA, target.id, {}, actorId, null);

    expect(await verifyPassword((await prisma.adminUser.findUniqueOrThrow({ where: { id: target.id } })).password_hash, result.password)).toBe(true);
    expect((await prisma.adminUser.findUniqueOrThrow({ where: { id: target.id } })).is_active).toBe(false);
  });

  it("unlocks a locked account and audits the change", async () => {
    const { unlockAdminAccount } = await import("@/lib/services/admins");
    const target = await createTarget({
      failedLogins: 5,
      lockedUntil: new Date(Date.now() + 10 * 60 * 1000),
    });

    await unlockAdminAccount(companyA, target.id, actorId, null);

    const updated = await prisma.adminUser.findUniqueOrThrow({ where: { id: target.id } });
    expect(updated.failed_logins).toBe(0);
    expect(updated.locked_until).toBeNull();
    const audit = await prisma.auditLog.findFirstOrThrow({
      where: { admin_id: actorId, action: "admin.unlocked", entity_id: target.id },
    });
    expect(audit.entity).toBe("AdminUser");
  });
});
