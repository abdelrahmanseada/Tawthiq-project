"use client";

import Link from "next/link";
import { useActionState } from "react";
import { useTranslations } from "next-intl";
import { resetPasswordAction, type ResetPasswordState } from "./actions";
import { SubmitButton } from "@/components/SubmitButton";
import { Alert, Field } from "@/components/ui";

const ERROR_KEYS = {
  invalid_token: "resetInvalidBody",
  expired_token: "resetInvalidBody",
  used_token: "resetInvalidBody",
  too_many_attempts: "tooManyAttempts",
} as const;

export function ResetPasswordForm({ token }: { token: string }) {
  const t = useTranslations("auth");
  const tv = useTranslations("validation");
  const te = useTranslations("errors");
  const [state, formAction] = useActionState<ResetPasswordState, FormData>(resetPasswordAction, {});

  const message = (code: string | undefined): string | undefined => {
    if (!code) return undefined;
    return tv.has(code) ? tv(code) : tv("unknown");
  };

  const banner = state.error && state.error !== "validation" ? t(ERROR_KEYS[state.error]) : null;

  return (
    <form action={formAction} className="space-y-4" noValidate>
      {banner ? <Alert tone="danger">{banner}</Alert> : null}
      {state.error === "validation" && !state.fieldErrors?.new_password && !state.fieldErrors?.confirm_password ? (
        <Alert tone="danger">{te("invalidInput")}</Alert>
      ) : null}

      <input type="hidden" name="token" value={token} />

      <Field
        label={t("newPassword")}
        htmlFor="new_password"
        hint={t("passwordPolicyHint")}
        error={message(state.fieldErrors?.new_password)}
      >
        <input
          id="new_password"
          name="new_password"
          type="password"
          autoComplete="new-password"
          required
          minLength={12}
          maxLength={128}
          className="input"
          dir="ltr"
        />
      </Field>

      <Field
        label={t("confirmPassword")}
        htmlFor="confirm_password"
        error={message(state.fieldErrors?.confirm_password)}
      >
        <input
          id="confirm_password"
          name="confirm_password"
          type="password"
          autoComplete="new-password"
          required
          minLength={12}
          maxLength={128}
          className="input"
          dir="ltr"
        />
      </Field>

      <SubmitButton className="btn btn-primary w-full" pendingText={t("resetSubmitting")}>
        {t("resetSubmit")}
      </SubmitButton>

      <p className="text-center text-sm text-muted">
        <Link className="underline underline-offset-2" href="/forgot-password">
          {t("requestNewLink")}
        </Link>
      </p>
    </form>
  );
}
