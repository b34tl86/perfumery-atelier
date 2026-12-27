"use client";

import { useState, useTransition } from "react";
import { unstable_rethrow } from "next/navigation";
import { moveAuthenticator, startTwoStep, stopTwoStep } from "@/app/login/actions";
import { Button, Panel } from "./ui";

const box = "w-full rounded border border-ink-700 bg-ink-950 px-3 py-2 text-[13px] text-bright outline-none focus:border-jade pointer-coarse:min-h-11 pointer-coarse:text-[16px]";

const CHANGES = {
  start: { button: "Turn on two-step sign-in", action: startTwoStep, submit: "Continue", text: "Next you set up an app on your phone. It is on once you finish that, and your other devices are signed out." },
  move: { button: "Move to a new phone", action: moveAuthenticator, submit: "Continue", text: "Your old phone and its recovery codes work until the new phone is set up. Then you get new recovery codes, and your other devices are signed out." },
  stop: { button: "Turn off", action: stopTwoStep, submit: "Turn off two-step", text: "After this your password is enough. Your other devices are signed out." },
} as const;

/** My account: everybody's own two-step sign-in. */
export function TwoStepPanel({ on, required }: { on: boolean; required: boolean }) {
  const [change, setChange] = useState<keyof typeof CHANGES | null>(null);
  const [result, setResult] = useState<{ ok: boolean; message: string } | null>(null);
  const [busy, start] = useTransition();
  const choices = !on ? (["start"] as const) : required ? (["move"] as const) : (["move", "stop"] as const);
  const chosen = choices.some((k) => k === change) && change ? CHANGES[change] : null;

  const choose = (next: keyof typeof CHANGES | null) => {
    setChange(next);
    setResult(null);
  };
  const send = (work: () => Promise<{ ok: boolean; message: string }>) => {
    setResult(null);
    start(async () => {
      const answer = await work().catch((err) => {
        // Going on to setup, or to sign in again, arrives here too.
        unstable_rethrow(err);
        return { ok: false, message: "The app could not be reached. Try again." };
      });
      setResult(answer);
      if (answer.ok) setChange(null);
    });
  };

  return (
    <Panel title="Two-step sign-in">
      <div className="flex flex-col gap-4 p-4">
        <p className="text-[12px] leading-relaxed text-dim">
          {on
            ? `On. You sign in with your password and a code from your phone.${required ? " It is required for your account." : ""}`
            : "Off. With it on, you sign in with your password and a code from your phone, so a stolen password is not enough."}
        </p>
        <div className="flex flex-wrap gap-2">
          {choices.map((k) => (
            <Button key={k} type="button" aria-expanded={change === k} disabled={busy} onClick={() => choose(change === k ? null : k)}>{CHANGES[k].button}</Button>
          ))}
        </div>
        {chosen && (
          <form
            key={change}
            className="flex flex-col gap-4 border-t border-ink-800 pt-4"
            onSubmit={(e) => {
              e.preventDefault();
              const data = new FormData(e.currentTarget);
              send(() => chosen.action(data));
            }}
          >
            <p className="text-[12px] leading-relaxed text-dim">{chosen.text}</p>
            <div className="grid gap-4 md:grid-cols-2">
              <label className="mb-0 flex flex-col gap-1.5 text-[12px] font-medium text-dim">
                Your password
                <input type="password" name="currentPassword" required autoComplete="current-password" className={box} />
              </label>
              {on && (
                <label className="mb-0 flex flex-col gap-1.5 text-[12px] font-medium text-dim">
                  Code from your app, or a recovery code
                  <input name="code" required autoComplete="one-time-code" autoCapitalize="characters" spellCheck={false} className={box} />
                </label>
              )}
            </div>
            <div className="flex flex-wrap justify-end gap-2">
              <Button type="button" disabled={busy} onClick={() => choose(null)}>Cancel</Button>
              <Button type="submit" variant={change === "stop" ? "danger" : "primary"} disabled={busy}>{busy ? "Checking…" : chosen.submit}</Button>
            </div>
          </form>
        )}
        <p role="status" className={`text-[12px] ${result?.ok ? "text-ok" : "text-warn"}`}>{result?.message}</p>
      </div>
    </Panel>
  );
}
