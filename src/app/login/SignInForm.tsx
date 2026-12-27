"use client";

import { useActionState, useState } from "react";
import { AuthError, AuthField, AuthLink, AuthSubmit } from "@/components/AuthShell";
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
            // 44px to tap; the negative margin keeps the label row its usual height.
            className="group -mb-1.5 -mr-3 -mt-[18px] min-h-11 min-w-11 px-2 text-[12px] font-medium text-dim outline-none hover:text-bright"
          >
            <span className="rounded px-1 group-focus-visible:outline-2 group-focus-visible:outline-jade">
              {shown ? "Hide" : "Show"}
            </span>
          </button>
        }
      />
      {state.error && <AuthError>{MESSAGES[state.error]}</AuthError>}
      <AuthSubmit pending={pending} pendingLabel="Signing in…">
        Continue
      </AuthSubmit>
      <AuthLink href="/reset">Forgot your password?</AuthLink>
    </form>
  );
}
