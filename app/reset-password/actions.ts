"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getClientIp } from "@/lib/http";
import { hashIp } from "@/lib/security/crypto";
import {
  PASSWORD_RESET_SUBMIT_IP_LIMIT,
  PASSWORD_RESET_SUBMIT_IP_WINDOW_SECONDS,
  checkRateLimit,
} from "@/lib/security/rate-limit";
import { resetPasswordWithToken } from "@/lib/auth/password-reset";
import { formValue, resetPasswordSchema } from "@/lib/validation/schemas";

export interface ResetPasswordState {
  error?: "validation" | "invalid_token" | "expired_token" | "used_token" | "too_many_attempts";
  fieldErrors?: Record<string, string>;
}

export async function resetPasswordAction(
  _previous: ResetPasswordState | undefined,
  formData: FormData,
): Promise<ResetPasswordState> {
  const requestHeaders = await headers();
  const ip = getClientIp(requestHeaders);
  const limit = await checkRateLimit({
    key: `password-reset:submit:${hashIp(ip)}`,
    limit: PASSWORD_RESET_SUBMIT_IP_LIMIT,
    windowSeconds: PASSWORD_RESET_SUBMIT_IP_WINDOW_SECONDS,
  });
  if (!limit.allowed) return { error: "too_many_attempts" };

  const parsed = resetPasswordSchema.safeParse({
    token: formValue(formData, "token"),
    new_password: formValue(formData, "new_password"),
    confirm_password: formValue(formData, "confirm_password"),
  });
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const issue of parsed.error.issues) {
      const field = issue.path.join(".");
      if (field && !fieldErrors[field]) fieldErrors[field] = issue.message;
    }
    return { error: "validation", fieldErrors };
  }

  const result = await resetPasswordWithToken(parsed.data.token, parsed.data.new_password, { ip });
  if (result === "ok") redirect("/login?reset=1");
  if (result === "expired") return { error: "expired_token" };
  if (result === "used") return { error: "used_token" };
  return { error: "invalid_token" };
}
