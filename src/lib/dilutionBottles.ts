import type { Movement } from "./stock";

/**
 * A bottle of made-up solution, one for each material and strength. Its stock
 * is grams of solution; a batch's draw is always counted in neat grams, so
 * costs and history read the same whichever bottle a material came from.
 */

export interface Bottle {
  ingredientId: string;
  percent: number;
  /** Grams of solution left. */
  stockG: number;
}
/** One dosed line: `grams` is grams of the solution at `dilution` percent. */
export interface Dose {
  ingredientId: string;
  dilution: number;
  grams: number;
}

export const roundPercent = (p: number) => Number(p.toFixed(2));
/** Fixed by what the bottle holds, so filling one twice, or restoring a backup, meets the same row. */
export const bottleId = (ingredientId: string, percent: number) => `${ingredientId}:${roundPercent(percent)}`;
export const isDiluted = (percent: number) => percent > 0 && roundPercent(percent) < 100;
/** Below this a bottle is empty: it is what rounding leaves, not something to weigh. */
const EMPTY_G = 1e-6;

/** The bottles once these moves are given back to them. */
export const bottlesAfterReturn = <T extends Bottle>(bottles: readonly T[], returned: readonly Movement[]): T[] =>
  bottles.map((b) => {
    const back = returned.find((m) => m.dilution && bottleId(m.ingredientId, m.dilution) === bottleId(b.ingredientId, b.percent));
    return back ? { ...b, stockG: b.stockG + ((back.takenG ?? back.grams) * 100) / back.dilution! } : b;
  });

/** Neat grams to take from the material and from its diluted bottles. A bottle goes first; what it lacks is taken neat. */
export function splitDraw(doses: readonly Dose[], bottles: readonly Bottle[]): { ingredientId: string; grams: number; dilution?: number }[] {
  const left = new Map(bottles.map((b) => [bottleId(b.ingredientId, b.percent), b.stockG]));
  const neat = new Map<string, number>();
  const solution = new Map<string, { ingredientId: string; dilution: number; grams: number }>();
  for (const { ingredientId, dilution, grams } of doses) {
    const key = bottleId(ingredientId, dilution);
    const has = isDiluted(dilution) ? (left.get(key) ?? 0) : 0;
    const taken = has > EMPTY_G ? Math.min(has, grams) : 0;
    if (taken > 0) {
      left.set(key, has - taken);
      const row = solution.get(key) ?? { ingredientId, dilution: roundPercent(dilution), grams: 0 };
      row.grams += taken;
      solution.set(key, row);
    }
    if (grams > taken || taken === 0) neat.set(ingredientId, (neat.get(ingredientId) ?? 0) + ((grams - taken) * dilution) / 100);
  }
  return [
    ...[...neat].map(([ingredientId, grams]) => ({ ingredientId, grams })),
    ...[...solution.values()].map((s) => ({ ingredientId: s.ingredientId, grams: (s.grams * s.dilution) / 100, dilution: s.dilution })),
  ];
}
