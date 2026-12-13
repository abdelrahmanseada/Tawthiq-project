"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { useTranslations } from "next-intl";
import { startLoginAction, type LoginState } from "./actions";
import { SubmitButton } from "@/components/SubmitButton";
import { Alert, Field } from "@/components/ui";

const ERROR_KEYS = {
  invalid_credentials: "invalidCredentials",
  account_locked: "accountLocked",
  too_many_attempts: "tooManyAttempts",
  invalid_code: "invalidCode",
  validation: "invalidCredentials",
} as const;

export function LoginForm() {
  const t = useTranslations("auth");
  const [state, formAction] = useActionState<LoginState, FormData>(startLoginAction, {});
  const [showPassword, setShowPassword] = useState(false);
  const [capsLock, setCapsLock] = useState(false);

  return (
    <form action={formAction} className="space-y-4" noValidate>
      {state.error ? <Alert tone="danger">{t(ERROR_KEYS[state.error])}</Alert> : null}

      <Field label={t("email")} htmlFor="email">
        <input
          id="email"
          name="email"
          type="email"
          autoComplete="username"
          required
          maxLength={254}
          defaultValue={state.email ?? ""} className="input"
          dir="ltr"
        />
      </Field>

      <Field label={t("password")} htmlFor="password">
        <div className="relative">
          <input
            id="password"
            name="password"
            type={showPassword ? "text" : "password"}
            autoComplete="current-password"
            required
            maxLength={128}
            className="input pr-24"
            dir="ltr"
            onKeyDown={(event) => setCapsLock(event.getModifierState("CapsLock"))}
            onKeyUp={(event) => setCapsLock(event.getModifierState("CapsLock"))}
          />
          <button
            type="button"
            aria-pressed={showPassword}
            aria-controls="password"
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => setShowPassword((visible) => !visible)}
            className="absolute inset-y-0 end-1 my-auto h-9 rounded-control px-2 text-xs font-semibold text-brand hover:bg-surface"
          >
            {showPassword ? t("hidePassword") : t("showPassword")}
          </button>
        </div>
        {capsLock ? (
          <p className="hint text-warning-fg" role="status">
            {t("capsLockOn")}
          </p>
        ) : null}
      </Field>

      <SubmitButton className="btn btn-primary w-full" pendingText={t("signingIn")}>
        {t("signIn")}
      </SubmitButton>

      <p className="text-center text-sm">
        <Link className="underline underline-offset-2" href="/forgot-password">
          {t("forgotPassword")}
        </Link>
      </p>
    </form>
  );
}
