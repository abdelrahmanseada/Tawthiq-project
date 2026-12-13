import { createHash, randomBytes } from "node:crypto";
import { prisma } from "@/lib/db";
import { hashPassword } from "@/lib/security/password";
import { writeAuditLog } from "@/lib/audit";
import { sendSecurityNotice } from "@/lib/email/notifications";

/** Reset links live for 30 minutes and are single-use. */
export const PASSWORD_RESET_TTL_MS = 30 * 60 * 1000;
const TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/;

export function generatePasswordResetToken(): string {
  return randomBytes(32).toString("base64url");
}

/** SHA-256 hex digest — the only representation of the token that is persisted. */
export function hashPasswordResetToken(token: string): string {
  return createHash("sha256").update(token, "utf8").digest("hex");
}

export function isPasswordResetTokenFormat(token: string): boolean {
  return TOKEN_PATTERN.test(token);
}

export type PasswordResetTokenState = "valid" | "invalid" | "expired" | "used";

export function tokenStateFromRecord(
  record: { expires_at: Date; used_at: Date | null } | null,
  now: Date,
): PasswordResetTokenState {
  if (!record) return "invalid";
  if (record.used_at) return "used";
  if (record.expires_at.getTime() <= now.getTime()) return "expired";
  return "valid";
}

export async function inspectPasswordResetToken(
  token: string,
  now: Date = new Date(),
): Promise<PasswordResetTokenState> {
  if (!isPasswordResetTokenFormat(token)) return "invalid";
  const record = await prisma.passwordResetToken.findUnique({
    where: { token_hash: hashPasswordResetToken(token) },
    select: { expires_at: true, used_at: true },
  });
  return tokenStateFromRecord(record, now);
}

/** Issues a new token, invalidating any previous unused token for the same admin. */
export async function createPasswordResetToken(
  adminId: string,
  now: Date = new Date(),
): Promise<{ token: string; expiresAt: Date }> {
  const token = generatePasswordResetToken();
  const expiresAt = new Date(now.getTime() + PASSWORD_RESET_TTL_MS);
  await prisma.$transaction([
    prisma.passwordResetToken.updateMany({
      where: { admin_id: adminId, used_at: null },
      data: { used_at: now },
    }),
    prisma.passwordResetToken.create({
      data: { admin_id: adminId, token_hash: hashPasswordResetToken(token), expires_at: expiresAt },
    }),
  ]);
  return { token, expiresAt };
}

export type PasswordResetResult = "ok" | PasswordResetTokenState;

/** Atomically claims the token, sets the password, and revokes every session. */
export async function resetPasswordWithToken(
  token: string,
  newPassword: string,
  options: { ip?: string | null } = {},
  now: Date = new Date(),
): Promise<PasswordResetResult> {
  const state = await inspectPasswordResetToken(token, now);
  if (state !== "valid") return state;

  const tokenHash = hashPasswordResetToken(token);
  const passwordHash = await hashPassword(newPassword);

  const result = await prisma.$transaction(async (tx) => {
    const claimed = await tx.passwordResetToken.updateMany({
      where: { token_hash: tokenHash, used_at: null, expires_at: { gt: now } },
      data: { used_at: now },
    });
    if (claimed.count === 0) return null;

    const record = await tx.passwordResetToken.findUniqueOrThrow({
      where: { token_hash: tokenHash },
      select: { admin_id: true },
    });
    const admin = await tx.adminUser.update({
      where: { id: record.admin_id },
      data: {
        password_hash: passwordHash,
        must_change_password: false,
        failed_logins: 0,
        locked_until: null,
      },
      select: { id: true, name: true, email: true },
    });
    await tx.userSession.updateMany({
      where: { admin_id: record.admin_id, revoked_at: null },
      data: { revoked_at: now },
    });
    await tx.passwordResetToken.updateMany({
      where: { admin_id: record.admin_id, used_at: null },
      data: { used_at: now },
    });
    return admin;
  });

  if (!result) return "used";

  await writeAuditLog({
    adminId: result.id,
    action: "auth.password_reset",
    entity: "AdminUser",
    entityId: result.id,
    ip: options.ip ?? null,
  });
  await sendSecurityNotice({ name: result.name, email: result.email }, "password_changed");
  return "ok";
}
