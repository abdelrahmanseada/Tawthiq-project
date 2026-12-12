import { afterAll, beforeAll, describe, expect, it } from "vitest";

const hasDatabase = Boolean(process.env.TEST_DATABASE_URL);

describe.skipIf(!hasDatabase)("password reset flow", () => {
  let prisma: typeof import("@/lib/db").prisma;
  let adminId = "";
  let otherAdminId = "";

  beforeAll(async () => {
    ({ prisma } = await import("@/lib/db"));
    const company = await prisma.company.create({
      data: {
        name: "Reset Test Company",
        slug: `reset-test-${Date.now()}`,
        max_employees: 10,
        time_zone: "Africa/Cairo",
        contact_phone: "+20 100 000 0000",
        contact_email: "reset@example.com",
        verify_base_url: "https://reset.example.com",
        idle_timeout_minutes: 60,
      },
    });
    const admin = await prisma.adminUser.create({
      data: {
        company_id: company.id,
        name: "Reset Admin",
        email: `reset-${Date.now()}@example.com`,
        password_hash: "not-used",
        role: "ADMIN",
        must_change_password: true,
      },
    });
    adminId = admin.id;
    const other = await prisma.adminUser.create({
      data: {
        company_id: company.id,
        name: "Other Admin",
        email: `reset-other-${Date.now()}@example.com`,
        password_hash: "not-used",
        role: "ADMIN",
      },
    });
    otherAdminId = other.id;
  });

  afterAll(async () => {
    if (adminId) await prisma.passwordResetToken.deleteMany({ where: { admin_id: { in: [adminId, otherAdminId] } } });
    if (adminId) await prisma.auditLog.deleteMany({ where: { admin_id: { in: [adminId, otherAdminId] } } });
    if (adminId) await prisma.userSession.deleteMany({ where: { admin_id: { in: [adminId, otherAdminId] } } });
    if (adminId) await prisma.adminUser.deleteMany({ where: { id: { in: [adminId, otherAdminId] } } });
    await prisma.$disconnect();
  });

  it("stores only the hash, invalidates older tokens and resets once", async () => {
    const { createPasswordResetToken, hashPasswordResetToken, resetPasswordWithToken } = await import(
      "@/lib/auth/password-reset"
    );
    const { verifyPassword } = await import("@/lib/security/password");

    const first = await createPasswordResetToken(adminId);
    const second = await createPasswordResetToken(adminId);

    const stored = await prisma.passwordResetToken.findMany({ where: { admin_id: adminId } });
    expect(stored).toHaveLength(2);
    for (const row of stored) {
      expect(row.token_hash).not.toContain(first.token);
      expect(row.token_hash).not.toContain(second.token);
    }
    expect(stored.some((row) => row.token_hash === hashPasswordResetToken(second.token))).toBe(true);
    expect(await resetPasswordWithToken(first.token, "old token password 9")).toBe("used");

    await prisma.userSession.createMany({
      data: [
        { admin_id: adminId, jti: `reset-a-${Date.now()}`, ip_hash: "hash", expires_at: new Date(Date.now() + 3_600_000) },
        { admin_id: otherAdminId, jti: `reset-b-${Date.now()}`, ip_hash: "hash", expires_at: new Date(Date.now() + 3_600_000) },
      ],
    });

    expect(await resetPasswordWithToken(second.token, "brand new password 9", { ip: "127.0.0.1" })).toBe("ok");

    const updated = await prisma.adminUser.findUniqueOrThrow({ where: { id: adminId } });
    expect(updated.must_change_password).toBe(false);
    expect(await verifyPassword(updated.password_hash, "brand new password 9")).toBe(true);
    expect(await prisma.userSession.count({ where: { admin_id: adminId, revoked_at: null } })).toBe(0);
    expect(await prisma.userSession.count({ where: { admin_id: otherAdminId, revoked_at: null } })).toBe(1);
    expect(await prisma.auditLog.count({ where: { admin_id: adminId, action: "auth.password_reset" } })).toBe(1);

    expect(await resetPasswordWithToken(second.token, "another password 9")).toBe("used");
  });

  it("rejects expired tokens without changing the password", async () => {
    const { createPasswordResetToken, resetPasswordWithToken } = await import("@/lib/auth/password-reset");
    const issuedAt = new Date(Date.now() - 31 * 60 * 1000);
    const { token } = await createPasswordResetToken(adminId, issuedAt);
    const before = await prisma.adminUser.findUniqueOrThrow({ where: { id: adminId } });
    expect(await resetPasswordWithToken(token, "expired password 9")).toBe("expired");
    const after = await prisma.adminUser.findUniqueOrThrow({ where: { id: adminId } });
    expect(after.password_hash).toBe(before.password_hash);
  });
});
