import { bottleId, bottlesAfterReturn, splitDraw, type Bottle } from "./dilutionBottles";
import { findAlcoholIngredient, isAlcohol } from "./inspiredOilStock";
import type { Movement } from "./stock";

/*
 * What correcting a recorded batch does to stock. The window shows it and the
 * server does it, both from here.
 */

/** Less than this is what rounding leaves, not something to weigh. */
const TINY_G = 1e-6;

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
 *
 * The alcohol that fills the bottles goes by the new size instead. It is the
 * one this batch used, though new batches may take another by now; one that
 * needed none takes today's. Needed and not in the draw, it was never taken.
 */
export function resizeDraw(prior: BatchSize & { deductions: Movement[] }, next: BatchSize, library: Parameters<typeof findAlcoholIngredient>[0], bottles: readonly Bottle[]): Movement[] {
  const { deductions } = prior;
  if (deductions.length === 0) return [];
  const [was, now] = [masses(prior), masses(next)];
  const ratio = now.compound / was.compound;
  const alcohols = new Set(library.filter(isAlcohol).map((i) => i.id));
  const filled = deductions.filter((d) => !d.dilution && alcohols.has(d.ingredientId) && d.grams >= was.alcohol - TINY_G).sort((a, b) => b.grams - a.grams)[0];
  const alcoholId = filled?.ingredientId ?? (was.alcohol < TINY_G ? findAlcoholIngredient(library)?.id : undefined);

  // The recipe's own lines, without the bottles' alcohol.
  const recipe = deductions.map((d) => (d === filled ? { ...d, grams: Math.max(0, d.grams - was.alcohol) } : d)).filter((d) => d.grams > TINY_G);
  const doses = recipe.map(({ ingredientId, dilution, grams }) => ({ ingredientId, dilution: dilution ?? 100, grams: (grams * ratio * 100) / (dilution ?? 100) }));
  const perGram = new Map<string, number>();
  for (const { ingredientId: id } of recipe) {
    const lines = recipe.filter((d) => d.ingredientId === id && d.cost !== undefined);
    const grams = lines.reduce((s, d) => s + d.grams, 0);
    if (grams > 0) perGram.set(id, lines.reduce((s, d) => s + d.cost!, 0) / grams);
  }
  const moves: Movement[] = splitDraw(doses, bottlesAfterReturn(bottles, deductions)).map((m) => {
    const price = perGram.get(m.ingredientId);
    return price === undefined ? m : { ...m, cost: m.grams * price };
  });
  // It carries no cost, as in withAlcohol: costing the oil this batch made adds its alcohol again.
  if (!alcoholId || now.alcohol < TINY_G) return moves;
  const own = moves.find((m) => m.ingredientId === alcoholId && !m.dilution);
  return own ? moves.map((m) => (m === own ? { ...m, grams: m.grams + now.alcohol } : m)) : [...moves, { ingredientId: alcoholId, grams: now.alcohol }];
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
    return [{ ...what, change: after - have, have, after, short: needed > have + back + TINY_G }];
  }).sort((a, b) => Number(b.short) - Number(a.short) || Math.abs(b.change) - Math.abs(a.change));
}
