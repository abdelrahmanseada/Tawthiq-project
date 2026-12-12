"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import type { ImportStatus } from "@prisma/client";
import { AlertTriangle, FileSpreadsheet, Trash2 } from "lucide-react";
import { Alert, Badge, EmptyState, cn } from "@/components/ui";
import { deleteImportBatchAction, deleteImportBatchesAction } from "./actions";

export interface ImportHistoryItem {
  id: string;
  filename: string;
  total_rows: number;
  failed_count: number;
  status: ImportStatus;
  formatted_created_at: string;
}

type ConfirmState =
  | { kind: "single"; batch: ImportHistoryItem }
  | { kind: "bulk"; batches: ImportHistoryItem[] }
  | { kind: "clear"; batches: ImportHistoryItem[] }
  | null;

type ToastState = {
  kind: "success" | "error";
  message: string;
} | null;

export function ImportHistoryTable({ batches }: { batches: ImportHistoryItem[] }) {
  const t = useTranslations("imports");
  const tc = useTranslations("common");
  const router = useRouter();

  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [confirmState, setConfirmState] = useState<ConfirmState>(null);
  const [submitting, setSubmitting] = useState(false);
  const [toast, setToast] = useState<ToastState>(null);

  const selectAllRef = useRef<HTMLInputElement | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const batchIdSet = useMemo(() => new Set(batches.map((batch) => batch.id)), [batches]);

  const activeSelectedIds = useMemo(
    () => selectedIds.filter((id) => batchIdSet.has(id)),
    [selectedIds, batchIdSet],
  );
  const selectedSet = useMemo(() => new Set(activeSelectedIds), [activeSelectedIds]);

  const allSelected = batches.length > 0 && activeSelectedIds.length === batches.length;
  const someSelected = activeSelectedIds.length > 0 && activeSelectedIds.length < batches.length;

  useEffect(() => {
    if (selectAllRef.current) {
      selectAllRef.current.indeterminate = someSelected;
    }
  }, [someSelected]);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!confirmState) return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape" && !submitting) {
        setConfirmState(null);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [confirmState, submitting]);

  function showToast(nextToast: NonNullable<ToastState>) {
    setToast(nextToast);
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
      toastTimerRef.current = null;
    }, 4500);
  }

  function statusLabel(status: ImportStatus) {
    return status === "PENDING"
      ? t("statusPending")
      : status === "PROCESSING"
        ? t("statusProcessing")
        : status === "DONE"
          ? t("statusDone")
          : status === "FAILED"
            ? t("statusFailed")
            : t("statusRolledBack");
  }

  function statusTone(status: ImportStatus) {
    return status === "DONE"
      ? "success"
      : status === "FAILED"
        ? "danger"
        : status === "PROCESSING"
          ? "info"
          : "neutral";
  }

  function toggleAll() {
    if (allSelected) {
      setSelectedIds([]);
    } else {
      setSelectedIds(batches.map((batch) => batch.id));
    }
  }

  function toggleOne(id: string) {
    setSelectedIds((current) => (current.includes(id) ? current.filter((value) => value !== id) : [...current, id]));
  }

  async function handleConfirmDelete() {
    if (!confirmState || submitting) return;
    setSubmitting(true);

    try {
      const result =
        confirmState.kind === "single"
          ? await deleteImportBatchAction({ id: confirmState.batch.id })
          : await deleteImportBatchesAction({ ids: confirmState.batches.map((batch) => batch.id) });

      if (!result.ok) {
        showToast({
          kind: "error",
          message: result.error === "forbidden" ? t("deleteForbidden") : t("deleteFailed"),
        });
        return;
      }

      if (confirmState.kind === "single") {
        setSelectedIds((current) => current.filter((id) => id !== confirmState.batch.id));
      } else {
        const removedIds = new Set(confirmState.batches.map((batch) => batch.id));
        setSelectedIds((current) => current.filter((id) => !removedIds.has(id)));
      }

      setConfirmState(null);

      if (result.deleted > 0) {
        showToast({
          kind: "success",
          message: t("deleteSuccess", { count: result.deleted }),
        });
      } else {
        showToast({
          kind: "error",
          message: t("deleteNothingDone"),
        });
      }

      router.refresh();
    } catch {
      showToast({
        kind: "error",
        message: t("deleteFailed"),
      });
    } finally {
      setSubmitting(false);
    }
  }

  if (batches.length === 0) {
    return <EmptyState title={t("noBatches")} />;
  }

  const selectedBatches = batches.filter((batch) => selectedSet.has(batch.id));
  const dialogBatches =
    confirmState?.kind === "single"
      ? [confirmState.batch]
      : confirmState?.kind === "bulk" || confirmState?.kind === "clear"
        ? confirmState.batches
        : [];
  const dialogPendingCount = dialogBatches.filter((batch) => batch.status === "PENDING").length;
  const dialogHasCompleted = dialogBatches.some((batch) => batch.status === "DONE");

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <p className="text-sm font-medium text-muted">
          {t("selectedCount", { count: activeSelectedIds.length })}
        </p>
        <button
          type="button"
          className="btn btn-danger btn-sm"
          disabled={activeSelectedIds.length === 0 || submitting}
          onClick={() => setConfirmState({ kind: "bulk", batches: selectedBatches })}
        >
          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
          {t("deleteSelected")}
        </button>
        {activeSelectedIds.length > 0 ? (
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            disabled={submitting}
            onClick={() => setSelectedIds([])}
          >
            {tc("clear")}
          </button>
        ) : null}
        <button
          type="button"
          className="btn btn-secondary btn-sm ms-auto text-danger"
          disabled={batches.length === 0 || submitting}
          onClick={() => setConfirmState({ kind: "clear", batches })}
        >
          {t("clearHistory")}
        </button>
      </div>

      <div className="table-wrap">
        <table className="table">
          <thead>
            <tr>
              <th className="th w-10">
                <input
                  ref={selectAllRef}
                  type="checkbox"
                  aria-label={t("selectAll")}
                  checked={allSelected}
                  disabled={batches.length === 0 || submitting}
                  onChange={toggleAll}
                  className="h-4 w-4 rounded border-border text-brand focus:ring-brand disabled:cursor-not-allowed disabled:opacity-50"
                />
              </th>
              <th className="th">{t("filename")}</th>
              <th className="th">{t("totalRows")}</th>
              <th className="th">{tc("status")}</th>
              <th className="th hidden sm:table-cell">{t("createdAt")}</th>
              <th className="th text-end">
                <span className="sr-only">{tc("actions")}</span>
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {batches.map((batch) => {
              const isSelected = selectedSet.has(batch.id);

              return (
                <tr key={batch.id} className={cn("hover:bg-surface", isSelected && "bg-brand-tint")}>
                  <td className="td">
                    <input
                      type="checkbox"
                      aria-label={t("selectBatch", { name: batch.filename })}
                      checked={isSelected}
                      disabled={submitting}
                      onChange={() => toggleOne(batch.id)}
                      className="h-4 w-4 rounded border-border text-brand focus:ring-brand disabled:cursor-not-allowed disabled:opacity-50"
                    />
                  </td>
                  <td className="td max-w-[14rem]">
                    <p className="flex items-center gap-1.5 font-medium text-ink">
                      <FileSpreadsheet className="h-4 w-4 shrink-0 text-brand" aria-hidden="true" />
                      <span className="truncate">{batch.filename}</span>
                    </p>
                    {batch.failed_count > 0 ? (
                      <p className="text-xs text-danger">{t("errorsFound", { count: batch.failed_count })}</p>
                    ) : null}
                  </td>
                  <td className="td tabular-nums">{batch.total_rows}</td>
                  <td className="td">
                    <Badge tone={statusTone(batch.status)}>{statusLabel(batch.status)}</Badge>
                  </td>
                  <td className="td hidden whitespace-nowrap text-xs text-muted sm:table-cell">
                    {batch.formatted_created_at}
                  </td>
                  <td className="td text-end">
                    <div className="inline-flex items-center justify-end gap-2 whitespace-nowrap">
                      <Link href={`/imports/${batch.id}`} className="link text-xs">
                        {t("viewBatch")}
                      </Link>
                      <button
                        type="button"
                        disabled={submitting}
                        onClick={() => setConfirmState({ kind: "single", batch })}
                        aria-label={`${t("deleteBatch")} ${batch.filename}`}
                        className="btn btn-ghost btn-sm min-h-8 px-2 text-danger hover:bg-danger-tint disabled:text-subtle disabled:hover:bg-transparent"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{t("deleteBatch")}</span>
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {confirmState ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          onClick={() => {
            if (!submitting) setConfirmState(null);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="import-delete-dialog-title"
            className="card w-full max-w-md space-y-4 p-5 shadow-raised"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex items-start gap-3">
              <div
                className={cn(
                  "flex h-10 w-10 shrink-0 items-center justify-center rounded-full",
                  dialogPendingCount > 0 ? "bg-warning-tint text-warning-fg" : "bg-danger-tint text-danger-fg",
                )}
              >
                <AlertTriangle className="h-5 w-5" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <h3 id="import-delete-dialog-title" className="text-base font-semibold text-ink">
                  {confirmState.kind === "single"
                    ? confirmState.batch.status === "PENDING"
                      ? t("confirmPendingTitle")
                      : t("confirmDeleteTitle")
                    : confirmState.kind === "bulk"
                      ? t("confirmBulkTitle")
                      : t("confirmClearTitle")}
                </h3>
                {confirmState.kind === "single" ? (
                  <p className="mt-1 truncate text-xs font-medium text-muted">{confirmState.batch.filename}</p>
                ) : null}
              </div>
            </div>

            {confirmState.kind === "single" ? (
              confirmState.batch.status === "PENDING" ? (
                <Alert tone="warning">{t("confirmPendingBody")}</Alert>
              ) : confirmState.batch.status === "DONE" ? (
                <p className="text-sm leading-relaxed text-muted">{t("confirmCompletedNote")}</p>
              ) : (
                <p className="text-sm leading-relaxed text-muted">
                  {t("confirmDeleteBody", { name: confirmState.batch.filename })}
                </p>
              )
            ) : (
              <div className="space-y-3">
                <p className="text-sm leading-relaxed text-muted">
                  {confirmState.kind === "bulk"
                    ? t("confirmBulkBody", { count: confirmState.batches.length })
                    : t("confirmClearBody", { count: confirmState.batches.length })}
                </p>
                {dialogHasCompleted ? (
                  <p className="text-xs leading-relaxed text-muted">{t("confirmCompletedNote")}</p>
                ) : null}
                {dialogPendingCount > 0 ? (
                  <Alert tone="warning">{t("confirmBulkPendingWarning", { count: dialogPendingCount })}</Alert>
                ) : null}
              </div>
            )}

            <div className="flex flex-wrap justify-end gap-2 pt-1">
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                disabled={submitting}
                onClick={() => setConfirmState(null)}
              >
                {tc("cancel")}
              </button>
              <button
                type="button"
                className="btn btn-danger btn-sm"
                disabled={submitting}
                aria-busy={submitting}
                onClick={handleConfirmDelete}
              >
                {submitting ? t("deleting") : t("deleteBatch")}
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {toast ? (
        <div
          role={toast.kind === "error" ? "alert" : "status"}
          className={cn(
            "fixed bottom-4 end-4 z-[80] max-w-sm rounded-control border px-4 py-3 text-sm font-medium shadow-raised",
            toast.kind === "error"
              ? "border-danger bg-danger-tint text-danger-fg"
              : "border-success bg-success-tint text-success-fg",
          )}
        >
          {toast.message}
        </div>
      ) : null}
    </div>
  );
}
