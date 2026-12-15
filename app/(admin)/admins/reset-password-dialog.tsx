"use client";

import { useEffect, useRef, useState } from "react";
import { useActionState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { AlertTriangle } from "lucide-react";
import { CopyButton } from "@/components/CopyButton";
import { SubmitButton } from "@/components/SubmitButton";
import { Alert, Field } from "@/components/ui";
import { resetAdminPasswordAction, type ResetAdminPasswordState } from "./actions";

/**
 * Reset dialog. It is mounted only while open, so the revealed temporary
 * password is discarded from client state as soon as the dialog closes.
 */
export function ResetPasswordDialog({ targetId, targetName }: { targetId: string; targetName: string }) {
  const t = useTranslations("admins");
  const [open, setOpen] = useState(false);

  return (
    <>
      <button type="button" className="btn btn-secondary btn-sm" onClick={() => setOpen(true)}>
        {t("resetPassword")}
      </button>
      {open ? (
        <ResetPasswordModal targetId={targetId} targetName={targetName} onClose={() => setOpen(false)} />
      ) : null}
    </>
  );
}

function ResetPasswordModal({
  targetId,
  targetName,
  onClose,
}: {
  targetId: string;
  targetName: string;
  onClose: () => void;
}) {
  const t = useTranslations("admins");
  const tv = useTranslations("validation");
  const te = useTranslations("errors");
  const tc = useTranslations("common");
  const router = useRouter();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [mode, setMode] = useState<"generate" | "custom">("generate");
  const [state, formAction] = useActionState<ResetAdminPasswordState, FormData>(resetAdminPasswordAction, {});

  useEffect(() => {
    dialogRef.current?.showModal();
  }, []);

  useEffect(() => {
    if (state.result) router.refresh();
  }, [state.result, router]);

  const fieldError = (field: string) => {
    const code = state.fieldErrors?.[field];
    if (!code) return undefined;
    return tv.has(code) ? tv(code) : tv("unknown");
  };

  return (
    <dialog
      ref={dialogRef}
      aria-label={t("resetPassword")}
      className="w-[min(92vw,480px)] rounded-card border border-border bg-card p-0 text-ink shadow-raised backdrop:bg-black/40"
      onClose={onClose}
      onClick={(event) => {
        if (event.target === dialogRef.current) dialogRef.current?.close();
      }}
    >
      <div className="flex gap-3 border-b border-border p-5">
        <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-warning-tint text-warning">
          <AlertTriangle className="h-5 w-5" aria-hidden="true" />
        </span>
        <div className="min-w-0">
          <h2 className="text-base font-semibold text-ink">{t("resetPasswordTitle", { name: targetName })}</h2>
          <p className="mt-1 text-sm leading-relaxed text-muted">{t("resetPasswordWarning")}</p>
        </div>
      </div>

      {state.result ? (
        <div className="space-y-4 p-5">
          <div>
            <p className="label">{t("temporaryPassword")}</p>
            <code className="block select-all break-all rounded-control border border-border bg-surface px-3 py-2 font-mono text-sm text-ink" dir="ltr">
              {state.result.password}
            </code>
            <CopyButton text={state.result.password} label={t("copyPassword")} />
          </div>
          <Alert tone="warning">{t("temporaryPasswordNotice")}</Alert>
          <div className="flex justify-end">
            <button type="button" className="btn btn-primary btn-sm" onClick={() => dialogRef.current?.close()}>
              {tc("close")}
            </button>
          </div>
        </div>
      ) : (
        <form action={formAction} className="space-y-4 p-5" noValidate>
          <input type="hidden" name="admin_id" value={targetId} />

          {state.error === "rate_limited" ? <Alert tone="danger">{t("resetPasswordRateLimited")}</Alert> : null}
          {state.error === "cannot_reset_self" ? <Alert tone="danger">{t("resetPasswordSelf")}</Alert> : null}
          {state.error === "not_found" ? <Alert tone="danger">{t("resetPasswordNotFound")}</Alert> : null}
          {state.error === "validation" && !state.fieldErrors?.new_password ? (
            <Alert tone="danger">{te("invalidInput")}</Alert>
          ) : null}

          <fieldset className="space-y-2">
            <legend className="label">{t("passwordMode")}</legend>
            <label className="flex items-start gap-2 text-sm text-ink">
              <input
                type="radio"
                name="mode"
                value="generate"
                checked={mode === "generate"}
                onChange={() => setMode("generate")}
                className="mt-1"
              />
              <span>
                <span className="font-medium">{t("generatePassword")}</span>
                <span className="block text-xs text-muted">{t("generatePasswordHint")}</span>
              </span>
            </label>
            <label className="flex items-start gap-2 text-sm text-ink">
              <input
                type="radio"
                name="mode"
                value="custom"
                checked={mode === "custom"}
                onChange={() => setMode("custom")}
                className="mt-1"
              />
              <span>
                <span className="font-medium">{t("setPassword")}</span>
                <span className="block text-xs text-muted">{t("setPasswordHint")}</span>
              </span>
            </label>
          </fieldset>

          {mode === "custom" ? (
            <Field label={t("newPassword")} htmlFor="reset_new_password" error={fieldError("new_password")}>
              <input
                id="reset_new_password"
                name="new_password"
                type="password"
                autoComplete="new-password"
                minLength={12}
                maxLength={128}
                className="input"
                dir="ltr"
              />
            </Field>
          ) : null}

          <label className="flex items-start gap-2 text-sm text-ink">
            <input type="checkbox" name="reset_two_factor" className="mt-1" />
            <span>
              <span className="font-medium">{t("resetTwoFactor")}</span>
              <span className="block text-xs text-muted">{t("resetTwoFactorHint")}</span>
            </span>
          </label>

          <div className="flex justify-end gap-2 border-t border-border pt-4">
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => dialogRef.current?.close()}>
              {tc("cancel")}
            </button>
            <SubmitButton className="btn btn-danger btn-sm" pendingText={t("resetting")}>
              {t("resetPassword")}
            </SubmitButton>
          </div>
        </form>
      )}
    </dialog>
  );
}
