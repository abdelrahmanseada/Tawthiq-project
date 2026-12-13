import { isEmailConfigured, sendMail } from "@/lib/email/mailer";
import { renderEmail, type EmailContent } from "@/lib/email/templates";

export type SecurityEmailEvent =
  | "account_locked"
  | "password_changed"
  | "two_factor_enabled"
  | "two_factor_reset";

const CONTENT: Record<SecurityEmailEvent, { heading: string; body: string }> = {
  account_locked: {
    heading: "Your account was locked",
    body: "Your account was temporarily locked after repeated failed sign-in attempts. It unlocks automatically in 15 minutes, or you can reset your password.",
  },
  password_changed: {
    heading: "Your password was changed",
    body: "The password for your account was changed. If you did not make this change, reset your password immediately.",
  },
  two_factor_enabled: {
    heading: "Two-factor authentication was enabled",
    body: "Two-factor authentication is now required for your account. If you did not make this change, contact an owner.",
  },
  two_factor_reset: {
    heading: "Two-factor authentication was reset",
    body: "An owner reset two-factor authentication for your account. Sign in and set it up again.",
  },
};

/** Pure content builder so notification wording is testable without SMTP. */
export function securityEmail(event: SecurityEmailEvent, name: string): EmailContent {
  const content = CONTENT[event];
  return {
    heading: content.heading,
    paragraphs: [`Hello ${name},`, content.body],
    footer: "This is an automated security notice. Do not reply to this e-mail.",
  };
}

/** Best-effort security notice; send failures are logged and never fail the calling action. */
export async function sendSecurityNotice(
  admin: { name: string; email: string },
  event: SecurityEmailEvent,
): Promise<void> {
  if (!isEmailConfigured()) return;
  const content = securityEmail(event, admin.name);
  await sendMail({ to: admin.email, ...renderEmail(content) });
}
