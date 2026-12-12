import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { AuthShell } from "@/components/AuthShell";
import { Alert } from "@/components/ui";
import { getCurrentAdmin } from "@/lib/auth/session";
import { LoginForm } from "./login-form";

export const dynamic = "force-dynamic";

export async function generateMetadata() {
  const t = await getTranslations("auth");
  return { title: t("loginTitle") };
}

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const admin = await getCurrentAdmin();
  if (admin) redirect(admin.mustChangePassword ? "/change-password" : "/dashboard");
  const [t, params] = await Promise.all([getTranslations("auth"), searchParams]);

  return (
    <AuthShell title={t("loginTitle")} subtitle={t("loginSubtitle")}>
      {params.reset === "1" ? (
        <div className="mb-4">
          <Alert tone="success">{t("resetSuccess")}</Alert>
        </div>
      ) : null}
      <LoginForm />
    </AuthShell>
  );
}
