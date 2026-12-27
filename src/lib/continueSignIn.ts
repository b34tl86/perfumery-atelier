import "server-only";

import { redirect } from "next/navigation";
import type { users } from "@/db/schema";
import { startPending, startSession } from "./auth";
import { nextStep, safeNext } from "./signInStep";
import { ensureTotpSecret, recordSignIn } from "./users";

/**
 * Where every proven password goes, whether typed, just chosen or just reset:
 * to the second step if this person has one, otherwise in. The user must be as
 * the database has them now, because a session or a pending step issued for an
 * older session version does not count.
 */
export async function continueSignIn(user: typeof users.$inferSelect, next: string): Promise<never> {
  if (user.disabledAt) redirect("/login");

  const to = safeNext(next);
  const step = nextStep(user);
  if (step === "done") {
    await recordSignIn(user.id);
    await startSession(user);
    redirect(to);
  }

  // The failure count stays as it is: only a right code clears it.
  if (step === "setup") await ensureTotpSecret(user.id);
  await startPending(user);
  redirect(`/login/${step}${to === "/" ? "" : `?next=${encodeURIComponent(to)}`}`);
}
