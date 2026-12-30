import { bottleId, bottlesAfterReturn, splitDraw, type Bottle } from "./dilutionBottles";
import type { Movement } from "./stock";

/*
 * What correcting a recorded batch does to stock. The window shows it and the
 * server does it, both from here.
 */

export type BatchSize = { volumeMl: number; concentration: number; density: number; units: number };

export const sizeChanged = (a: BatchSize, b: BatchSize) =>
  a.volumeMl !== b.volumeMl || a.concentration !== b.concentration || a.density !== b.density || a.units !== b.units;

/** A weighed batch holds what went on the scale: more units only share it out. Not rounded, or the grams would drift. */
export const splitWeighed = (prior: BatchSize, units: number): BatchSize => ({ ...prior, units, volumeMl: (prior.volumeMl * prior.units) / units });

/** Weighed on the bench: the oil it made says so, or its notes when it is older than that mark. */
export const isWeighed = (batch: { concentration: number; notes: string | null }, oil?: { concentrateOnly?: boolean | null } | null): boolean =>
  !!oil?.concentrateOnly || (batch.concentration === 100 && !!batch.notes?.startsWith("Weighed on bench scale"));

/** Grams of compound in the whole batch, and of the alcohol that fills its bottles. */
export const masses = ({ volumeMl, density, units, concentration }: BatchSize) => {
  const total = volumeMl * density * units;
  const compound = (total * concentration) / 100;
  return { compound, alcohol: Math.max(0, total - compound) };
};

/**
 * What a batch takes at another size: its own stored draw made larger or
 * smaller, never the formula again, which may have changed since. `bottles`
 * are as they stand now, before the batch gives anything back.
 */
export function resizeDraw(prior: BatchSize & { deductions: Movement[] }, next: BatchSize, alcoholId: string | undefined, bottles: readonly Bottle[]): Movement[] {
  const { deductions } = prior;
  const [was, now] = [masses(prior), masses(next)];
  const ratio = now.compound / was.compound;
  const doses = deductions.flatMap(({ ingredientId, dilution, grams }) => {
    // Less than the bottles needed means their alcohol was never drawn.
    const bottling = ingredientId === alcoholId && !dilution && grams >= was.alcohol - 1e-6;
    const neat = bottling ? Math.max(0, grams - was.alcohol) * ratio + now.alcohol : grams * ratio;
    return neat > 0 ? [{ ingredientId, dilution: dilution ?? 100, grams: dilution ? (neat * 100) / dilution : neat }] : [];
  });
  const perGram = new Map<string, number>();
  for (const { ingredientId: id } of deductions) {
    const lines = deductions.filter((d) => d.ingredientId === id && d.cost !== undefined);
    const grams = lines.reduce((s, d) => s + d.grams, 0);
    if (grams > 0) perGram.set(id, lines.reduce((s, d) => s + d.cost!, 0) / grams);
  }
  return splitDraw(doses, bottlesAfterReturn(bottles, deductions)).map((m) => {
    const price = perGram.get(m.ingredientId);
    return price === undefined ? m : { ...m, cost: m.grams * price };
  });
}

/** One material, or one of its diluted bottles, in grams of what it holds. `change` is below 0 when stock goes down. */
export type StockChange = { ingredientId: string; dilution?: number; change: number; have: number; after: number; short: boolean };

export function stockChanges(prior: Movement[], next: Movement[], materials: readonly { id: string; stockG: number }[], bottles: readonly Bottle[]): StockChange[] {
  const rows = new Map<string, { ingredientId: string; dilution?: number; back: number; needed: number }>();
  const row = ({ ingredientId, dilution }: Movement) => {
    const key = dilution ? bottleId(ingredientId, dilution) : ingredientId;
    const r = rows.get(key) ?? { ingredientId, ...(dilution ? { dilution } : {}), back: 0, needed: 0 };
    rows.set(key, r);
    return r;
  };
  const held = (m: Movement, neat: number) => (m.dilution ? (neat * 100) / m.dilution : neat);
  for (const m of prior) row(m).back += held(m, m.takenG ?? m.grams);
  for (const m of next) row(m).needed += held(m, m.grams);
  return [...rows].flatMap(([key, { back, needed, ...what }]) => {
    const have = what.dilution ? bottles.find((b) => bottleId(b.ingredientId, b.percent) === key)?.stockG : materials.find((m) => m.id === key)?.stockG;
    // Erased since: there is no stock to change.
    if (have === undefined) return [];
    const after = Math.max(0, have + back - needed);
    return [{ ...what, change: after - have, have, after, short: needed > have + back + 1e-6 }];
  }).sort((a, b) => Number(b.short) - Number(a.short) || Math.abs(b.change) - Math.abs(a.change));
}
