"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { requireActionPermission } from "@/lib/auth/session";
import { assertActionOrigin } from "@/lib/action-origin";
import { getClientIp } from "@/lib/http";
import { ValidationError } from "@/lib/http";
import {
  createAdminSchema,
  formValue,
  parseInput,
  resetAdminPasswordSchema,
} from "@/lib/validation/schemas";
import {
  ADMIN_PASSWORD_RESET_LIMIT,
  ADMIN_PASSWORD_RESET_WINDOW_SECONDS,
  checkRateLimit,
} from "@/lib/security/rate-limit";
import {
  AdminManagementError,
  createAdmin,
  deactivateAdmin,
  resetAdminPassword,
  setAdminRole,
  unlockAdminAccount,
} from "@/lib/services/admins";

export interface AdminFormState {
  error?: "validation" | "email_taken" | "last_super_admin" | "cannot_remove_self" | "unknown";
  fieldErrors?: Record<string, string>;
}

export async function createAdminAction(
  _previous: AdminFormState | undefined,
  formData: FormData,
): Promise<AdminFormState> {
  const admin = await requireActionPermission("admins.manage");
  const ip = getClientIp(await headers());

  let input;
  try {
    input = parseInput(createAdminSchema, {
      name: formValue(formData, "name"),
      email: formValue(formData, "email"),
      role: formValue(formData, "role"),
      password: formValue(formData, "password"),
    });
  } catch (error) {
    if (error instanceof ValidationError) {
      const fieldErrors: Record<string, string> = {};
      for (const issue of error.issues) {
        if (issue.path && !fieldErrors[issue.path]) fieldErrors[issue.path] = issue.message;
      }
      return { error: "validation", fieldErrors };
    }
    return { error: "unknown" };
  }

  try {
    await createAdmin(admin.companyId, input, admin.id, ip);
  } catch (error) {
    if (error instanceof AdminManagementError && error.code === "EMAIL_TAKEN") {
      return { error: "email_taken", fieldErrors: { email: "duplicate_in_db" } };
    }
    throw error;
  }

  redirect("/admins?created=1");
}

export async function updateAdminRoleAction(formData: FormData): Promise<void> {
  const admin = await requireActionPermission("admins.manage");
  const ip = getClientIp(await headers());
  const adminId = formValue(formData, "admin_id");
  const role = formValue(formData, "role");
  if (role !== "SUPER_ADMIN" && role !== "ADMIN" && role !== "VIEWER") throw new Error("Invalid role");
  if (!adminId) throw new Error("Missing administrator id");

  await setAdminRole(admin.companyId, adminId, role, admin.id, ip);
  redirect("/admins?updated=1");
}

export async function deactivateAdminAction(formData: FormData): Promise<void> {
  const admin = await requireActionPermission("admins.manage");
  const ip = getClientIp(await headers());
  const adminId = formValue(formData, "admin_id");
  if (!adminId) throw new Error("Missing administrator id");

  await deactivateAdmin(admin.companyId, adminId, admin.id, ip);
  redirect("/admins?removed=1");
}

export interface ResetAdminPasswordState {
  error?: "validation" | "cannot_reset_self" | "not_found" | "rate_limited";
  fieldErrors?: Record<string, string>;
  result?: { password: string; generated: boolean; twoFactorReset: boolean };
}

/** The plaintext password exists only in this action's response payload. */
export async function resetAdminPasswordAction(
  _previous: ResetAdminPasswordState | undefined,
  formData: FormData,
): Promise<ResetAdminPasswordState> {
  await assertActionOrigin();
  const admin = await requireActionPermission("admins.manage");
  const ip = getClientIp(await headers());

  const limit = await checkRateLimit({
    key: `admin.password-reset:${admin.id}`,
    limit: ADMIN_PASSWORD_RESET_LIMIT,
    windowSeconds: ADMIN_PASSWORD_RESET_WINDOW_SECONDS,
  });
  if (!limit.allowed) return { error: "rate_limited" };

  const parsed = resetAdminPasswordSchema.safeParse({
    admin_id: formValue(formData, "admin_id"),
    mode: formValue(formData, "mode"),
    new_password: formValue(formData, "new_password"),
  });
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const issue of parsed.error.issues) {
      const field = issue.path.join(".");
      if (field && !fieldErrors[field]) fieldErrors[field] = issue.message;
    }
    return { error: "validation", fieldErrors };
  }

  try {
    const result = await resetAdminPassword(
      admin.companyId,
      parsed.data.admin_id,
      {
        newPassword: parsed.data.mode === "custom" ? parsed.data.new_password : undefined,
        resetTwoFactor: formValue(formData, "reset_two_factor") === "on",
      },
      admin.id,
      ip,
    );
    return { result };
  } catch (error) {
    if (error instanceof AdminManagementError) {
      if (error.code === "CANNOT_RESET_SELF") return { error: "cannot_reset_self" };
      if (error.code === "NOT_FOUND") return { error: "not_found" };
      if (error.code === "INVALID_PASSWORD") return { error: "validation" };
    }
    throw error;
  }
}

export async function unlockAdminAction(formData: FormData): Promise<void> {
  await assertActionOrigin();
  const admin = await requireActionPermission("admins.manage");
  const ip = getClientIp(await headers());
  const adminId = formValue(formData, "admin_id");
  if (!adminId) throw new Error("Missing administrator id");

  await unlockAdminAccount(admin.companyId, adminId, admin.id, ip);
  redirect("/admins?unlocked=1");
}
