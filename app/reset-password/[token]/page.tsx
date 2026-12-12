import type { Metadata } from "next";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { AuthShell } from "@/components/AuthShell";
import { Alert } from "@/components/ui";
import { inspectPasswordResetToken } from "@/lib/auth/password-reset";
import { ResetPasswordForm } from "../reset-password-form";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("auth");
  return { title: t("resetTitle") };
}

export default async function ResetPasswordPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const [t, tokenState] = await Promise.all([getTranslations("auth"), inspectPasswordResetToken(token)]);
  const valid = tokenState === "valid";

  return (
    <AuthShell
      title={valid ? t("resetTitle") : t("resetInvalidTitle")}
      subtitle={valid ? t("resetSubtitle") : t("resetInvalidBody")}
    >
      {valid ? (
        <ResetPasswordForm token={token} />
      ) : (
        <div className="space-y-4">
          <Alert tone="danger">{t("resetInvalidBody")}</Alert>
          <Link className="btn btn-primary w-full" href="/forgot-password">
            {t("requestNewLink")}
          </Link>
        </div>
      )}
    </AuthShell>
  );
}
