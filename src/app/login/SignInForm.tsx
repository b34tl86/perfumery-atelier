"use client";

import { useActionState, useState } from "react";
import { AuthError, AuthField, AuthSubmit } from "@/components/AuthShell";
import { signIn } from "./actions";
import type { SignInState } from "./state";

const MESSAGES: Record<NonNullable<SignInState["error"]>, string> = {
  wrong: "That email and password do not match an account.",
  wait: "Too many attempts. Wait fifteen minutes and try again.",
};

export function SignInForm({ next }: { next: string }) {
  const [state, action, pending] = useActionState(signIn, {} as SignInState);
  const [shown, setShown] = useState(false);
  // After a failed attempt the email is already there; the cursor goes to the
  // field that has to be typed again.
  const retry = Boolean(state.error);

  return (
    <form action={action} className="flex flex-col gap-4">
      <input type="hidden" name="next" value={next} />
      <AuthField
        key={`email-${state.email ?? ""}`}
        label="Email"
        type="email"
        name="email"
        required
        autoFocus={!retry}
        autoComplete="username"
        defaultValue={state.email}
      />
      <AuthField
        key={`password-${retry}`}
        label="Password"
        type={shown ? "text" : "password"}
        name="password"
        required
        autoFocus={retry}
        autoComplete="current-password"
        aside={
          <button
            type="button"
            aria-pressed={shown}
            onClick={() => setShown((v) => !v)}
            className="rounded px-1 py-0.5 text-[11px] font-medium text-dim hover:text-bright focus-visible:outline-2 focus-visible:outline-jade"
          >
            {shown ? "Hide" : "Show"}
          </button>
        }
      />
      {state.error && <AuthError>{MESSAGES[state.error]}</AuthError>}
      <AuthSubmit pending={pending} pendingLabel="Signing in…">
        Sign in
      </AuthSubmit>
      <p className="text-[11px] leading-relaxed text-dim">
        Can’t sign in? There is no reset email. The account can be reset in the database; the
        README explains how.
      </p>
    </form>
  );
}
