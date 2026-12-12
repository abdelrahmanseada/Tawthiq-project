"use client";

import { useRef, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { AlertTriangle } from "lucide-react";

/**
 * Wraps a Server Action form with an in-app confirmation dialog so destructive
 * actions (revoke, delete, terminate, rollback) always require an explicit confirmation.
 */
export function ConfirmForm({
  action,
  message,
  children,
  className,
}: {
  action: (formData: FormData) => void | Promise<void>;
  message: string;
  children: ReactNode;
  className?: string;
}) {
  const t = useTranslations("common");
  const dialogRef = useRef<HTMLDialogElement>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const confirmedRef = useRef(false);

  return (
    <>
      <form
        ref={formRef}
        action={action}
        className={className}
        onSubmit={(event) => {
          if (confirmedRef.current) {
            confirmedRef.current = false;
            return;
          }
          event.preventDefault();
          dialogRef.current?.showModal();
        }}
      >
        {children}
      </form>
      <dialog
        ref={dialogRef}
        className="w-[min(92vw,430px)] rounded-card border border-border bg-card p-0 text-ink shadow-raised backdrop:bg-black/40"
        onClose={() => {
          confirmedRef.current = false;
        }}
        onClick={(event) => {
          if (event.target === dialogRef.current) dialogRef.current?.close();
        }}
      >
        <div className="flex gap-3 p-5">
          <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-danger-tint text-danger">
            <AlertTriangle className="h-5 w-5" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <h2 className="text-base font-semibold text-ink">{t("confirmTitle")}</h2>
            <p className="mt-1 text-sm leading-relaxed text-muted">{message}</p>
          </div>
        </div>
        <div className="flex justify-end gap-2 border-t border-border px-5 py-3">
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => dialogRef.current?.close()}>
            {t("cancel")}
          </button>
          <button
            type="button"
            className="btn btn-danger btn-sm"
            onClick={() => {
              confirmedRef.current = true;
              dialogRef.current?.close();
              formRef.current?.requestSubmit();
            }}
          >
            {t("confirm")}
          </button>
        </div>
      </dialog>
    </>
  );
}
