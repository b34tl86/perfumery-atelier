import { useState } from "react";
import { unstable_rethrow } from "next/navigation";

type Answer = { ok: true } | { ok: false; error: string };

/** Sends one thing to the app at a time, and keeps what it said when it refused. */
export function useAct() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  /** The answer when it was done. `lost` when none came: the same thing can then be sent again. */
  const act = async <T extends Answer>(run: () => Promise<T>): Promise<Extract<T, { ok: true }> | { ok: false; lost: boolean }> => {
    setBusy(true);
    setError("");
    try {
      const res = await run();
      if (res.ok) return res as Extract<T, { ok: true }>;
      setError(res.error);
      return { ok: false, lost: false };
    } catch (err) {
      unstable_rethrow(err);
      setError("No answer from the app. Check your connection and try again.");
      return { ok: false, lost: true };
    } finally {
      setBusy(false);
    }
  };
  return { busy, error, act, setError };
}
