"use server";

import { headers } from "next/headers";
import { prisma } from "@/lib/db";
import { env } from "@/lib/env";
import { getClientIp } from "@/lib/http";
import { hashIp, hashOpaque } from "@/lib/security/crypto";
import {
  PASSWORD_RESET_EMAIL_LIMIT,
  PASSWORD_RESET_EMAIL_WINDOW_SECONDS,
  PASSWORD_RESET_IP_LIMIT,
  PASSWORD_RESET_IP_WINDOW_SECONDS,
  checkRateLimit,
} from "@/lib/security/rate-limit";
import { createPasswordResetToken } from "@/lib/auth/password-reset";
import { isEmailConfigured, sendMail } from "@/lib/email/mailer";
import { renderEmail } from "@/lib/email/templates";
import { writeAuditLog } from "@/lib/audit";
import { forgotPasswordSchema, formValue } from "@/lib/validation/schemas";

export interface ForgotPasswordState {
  success?: boolean;
  error?: "too_many_attempts" | "validation";
  email?: string;
  fieldErrors?: Record<string, string>;
}

export async function requestPasswordResetAction(
  _previous: ForgotPasswordState | undefined,
  formData: FormData,
): Promise<ForgotPasswordState> {
  const rawEmail = formValue(formData, "email");
  const parsed = forgotPasswordSchema.safeParse({ email: rawEmail });
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const issue of parsed.error.issues) {
      const field = issue.path.join(".");
      if (field && !fieldErrors[field]) fieldErrors[field] = issue.message;
    }
    return { error: "validation", email: rawEmail, fieldErrors };
  }

  const email = parsed.data.email;
  const requestHeaders = await headers();
  const ip = getClientIp(requestHeaders);
  const [ipLimit, emailLimit] = await Promise.all([
    checkRateLimit({
      key: `password-reset:ip:${hashIp(ip)}`,
      limit: PASSWORD_RESET_IP_LIMIT,
      windowSeconds: PASSWORD_RESET_IP_WINDOW_SECONDS,
    }),
    checkRateLimit({
      key: `password-reset:email:${hashOpaque(email)}`,
      limit: PASSWORD_RESET_EMAIL_LIMIT,
      windowSeconds: PASSWORD_RESET_EMAIL_WINDOW_SECONDS,
    }),
  ]);
  if (!ipLimit.allowed || !emailLimit.allowed) {
    return { error: "too_many_attempts", email };
  }

  // Unknown addresses and unconfigured e-mail get the same response, so the
  // form cannot be used to enumerate accounts.
  if (!isEmailConfigured()) return { success: true };

  const admin = await prisma.adminUser.findFirst({
    where: { email: { equals: email, mode: "insensitive" } },
    select: { id: true, name: true, is_active: true, company: { select: { status: true } } },
  });
  if (!admin || !admin.is_active || admin.company?.status === "SUSPENDED") {
    return { success: true };
  }

  try {
    const { token } = await createPasswordResetToken(admin.id);
    const url = new URL(`/reset-password/${token}`, env.APP_URL).toString();
    const content = renderEmail({
      heading: "Reset your password",
      paragraphs: [
        `Hello ${admin.name},`,
        "We received a request to reset the password for your account.",
        "This link expires in 30 minutes and can be used once. If you did not request it, you can ignore this e-mail.",
      ],
      action: { url, label: "Reset password" },
    });
    await sendMail({ to: email, ...content });
    await writeAuditLog({
      adminId: admin.id,
      action: "auth.password_reset_requested",
      entity: "AdminUser",
      entityId: admin.id,
      ip,
    });
  } catch (error) {
    // Never reveal delivery or storage failures to the caller.
    console.error("password_reset_request_failed", error instanceof Error ? error.message : "unknown");
  }

  return { success: true };
}
