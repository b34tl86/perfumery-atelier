/**
 * What a warning colour is allowed to mean. Red and amber only work while
 * they are rare, so each has one job:
 *
 *   danger  — something owned has run out; act now
 *   warn    — something owned is running low
 *   neutral — information, not a problem (a wishlist item has not run out)
 *   done    — already dealt with (ordered)
 *   off     — set aside (skipped)
 */
export type Tone = "danger" | "warn" | "neutral" | "done" | "off";

export const TONE_COLOUR: Record<Tone, string> = {
  danger: "var(--color-danger)",
  warn: "var(--color-warn)",
  neutral: "var(--color-ink-500)",
  done: "var(--color-jade)",
  off: "var(--color-ink-700)",
};

/** For sorting by status: higher needs doing sooner. */
export const toneUrgency = (tone: Tone) => ["off", "done", "neutral", "warn", "danger"].indexOf(tone);

/** The one colour signal a Shopping row carries. */
export function shoppingTone(row: { owned: boolean; stockG: number; skipped: boolean; ordered: boolean }): Tone {
  if (row.skipped) return "off";
  if (row.ordered) return "done";
  if (!row.owned) return "neutral";
  return row.stockG <= 0 ? "danger" : "warn";
}
