"use client";

import { useEffect, useState, useTransition } from "react";
import Link from "next/link";
import { useStoredSelection } from "@/components/useStoredSelection";
import { useTranslations } from "next-intl";
import { ArrowDown, ArrowUp, ChevronDown, IdCard, Rows3 } from "lucide-react";
import { Badge, EmptyState, cn } from "@/components/ui";
import { ConfirmForm } from "@/components/ConfirmForm";
import {
  bulkDeleteEmployeesAction,
  bulkSetEmployeeStatusAction,
  selectMatchingEmployeeIdsAction,
} from "@/app/(admin)/employees/bulk-actions";
import { BULK_EMPLOYEE_LIMIT } from "@/lib/config";
import type { EmployeeListItem } from "@/lib/services/employees";
import type { EmployeeListQuery } from "@/lib/validation/schemas";
import { employeeListHref, employeeSortHref, type EmployeeSort } from "@/lib/employee-list";
import type { Locale } from "@/lib/locale";
import { formatDate } from "@/lib/format";

export function EmployeesTable({
  rows,
  canWrite,
  locale,
  printingAllowed,
  total,
  listParams,
  companyId,
  clearSelection = false,
}: {
  rows: EmployeeListItem[];
  canWrite: boolean;
  locale: Locale;
  printingAllowed: boolean;
  total: number;
  listParams: EmployeeListQuery;
  companyId: string;
  clearSelection?: boolean;
}) {
  const t = useTranslations("employees");
  const tc = useTranslations("common");
  const ts = useTranslations("statuses");
  const [selected, setSelected] = useStoredSelection(`evs:employees-selection:${companyId}`);
  const [compact, setCompact] = useState(false);
  const [selectingAll, startSelectingAll] = useTransition();
  useEffect(() => {
    if (clearSelection) setSelected([]);
  }, [clearSelection, setSelected]);

  const allSelected = rows.length > 0 && rows.every((row) => selected.includes(row.id));
  const tooManySelected = selected.length > BULK_EMPLOYEE_LIMIT;
  const toggleAll = () => {
    const ids = rows.map((row) => row.id);
    setSelected((current) =>
      allSelected
        ? current.filter((id) => !ids.includes(id))
        : Array.from(new Set([...current, ...ids])),
    );
  };
  const toggle = (id: string) =>
    setSelected((current) => (current.includes(id) ? current.filter((value) => value !== id) : [...current, id]));
  const selectAllMatching = () =>
    startSelectingAll(async () => {
      const { ids } = await selectMatchingEmployeeIdsAction({
        q: listParams.q,
        ids: listParams.ids,
        status: listParams.status,
        department: listParams.department,
        deleted: listParams.deleted,
        photo: listParams.photo,
      });
      setSelected((current) => Array.from(new Set([...current, ...ids])));
    });
  const returnTo = employeeListHref(listParams);
  const sortLink = (field: EmployeeSort, label: string) => (
    <Link
      href={employeeSortHref(listParams, field)}
      className="inline-flex items-center gap-1 hover:text-ink"
      aria-label={t("sortByColumn", { column: label })}
    >
      {label}
      {listParams.sort === field ? (
        listParams.dir === "asc" ? (
          <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
        ) : (
          <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
        )
      ) : null}
    </Link>
  );
  const ariaSort = (field: EmployeeSort) =>
    listParams.sort === field ? (listParams.dir === "asc" ? "ascending" : "descending") : "none";

  if (rows.length === 0) {
    return <EmptyState title={t("noEmployees")} description={t("emptyHint")} />;
  }

  return (
    <div>
      {canWrite ? (
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <p className="text-sm font-medium text-muted">{t("bulkSelected", { count: selected.length })}</p>
          {selected.length > 0 ? (
            <Link
              href={`/employees?ids=${encodeURIComponent(selected.join(","))}`}
              className="btn btn-secondary btn-sm"
            >
              {t("viewSelected")}
            </Link>
          ) : null}
          {tooManySelected ? (
            <p className="text-xs font-semibold text-danger">{t("bulkLimit", { count: BULK_EMPLOYEE_LIMIT })}</p>
          ) : null}
          <form action="/cards" method="get" className="contents">
            {selected.map((id) => (
              <input key={id} type="hidden" name="ids" value={id} />
            ))}
            <button type="submit" className="btn btn-secondary btn-sm" disabled={selected.length === 0}>
              <IdCard className="h-4 w-4" aria-hidden="true" />
              {t("bulkPrint")}
            </button>
          </form>
          <ConfirmForm
            action={bulkSetEmployeeStatusAction}
            message={t("bulkConfirmActivate")}
            className="contents"
          >
            <input type="hidden" name="status" value="ACTIVE" />
            <input type="hidden" name="returnTo" value={returnTo} />
            {selected.map((id) => (
              <input key={id} type="hidden" name="ids" value={id} />
            ))}
            <button type="submit" className="btn btn-secondary btn-sm" disabled={selected.length === 0 || tooManySelected}>
              {t("bulkActivate")}
            </button>
          </ConfirmForm>
          <ConfirmForm
            action={bulkSetEmployeeStatusAction}
            message={t("bulkConfirmSuspend")}
            className="contents"
          >
            <input type="hidden" name="status" value="SUSPENDED" />
            <input type="hidden" name="returnTo" value={returnTo} />
            {selected.map((id) => (
              <input key={id} type="hidden" name="ids" value={id} />
            ))}
            <button type="submit" className="btn btn-secondary btn-sm" disabled={selected.length === 0 || tooManySelected}>
              {t("bulkSuspend")}
            </button>
          </ConfirmForm>
          <ConfirmForm
            action={bulkSetEmployeeStatusAction}
            message={t("bulkConfirmTerminate")}
            className="contents"
          >
            <input type="hidden" name="status" value="TERMINATED" />
            <input type="hidden" name="returnTo" value={returnTo} />
            {selected.map((id) => (
              <input key={id} type="hidden" name="ids" value={id} />
            ))}
            <button type="submit" className="btn btn-danger btn-sm" disabled={selected.length === 0 || tooManySelected}>
              {t("bulkTerminate")}
            </button>
          </ConfirmForm>
          {total > rows.length ? (
            <button
              type="button" className="btn btn-secondary btn-sm"
              onClick={selectAllMatching}
              disabled={selectingAll}
            >
              {selectingAll
                ? t("bulkSelecting")
                : total > BULK_EMPLOYEE_LIMIT
                  ? t("bulkSelectFirst", { count: BULK_EMPLOYEE_LIMIT, total })
                  : t("bulkSelectAll", { count: total })}
            </button>
          ) : null}
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => setSelected([])} disabled={selected.length === 0}>
            {t("bulkClear")}
          </button>
          <button
            type="button" className="btn btn-ghost btn-sm ms-auto"
            onClick={() => setCompact((value) => !value)}
            aria-pressed={compact}
            title={t("density")}
          >
            <Rows3 className="h-4 w-4" aria-hidden="true" />
            {compact ? t("densityCompact") : t("densityComfortable")}
          </button>
        </div>
      ) : null}

      <div className="table-wrap hidden md:block">
        <table className="table">
          <thead>
            <tr>
              {canWrite ? (
                <th className="th w-10">
                  <input
                    type="checkbox"
                    aria-label={t("selectAll")}
                    checked={allSelected}
                    onChange={toggleAll} className="h-4 w-4 rounded border-border text-brand focus:ring-brand"
                  />
                </th>
              ) : null}
              <th className="th" aria-sort={ariaSort("full_name")}>{sortLink("full_name", t("fullName"))}</th>
              <th className="th hidden md:table-cell">{t("department")}</th>
              <th className="th" aria-sort={ariaSort("status")}>{sortLink("status", t("statusLabel"))}</th>
              <th className="th hidden lg:table-cell">{t("card")}</th>
              <th className="th hidden xl:table-cell" aria-sort={ariaSort("created_at")}>
                {sortLink("created_at", tc("created"))}
              </th>
              <th className="th w-12">
                <span className="sr-only">{tc("actions")}</span>
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border bg-card">
            {rows.map((row) => {
              const cardInactive = row.status !== "ACTIVE";
              const expiringSoon =
                row.card?.status === "ACTIVE" && !cardInactive && row.card.expires_at.getTime() - Date.now() < 30 * 86400000;
              return (
                <tr key={row.id} className={cn("hover:bg-surface", compact ? "[&>td]:py-1.5" : "[&>td]:py-3")}>
                  {canWrite ? (
                    <td className="td">
                      <input
                        type="checkbox"
                        aria-label={`${tc("select")} ${row.full_name}`}
                        checked={selected.includes(row.id)}
                        onChange={() => toggle(row.id)} className="h-4 w-4 rounded border-border text-brand focus:ring-brand"
                      />
                    </td>
                  ) : null}
                  <td className="td">
                    <div className="flex min-w-0 items-center gap-3">
                      <div className="min-w-0">
                        <Link href={`/employees/${row.id}`} className="block truncate font-semibold text-ink hover:text-brand">
                          {row.full_name}
                        </Link>
                        <p className="truncate text-xs text-muted" dir="ltr">
                          {row.employee_code}
                        </p>
                      </div>
                    </div>
                  </td>
                  <td className="td hidden md:table-cell">
                    <p className="text-sm text-ink">{row.department ?? tc("dash")}</p>
                    <p className="text-xs text-muted">{row.job_title ?? ""}</p>
                  </td>
                  <td className="td">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge
                        tone={
                          row.status === "ACTIVE" ? "success" : row.status === "SUSPENDED" ? "warning" : "danger"
                        }
                      >
                        {ts(
                          row.status === "ACTIVE"
                            ? "employeeActive"
                            : row.status === "SUSPENDED"
                              ? "employeeSuspended"
                              : "employeeTerminated",
                        )}
                      </Badge>
                    </div>
                  </td>
                  <td className="td hidden lg:table-cell">
                    {row.card ? (
                      <div className="flex flex-col gap-1">
                        <Badge tone={row.card.status === "ACTIVE" ? (cardInactive ? "neutral" : "success") : "danger"}>
                          {row.card.status === "ACTIVE"
                            ? cardInactive
                              ? ts("cardInactive")
                              : ts("cardActive")
                            : ts("cardRevoked")}
                        </Badge>
                        <span className={cn("text-xs", expiringSoon ? "font-semibold text-warning" : "text-muted")}>
                          {t("validUntil")}: {formatDate(row.card.expires_at, locale)}
                        </span>
                      </div>
                    ) : (
                      <span className="text-xs text-muted">{t("noCard")}</span>
                    )}
                  </td>
                  <td className="td hidden text-xs text-muted xl:table-cell">{formatDate(row.created_at, locale)}</td>
                  <td className="td">
                    <details className="group relative">
                      <summary className="btn btn-ghost btn-icon list-none [&::-webkit-details-marker]:hidden" aria-label={tc("actions")}>
                        <ChevronDown className="h-4 w-4" aria-hidden="true" />
                      </summary>
                      <div className="absolute end-0 z-20 mt-1 w-52 rounded-card border border-border bg-card p-1.5 shadow-raised">
                        <Link href={`/employees/${row.id}`} className="block rounded-control px-3 py-2 text-sm hover:bg-surface">
                          {t("detailTitle")}
                        </Link>
                        {canWrite ? (
                          <Link
                            href={`/employees/${row.id}/edit`} className="block rounded-control px-3 py-2 text-sm hover:bg-surface"
                          >
                            {t("editEmployee")}
                          </Link>
                        ) : null}
                        {row.card?.status === "ACTIVE" && row.status === "ACTIVE" ? (
                          printingAllowed && row.card.has_token ? (
                            <a
                              href={`/api/admin/cards/${row.card.id}/pdf`} className="block rounded-control px-3 py-2 text-sm hover:bg-surface"
                            >
                              {t("printCard")}
                            </a>
                          ) : (
                            <span className="block cursor-not-allowed rounded-control px-3 py-2 text-sm text-subtle">
                              {t("printCard")}
                            </span>
                          )
                        ) : null}
                      </div>
                    </details>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <ul className="space-y-2 md:hidden">
        {rows.map((row) => {
          const cardInactive = row.status !== "ACTIVE";
          return (
            <li key={row.id} className="rounded-card border border-border bg-card p-3">
              <div className="flex items-start justify-between gap-2">
                <div className="flex min-w-0 items-start gap-2">
                  {canWrite ? (
                    <input
                      type="checkbox"
                      aria-label={`${tc("select")} ${row.full_name}`}
                      checked={selected.includes(row.id)}
                      onChange={() => toggle(row.id)}
                      className="mt-1 h-4 w-4 rounded border-border text-brand focus:ring-brand"
                    />
                  ) : null}
                  <div className="min-w-0">
                    <Link href={`/employees/${row.id}`} className="block truncate font-semibold text-ink hover:text-brand">
                      {row.full_name}
                    </Link>
                    <p className="truncate text-xs text-muted" dir="ltr">
                      {row.employee_code}
                    </p>
                  </div>
                </div>
                <Badge
                  tone={row.status === "ACTIVE" ? "success" : row.status === "SUSPENDED" ? "warning" : "danger"}
                >
                  {ts(
                    row.status === "ACTIVE"
                      ? "employeeActive"
                      : row.status === "SUSPENDED"
                        ? "employeeSuspended"
                        : "employeeTerminated",
                  )}
                </Badge>
              </div>
              <p className="mt-2 text-xs text-muted">
                {row.department ?? tc("dash")}
                {row.job_title ? ` · ${row.job_title}` : ""}
              </p>
              <div className="mt-2 flex items-center justify-between gap-2 border-t border-border pt-2">
                {row.card ? (
                  <span className="flex flex-wrap items-center gap-1.5">
                    <Badge tone={row.card.status === "ACTIVE" ? (cardInactive ? "neutral" : "success") : "danger"}>
                      {row.card.status === "ACTIVE"
                        ? cardInactive
                          ? ts("cardInactive")
                          : ts("cardActive")
                        : ts("cardRevoked")}
                    </Badge>
                    <span className="text-xs text-muted">{formatDate(row.card.expires_at, locale)}</span>
                  </span>
                ) : (
                  <span className="text-xs text-muted">{t("noCard")}</span>
                )}
                <Link href={`/employees/${row.id}`} className="link text-sm">
                  {t("detailTitle")}
                </Link>
              </div>
            </li>
          );
        })}
      </ul>

      {canWrite && selected.length > 0 && listParams.deleted !== "1" ? (
        <div className="mt-6 flex justify-end">
          <ConfirmForm action={bulkDeleteEmployeesAction} message={t("bulkConfirmDelete")} className="contents">
            <input type="hidden" name="returnTo" value={returnTo} />
            {selected.map((id) => (
              <input key={id} type="hidden" name="ids" value={id} />
            ))}
            <button
              type="submit"
              className="text-xs text-subtle underline-offset-2 hover:text-danger hover:underline disabled:pointer-events-none disabled:opacity-50"
              disabled={tooManySelected}
            >
              {t("bulkDelete")}
            </button>
          </ConfirmForm>
        </div>
      ) : null}
    </div>
  );
}
