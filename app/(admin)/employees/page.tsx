import type { Metadata } from "next";
import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { Download, Plus, Search, SlidersHorizontal } from "lucide-react";
import { EmptyState, PageHeader, Pagination, SectionCard } from "@/components/ui";
import { EmployeesTable } from "@/components/EmployeesTable";
import { can } from "@/lib/auth/rbac";
import { requirePermission } from "@/lib/auth/session";
import { EMPLOYEE_PAGE_SIZES } from "@/lib/config";
import { env } from "@/lib/env";
import { formatNumber } from "@/lib/format";
import type { Locale } from "@/lib/locale";
import { validateVerifyBaseUrl } from "@/lib/qr";
import { listEmployees } from "@/lib/services/employees";
import { employeeListQuerySchema, searchParamsToObject } from "@/lib/validation/schemas";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("employees");
  return { title: t("title") };
}

export default async function EmployeesPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const admin = await requirePermission("employees.read");
  const [t, tp, tc] = await Promise.all([
    getTranslations("employees"),
    getTranslations("pagination"),
    getTranslations("common"),
  ]);
  const locale = (await getLocale()) as Locale;

  const params = await searchParams;
  const parsed = employeeListQuerySchema.safeParse(searchParamsToObject(params));
  const query = parsed.success ? parsed.data : employeeListQuerySchema.parse({});
  const data = await listEmployees(admin.companyId, query);
  const canWrite = can(admin.role, "employees.write");
  const rows = data.rows;
  const urlCheck = validateVerifyBaseUrl(admin.company.verify_base_url, env.NODE_ENV === "production");
  const printingAllowed = urlCheck.ok && urlCheck.productionValid;

  const exportQuery = new URLSearchParams();
  if (query.q) exportQuery.set("q", query.q);
  if (query.status) exportQuery.set("status", query.status);
  if (query.department) exportQuery.set("department", query.department);

  const listHref = (overrides: Record<string, string> = {}) => {
    const values = {
      q: query.q,
      status: query.status,
      department: query.department,
      deleted: query.deleted,
      photo: query.photo,
      per_page: query.per_page,
      ...overrides,
    };
    const params = new URLSearchParams();
    if (values.q) params.set("q", values.q);
    if (values.status) params.set("status", values.status);
    if (values.department) params.set("department", values.department);
    if (values.deleted === "1") params.set("deleted", "1");
    if (values.photo === "missing") params.set("photo", "missing");
    if (values.per_page !== "20") params.set("per_page", values.per_page);
    return `/employees?${params.toString()}`;
  };

  return (
    <div>
      <PageHeader
        title={t("title")}
        subtitle={t("subtitle")}
        actions={
          <>
            <details className="group relative">
              <summary className="btn btn-secondary list-none [&::-webkit-details-marker]:hidden">
                <Download className="h-4 w-4" aria-hidden="true" />
                {tc("export")}
              </summary>
              <div className="absolute end-0 z-20 mt-2 w-48 rounded-card border border-border bg-card p-1.5 shadow-raised">
                <a className="block rounded-control px-3 py-2 text-sm hover:bg-surface"
                  href={`/api/admin/employees/export?format=csv&${exportQuery.toString()}`}
                >
                  {t("exportCsv")}
                </a>
                <a className="block rounded-control px-3 py-2 text-sm hover:bg-surface"
                  href={`/api/admin/employees/export?format=xlsx&${exportQuery.toString()}`}
                >
                  {t("exportXlsx")}
                </a>
              </div>
            </details>
            {canWrite ? (
              <Link href="/employees/new" className="btn btn-primary">
                <Plus className="h-4 w-4" aria-hidden="true" />
                {t("newEmployee")}
              </Link>
            ) : null}
          </>
        }
      />

      <SectionCard className="mb-4">
        <form action="/employees" method="get" className="grid gap-3 md:grid-cols-12">
          <div className="md:col-span-4">
            <label className="label" htmlFor="q">
              {tc("search")}
            </label>
            <div className="relative">
              <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-subtle" aria-hidden="true" />
              <input
                id="q"
                name="q"
                type="search"
                defaultValue={query.q}
                placeholder={t("searchPlaceholder")} className="input ps-9"
              />
            </div>
          </div>
          <div className="md:col-span-2">
            <label className="label" htmlFor="status-filter">
              {t("filterStatus")}
            </label>
            <select id="status-filter" name="status" defaultValue={query.status} className="input">
              <option value="">{t("allStatuses")}</option>
              <option value="ACTIVE">{tc("active")}</option>
              <option value="SUSPENDED">{t("suspend")}</option>
              <option value="TERMINATED">{t("terminate")}</option>
            </select>
          </div>
          <div className="md:col-span-2">
            <label className="label" htmlFor="department-filter">
              {t("filterDepartment")}
            </label>
            <select id="department-filter" name="department" defaultValue={query.department} className="input">
              <option value="">{t("allDepartments")}</option>
              {data.departments.map((department) => (
                <option key={department} value={department}>
                  {department}
                </option>
              ))}
            </select>
          </div>
          <div className="flex items-end gap-2 md:col-span-4">
            <button type="submit" className="btn btn-primary flex-1">
              <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
              {tc("apply")}
            </button>
            <Link href="/employees" className="btn btn-secondary">
              {tc("reset")}
            </Link>
          </div>
          {query.deleted === "1" ? <input type="hidden" name="deleted" value="1" /> : null}
          {query.per_page !== "20" ? <input type="hidden" name="per_page" value={query.per_page} /> : null}
        </form>
        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-border pt-3 text-sm text-muted">
          <span>
            {tc("showing")} {formatNumber(data.rows.length, locale)} {tc("of")} {formatNumber(data.total, locale)}{" "}
            {tc("results")}
          </span>
          <span className="flex items-center gap-1.5">
            {t("rowsPerPage")}
            {EMPLOYEE_PAGE_SIZES.map((size) => (
              <Link
                key={size}
                href={listHref({ per_page: size })}
                aria-current={query.per_page === size ? "true" : undefined}
                className={`rounded px-1.5 py-0.5 ${
                  query.per_page === size ? "bg-brand-tint font-semibold text-brand" : "hover:text-ink"
                }`}
              >
                {size}
              </Link>
            ))}
          </span>
          <Link
            href={listHref({ deleted: query.deleted === "1" ? "0" : "1" })} className="link ms-auto text-sm"
          >
            {query.deleted === "1" ? t("backToList") : t("viewDeleted")}
          </Link>
        </div>
      </SectionCard>

      {rows.length === 0 ? (
        <SectionCard>
          <EmptyState
            title={t("noEmployees")}
            description={t("emptyHint")}
            action={
              canWrite ? (
                <Link href="/employees/new" className="btn btn-primary">
                  {t("newEmployee")}
                </Link>
              ) : null
            }
          />
        </SectionCard>
      ) : (
        <EmployeesTable
          rows={rows}
          canWrite={canWrite}
          locale={locale}
          printingAllowed={printingAllowed}
          total={data.total}
          selectionQuery={{
            q: query.q,
            status: query.status,
            department: query.department,
            deleted: query.deleted,
            photo: query.photo,
          }}
        />
      )}

      <Pagination
        basePath="/employees"
        query={{
          q: query.q,
          status: query.status,
          department: query.department,
          deleted: query.deleted,
          per_page: query.per_page,
        }}
        page={data.page}
        pageCount={data.pageCount}
        labels={{ previous: tc("previous"), next: tc("next"), pageOf: tp("pageOf", { page: data.page, pages: data.pageCount }) }}
      />
    </div>
  );
}
