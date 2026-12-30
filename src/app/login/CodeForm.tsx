"use client";

import { useActionState, useState } from "react";
import { AuthCheck, AuthError, AuthField, AuthLink, AuthSubmit } from "@/components/AuthShell";
import { Button } from "@/components/ui";
import { finishSetup, verifyCode } from "./actions";
import type { CodeState } from "./state";

/** The code box, for signing in or, with `setup`, for finishing the setup of two-step, which `signedIn` started in My account. */
export function CodeForm({ next, setup = false, signedIn = false }: { next: string; setup?: boolean; signedIn?: boolean }) {
  const [state, action, pending] = useActionState(setup ? finishSetup : verifyCode, {} as CodeState);
  const retry = Boolean(state.error);

  return (
    <form action={action} className="flex flex-col gap-4">
      <input type="hidden" name="next" value={next} />
      {setup && (
        // It was ticked if a code was sent, so a wrong code does not untick it.
        <AuthCheck key={`saved-${retry}`} name="saved" required defaultChecked={retry}>
          I saved the recovery codes
        </AuthCheck>
      )}
      <AuthField
        key={`code-${retry}`}
        label={setup ? "6-digit code from the app" : "Code from your authenticator app"}
        type="text"
        name="code"
        required
        // On the setup page the steps above come first, so the cursor waits.
        autoFocus={!setup || retry}
        inputMode={setup ? "numeric" : "text"}
        autoComplete="one-time-code"
        autoCapitalize="characters"
        spellCheck={false}
        hint={setup ? undefined : "Lost your phone? Type a recovery code instead."}
      />
      {state.error === "wrong" && (
        <AuthError>That code is not right, or it was already used. Try the next one the app shows.</AuthError>
      )}
      {state.error === "wait" && <AuthError>Too many attempts. Wait fifteen minutes and try again.</AuthError>}
      {state.error === "expired" && (
        <AuthError>
          This took too long.{" "}
          <a href={signedIn ? "/settings" : "/login"} className="underline underline-offset-2">
            {signedIn ? "Start again in Settings." : "Sign in again."}
          </a>
        </AuthError>
      )}
      <AuthSubmit pending={pending} pendingLabel="Checking…">
        {setup ? "Finish" : "Sign in"}
      </AuthSubmit>
      {signedIn ? <AuthLink href="/settings">Stop and go back</AuthLink> : <AuthLink href="/login">Back to sign in</AuthLink>}
    </form>
  );
}

export function CopyCodes({ codes }: { codes: string[] }) {
  const [said, setSaid] = useState("");
  const copy = () =>
    // Missing altogether when the page is not on https.
    Promise.resolve(navigator.clipboard?.writeText(codes.join("\n")) ?? Promise.reject())
      .then(() => setSaid("Copied"))
      .catch(() => setSaid("Could not copy. Write them down."));
  return (
    <div className="flex items-center gap-3">
      <Button type="button" onClick={copy} className="min-h-11">
        {said === "Copied" ? "Copied" : "Copy codes"}
      </Button>
      <span role="status" className="text-[12px] text-dim">
        {said}
      </span>
    </div>
  );
}
