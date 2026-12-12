"use client";

import Link from "next/link";
import { useActionState } from "react";
import { useTranslations } from "next-intl";
import { requestPasswordResetAction, type ForgotPasswordState } from "./actions";
import { SubmitButton } from "@/components/SubmitButton";
import { Alert, Field } from "@/components/ui";

export function ForgotPasswordForm() {
  const t = useTranslations("auth");
  const tv = useTranslations("validation");
  const [state, formAction] = useActionState<ForgotPasswordState, FormData>(requestPasswordResetAction, {});

  const message = (code: string | undefined): string | undefined => {
    if (!code) return undefined;
    return tv.has(code) ? tv(code) : tv("unknown");
  };

  if (state.success) {
    return (
      <div className="space-y-4">
        <Alert tone="success">{t("resetLinkSent")}</Alert>
        <p className="text-sm text-muted">
          <Link className="underline underline-offset-2" href="/login">
            {t("backToLogin")}
          </Link>
        </p>
      </div>
    );
  }

  return (
    <form action={formAction} className="space-y-4" noValidate>
      {state.error === "too_many_attempts" ? <Alert tone="danger">{t("tooManyAttempts")}</Alert> : null}
      {state.error === "validation" && !state.fieldErrors?.email ? (
        <Alert tone="danger">{t("forgotInvalidEmail")}</Alert>
      ) : null}

      <Field label={t("email")} htmlFor="email" error={message(state.fieldErrors?.email)}>
        <input
          id="email"
          name="email"
          type="email"
          autoComplete="username"
          required
          maxLength={254}
          defaultValue={state.email ?? ""}
          className="input"
          dir="ltr"
        />
      </Field>

      <SubmitButton className="btn btn-primary w-full" pendingText={t("sendingResetLink")}>
        {t("sendResetLink")}
      </SubmitButton>

      <p className="text-center text-sm text-muted">
        <Link className="underline underline-offset-2" href="/login">
          {t("backToLogin")}
        </Link>
      </p>
    </form>
  );
}
