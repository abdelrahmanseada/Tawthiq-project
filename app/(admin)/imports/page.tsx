import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { PageHeader, SectionCard } from "@/components/ui";
import { ImportStepper } from "@/components/ImportStepper";
import { requirePermission } from "@/lib/auth/session";
import { formatDateTime } from "@/lib/format";
import type { Locale } from "@/lib/locale";
import { prisma } from "@/lib/db";
import { ImportWizard } from "./import-wizard";
import { ImportHistoryTable, type ImportHistoryItem } from "./import-history-table";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("imports");
  return { title: t("title") };
}

export default async function ImportsPage() {
  const admin = await requirePermission("imports.manage");
  const [t, locale] = await Promise.all([
    getTranslations("imports"),
    getLocale() as Promise<Locale>,
  ]);

  const batches = await prisma.importBatch.findMany({
    where: { company_id: admin.companyId },
    orderBy: { created_at: "desc" },
    take: 50,
  });

  const historyItems: ImportHistoryItem[] = batches.map((batch) => ({
    id: batch.id,
    filename: batch.filename,
    total_rows: batch.total_rows,
    failed_count: batch.failed_count,
    status: batch.status,
    formatted_created_at: formatDateTime(batch.created_at, locale),
  }));

  return (
    <div>
      <PageHeader
        title={t("title")}
        subtitle={t("subtitle")}
        actions={
          <a href="/api/admin/import/template" className="btn btn-secondary" download>
            {t("downloadTemplate")}
          </a>
        }
      />

      <ImportStepper steps={[t("stepTemplate"), t("stepUpload"), t("stepReview"), t("stepDone")]} active={1} />

      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <SectionCard title={t("uploadTitle")} description={t("templateHint")}>
          <ImportWizard />
        </SectionCard>

        <SectionCard title={t("history")}>
          <ImportHistoryTable batches={historyItems} />
        </SectionCard>
      </div>
    </div>
  );
}
