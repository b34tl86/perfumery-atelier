/**
 * A weigh in progress, kept in this browser so a reload, a closed dialog or a
 * phone that ran flat does not lose what is already in the vessel.
 *
 * One per formula or accord. The batch size is saved with it, because the page
 * goes back to its default size on a reload: ticks shown against another
 * size's targets would be wrong at the scale.
 */
type Line = { key: string; targetG: number; dilution: number | null };

export interface WeighProgress {
  batchSize: number;
  savedAt: number;
  /** Ticked lines, with the target and dilution each was weighed to. */
  done: Record<string, { targetG: number; dilution: number | null }>;
  /** Grams that actually went in, where they were typed. */
  actual: Record<string, number>;
  /** Grams already in for a line that needs topping up, after the batch was scaled up. */
  partial: Record<string, number>;
}

/** Half a milligram: below anything the bench weighs. */
const SAME_G = 0.0005;
export const sameGrams = (a: number, b: number) => Math.abs(a - b) < SAME_G;

export function makeProgress(
  lines: Line[],
  batchSize: number,
  doneKeys: Set<string>,
  actual: Record<string, number>,
  partial: Record<string, number> = {},
  now = Date.now(),
): WeighProgress {
  const done: WeighProgress["done"] = {};
  for (const l of lines) if (doneKeys.has(l.key)) done[l.key] = { targetG: l.targetG, dilution: l.dilution };
  return { batchSize, savedAt: now, done, actual, partial };
}

/**
 * The batch grows so that one overdosed line is right. That line is finished;
 * every other weighed line is now short, so it goes back on the list with what
 * is already in the vessel remembered.
 */
export function scaleUp(slipKey: string, doneKeys: Set<string>, actual: Record<string, number>, partial: Record<string, number>, lines: Line[]) {
  const nextActual = { ...actual };
  const nextPartial = { ...partial };
  for (const l of lines) {
    if (l.key === slipKey || !doneKeys.has(l.key)) continue;
    nextPartial[l.key] = actual[l.key] ?? l.targetG;
    delete nextActual[l.key];
  }
  delete nextActual[slipKey];
  delete nextPartial[slipKey];
  return { doneKeys: new Set([slipKey]), actual: nextActual, partial: nextPartial };
}

/**
 * Saved progress laid over the lines as they are now. If the formula was edited
 * since, a ticked line keeps the weight that really went in, and one that is
 * gone or at another dilution is counted in `lost` rather than dropped quietly.
 */
export function restoreProgress(saved: WeighProgress, lines: Line[]) {
  const byKey = new Map(lines.map((l) => [l.key, l]));
  const doneKeys = new Set<string>();
  const actual: Record<string, number> = {};
  for (const [key, g] of Object.entries(saved.actual)) if (byKey.has(key)) actual[key] = g;
  const partial: Record<string, number> = {};
  let lost = 0;
  for (const [key, g] of Object.entries(saved.partial)) {
    if (byKey.has(key)) partial[key] = g;
    else if (!saved.done[key]) lost++;
  }
  for (const [key, was] of Object.entries(saved.done)) {
    const line = byKey.get(key);
    if (!line || line.dilution !== was.dilution) {
      lost++;
      delete actual[key];
      delete partial[key];
      continue;
    }
    doneKeys.add(key);
    if (actual[key] === undefined && !sameGrams(line.targetG, was.targetG)) actual[key] = was.targetG;
  }
  return { doneKeys, actual, partial, lost };
}

/** What a saved weigh has in the vessel. */
export const gramsIn = (p: WeighProgress) =>
  Object.entries(p.done).reduce((s, [key, was]) => s + (p.actual[key] ?? was.targetG), 0) +
  Object.entries(p.partial).reduce((s, [key, g]) => s + (p.done[key] ? 0 : g), 0);

/** Null for anything that is not a saved weigh: browser storage can hold whatever. */
export function parseProgress(raw: string | null): WeighProgress | null {
  try {
    const p = JSON.parse(raw ?? "null");
    const weights = (o: unknown) => !!o && typeof o === "object" && Object.values(o).every(Number.isFinite);
    const ok =
      p && Number.isFinite(p.batchSize) && p.batchSize > 0 && Number.isFinite(p.savedAt) &&
      p.done && typeof p.done === "object" && Object.values(p.done).every((d) => Number.isFinite((d as Line | null)?.targetG)) &&
      weights(p.actual) && weights(p.partial);
    return ok ? p : null;
  } catch {
    return null;
  }
}

const storageKey = (id: string) => `weigh:${id}`;

export function loadProgress(id: string): WeighProgress | null {
  try {
    return parseProgress(localStorage.getItem(storageKey(id)));
  } catch {
    return null; // Private windows and blocked site data both throw.
  }
}

/** Saves, or clears when nothing has been weighed. False if the browser refused. */
export function storeProgress(id: string, p: WeighProgress | null): boolean {
  try {
    if (p && (Object.keys(p.done).length || Object.keys(p.actual).length || Object.keys(p.partial).length)) localStorage.setItem(storageKey(id), JSON.stringify(p));
    else localStorage.removeItem(storageKey(id));
    return true;
  } catch {
    return false;
  }
}
