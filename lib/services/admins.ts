import type { AdminRole } from "@prisma/client";
import { prisma } from "@/lib/db";
import { writeAuditLog } from "@/lib/audit";
import { checkPasswordPolicy, generateTemporaryPassword, hashPassword } from "@/lib/security/password";
import { normalizeUnicode } from "@/lib/text";

export class AdminManagementError extends Error {
  readonly code: string;
  constructor(code: string, message: string) {
    super(message);
    this.name = "AdminManagementError";
    this.code = code;
  }
}

export async function listAdmins(companyId: string) {
  return prisma.adminUser.findMany({
    where: { company_id: companyId },
    orderBy: [{ role: "asc" }, { created_at: "asc" }],
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      is_active: true,
      totp_enabled: true,
      last_login_at: true,
      failed_logins: true,
      locked_until: true,
      created_at: true,
    },
  });
}

export async function createAdmin(
  companyId: string,
  input: { name: string; email: string; role: AdminRole; password: string },
  actorId: string,
  ip: string | null,
) {
  const email = input.email.toLowerCase();
  const existing = await prisma.adminUser.findUnique({ where: { email }, select: { id: true } });
  if (existing) throw new AdminManagementError("EMAIL_TAKEN", "An account with this e-mail already exists");

  const passwordHash = await hashPassword(input.password);
  const admin = await prisma.adminUser.create({
    data: {
      company_id: companyId,
      name: normalizeUnicode(input.name),
      email,
      password_hash: passwordHash,
      role: input.role,
      must_change_password: true,
      totp_enabled: false,
      is_active: true,
    },
    select: { id: true, email: true, name: true, role: true },
  });

  await writeAuditLog({
    adminId: actorId,
    action: "admin.created",
    entity: "AdminUser",
    entityId: admin.id,
    metadata: { email: admin.email, role: admin.role },
    ip,
  });
  return admin;
}

export async function setAdminRole(
  companyId: string,
  targetId: string,
  role: AdminRole,
  actorId: string,
  ip: string | null,
) {
  const target = await prisma.adminUser.findFirst({
    where: { id: targetId, company_id: companyId },
    select: { id: true, role: true, is_active: true },
  });
  if (!target) throw new AdminManagementError("NOT_FOUND", "Administrator not found");

  if (target.role === "SUPER_ADMIN" && role !== "SUPER_ADMIN") {
    const superCount = await prisma.adminUser.count({
      where: { company_id: companyId, role: "SUPER_ADMIN", is_active: true },
    });
    if (superCount <= 1) {
      throw new AdminManagementError("LAST_SUPER_ADMIN", "At least one super administrator must remain");
    }
  }

  const updated = await prisma.adminUser.update({
    where: { id: targetId },
    data: { role },
    select: { id: true, role: true },
  });

  await writeAuditLog({
    adminId: actorId,
    action: "admin.role_changed",
    entity: "AdminUser",
    entityId: targetId,
    metadata: { from: target.role, to: role },
    ip,
  });
  return updated;
}

/** Administrators are deactivated (never hard-deleted) so audit history stays intact. */
export async function deactivateAdmin(
  companyId: string,
  targetId: string,
  actorId: string,
  ip: string | null,
): Promise<void> {
  if (targetId === actorId) {
    throw new AdminManagementError("CANNOT_REMOVE_SELF", "You cannot deactivate your own account");
  }
  const target = await prisma.adminUser.findFirst({
    where: { id: targetId, company_id: companyId },
    select: { id: true, role: true, is_active: true, email: true },
  });
  if (!target) throw new AdminManagementError("NOT_FOUND", "Administrator not found");

  if (target.role === "SUPER_ADMIN") {
    const superCount = await prisma.adminUser.count({
      where: { company_id: companyId, role: "SUPER_ADMIN", is_active: true, NOT: { id: targetId } },
    });
    if (superCount === 0) {
      throw new AdminManagementError("LAST_SUPER_ADMIN", "At least one super administrator must remain");
    }
  }

  await prisma.adminUser.update({ where: { id: targetId }, data: { is_active: false } });
  await writeAuditLog({
    adminId: actorId,
    action: "admin.deactivated",
    entity: "AdminUser",
    entityId: targetId,
    metadata: { email: target.email, role: target.role },
    ip,
  });
}

export interface ResetAdminPasswordOptions {
  newPassword?: string;
  resetTwoFactor?: boolean;
}

export interface ResetAdminPasswordResult {
  password: string;
  generated: boolean;
  twoFactorReset: boolean;
}

/**
 * SUPER_ADMIN action: issue a temporary password that must be changed at next
 * sign-in. Every session is revoked; the plaintext is returned once to the actor.
 */
export async function resetAdminPassword(
  companyId: string,
  targetId: string,
  options: ResetAdminPasswordOptions,
  actorId: string,
  ip: string | null,
): Promise<ResetAdminPasswordResult> {
  if (targetId === actorId) {
    throw new AdminManagementError("CANNOT_RESET_SELF", "You cannot reset your own password here");
  }

  const target = await prisma.adminUser.findFirst({
    where: { id: targetId, company_id: companyId },
    select: { id: true, email: true },
  });
  if (!target) throw new AdminManagementError("NOT_FOUND", "Administrator not found");

  const generated = !options.newPassword;
  const password = options.newPassword ?? generateTemporaryPassword();
  if (checkPasswordPolicy(password)) {
    throw new AdminManagementError("INVALID_PASSWORD", "The password does not meet the policy");
  }
  const passwordHash = await hashPassword(password);
  const resetTwoFactor = Boolean(options.resetTwoFactor);
  const now = new Date();

  await prisma.$transaction(async (tx) => {
    await tx.adminUser.update({
      where: { id: targetId },
      data: {
        password_hash: passwordHash,
        must_change_password: true,
        failed_logins: 0,
        locked_until: null,
        ...(resetTwoFactor ? { totp_enabled: false, totp_secret: null } : {}),
      },
    });
    await tx.userSession.updateMany({
      where: { admin_id: targetId, revoked_at: null },
      data: { revoked_at: now },
    });
    if (resetTwoFactor) {
      await tx.recoveryCode.deleteMany({ where: { admin_id: targetId } });
    }
  });

  await writeAuditLog({
    adminId: actorId,
    action: "admin.password_reset",
    entity: "AdminUser",
    entityId: targetId,
    metadata: { email: target.email, twoFactorReset: resetTwoFactor, generated },
    ip,
  });

  return { password, generated, twoFactorReset: resetTwoFactor };
}

/** SUPER_ADMIN action: clear failed sign-in counters without changing the password. */
export async function unlockAdminAccount(
  companyId: string,
  targetId: string,
  actorId: string,
  ip: string | null,
): Promise<void> {
  const target = await prisma.adminUser.findFirst({
    where: { id: targetId, company_id: companyId },
    select: { id: true, email: true },
  });
  if (!target) throw new AdminManagementError("NOT_FOUND", "Administrator not found");

  await prisma.adminUser.update({
    where: { id: targetId },
    data: { failed_logins: 0, locked_until: null },
  });
  await writeAuditLog({
    adminId: actorId,
    action: "admin.unlocked",
    entity: "AdminUser",
    entityId: targetId,
    metadata: { email: target.email },
    ip,
  });
}
