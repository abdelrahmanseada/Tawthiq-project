import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Alert, PageHeader } from "@/components/ui";
import { requirePermission } from "@/lib/auth/session";
import { env } from "@/lib/env";
import { validateVerifyBaseUrl } from "@/lib/qr";
import { countActiveCards } from "@/lib/services/company";
import { isEmailConfigured } from "@/lib/email/mailer";
import { sendTestEmailAction } from "./actions";
import { SettingsForm } from "./settings-form";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("settings");
  return { title: t("title") };
}

export default async function SettingsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const admin = await requirePermission("settings.manage");
  const [t, params] = await Promise.all([getTranslations("settings"), searchParams]);
  const company = admin.company;
  const logoUrl = company.logo_url
    ? `/api/media/logo?company=${company.id}&v=${encodeURIComponent(company.updated_at.toISOString())}`
    : null;
  const activeCards = await countActiveCards(company.id);
  const urlCheck = validateVerifyBaseUrl(company.verify_base_url, env.NODE_ENV === "production");
  const domainWarning = !urlCheck.ok || !urlCheck.productionValid;
  const emailConfigured = isEmailConfigured();

  return (
    <div>
      <PageHeader title={t("title")} subtitle={t("subtitle")} />
      {params.saved === "1" ? (
        <div className="mb-4">
          <Alert tone="success">{t("saved")}</Alert>
        </div>
      ) : null}
      {params.email === "sent" ? (
        <div className="mb-4">
          <Alert tone="success">{t("testEmailSent", { email: admin.email })}</Alert>
        </div>
      ) : null}
      {params.email === "failed" ? (
        <div className="mb-4">
          <Alert tone="danger">{t("testEmailFailed")}</Alert>
        </div>
      ) : null}
      {params.email === "not_configured" ? (
        <div className="mb-4">
          <Alert tone="warning">{t("emailNotConfigured")}</Alert>
        </div>
      ) : null}
      <SettingsForm
        initial={{
          name: company.name,
          tagline: company.tagline,
          website: company.website ?? "",
          show_verify_host_on_card: company.show_verify_host_on_card,
          primary_color: company.primary_color,
          secondary_color: company.secondary_color,
          contact_phone: company.contact_phone,
          contact_email: company.contact_email,
          verify_base_url: company.verify_base_url,
          time_zone: company.time_zone,
          idle_timeout_minutes: company.idle_timeout_minutes,
          default_card_validity_days: company.default_card_validity_days,
          scan_log_retention_days: company.scan_log_retention_days,
          logoUrl,
        }}
        activeCardCount={activeCards}
        domainWarning={domainWarning}
      />

      <section className="card mt-5 p-5">
        <h2 className="text-base font-semibold text-ink">{t("emailTitle")}</h2>
        <p className="mt-1 text-sm text-muted">{t("emailDescription")}</p>
        {emailConfigured ? (
          <form action={sendTestEmailAction} className="mt-3">
            <p className="text-sm text-muted">{t("emailConfigured")}</p>
            <button type="submit" className="btn btn-secondary btn-sm mt-3">
              {t("sendTestEmail")}
            </button>
          </form>
        ) : (
          <div className="mt-3">
            <Alert tone="warning">{t("emailNotConfigured")}</Alert>
          </div>
        )}
      </section>
    </div>
  );
}
