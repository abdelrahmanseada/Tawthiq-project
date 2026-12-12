import nodemailer, { type Transporter } from "nodemailer";
import { env } from "@/lib/env";

/**
 * SMTP is optional. Without SMTP_HOST and SMTP_FROM the app still runs and the
 * UI reports that email is not configured.
 */
export function isEmailConfigured(): boolean {
  return Boolean(env.SMTP_HOST && env.SMTP_FROM);
}

let transport: Transporter | null = null;

function getTransport(host: string): Transporter {
  transport ??= nodemailer.createTransport({
    host,
    port: env.SMTP_PORT,
    secure: env.SMTP_SECURE,
    auth: env.SMTP_USER && env.SMTP_PASS ? { user: env.SMTP_USER, pass: env.SMTP_PASS } : undefined,
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 20_000,
  });
  return transport;
}

export interface MailMessage {
  to: string;
  subject: string;
  text: string;
  html: string;
}

export type MailResult = { ok: true } | { ok: false; error: "not_configured" | "send_failed" };

export async function sendMail(message: MailMessage): Promise<MailResult> {
  const host = env.SMTP_HOST;
  const from = env.SMTP_FROM;
  if (!host || !from) return { ok: false, error: "not_configured" };
  try {
    await getTransport(host).sendMail({ from, ...message });
    return { ok: true };
  } catch (error) {
    // Never log recipient addresses or SMTP credentials.
    console.error("email_send_failed", error instanceof Error ? error.message : "unknown");
    return { ok: false, error: "send_failed" };
  }
}
