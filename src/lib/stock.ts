import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { accords, formulas, ingredients } from "@/db/schema";
import { analyseFormula, scaleToMass } from "./calc";

/**
 * Inventory movement, kept free of framework imports so it can be exercised
 * directly. Stock is held as neat material, so a formula's dosed solution is
 * converted back through each line's dilution before it is drawn down.
 */

export type Movement = { ingredientId: string; grams: number };

/** Neat grams of each material a compound of `compoundG` consumes. */
export async function computeBatchDraw(
  formulaId: string,
  compoundG: number,
  alcoholPricePerKg: number,
): Promise<Movement[]> {
  const db = getDb();
  const [[formula], allIngredients, allAccords] = await Promise.all([
    db.select().from(formulas).where(eq(formulas.id, formulaId)),
    db.select().from(ingredients),
    db.select().from(accords),
  ]);
  if (!formula) return [];

  const analysis = analyseFormula(formula.components, allIngredients, allAccords, {
    concentration: formula.concentration,
    alcoholPricePerKg,
  });

  const draw = new Map<string, number>();
  for (const { line, grams: g } of scaleToMass(analysis, compoundG)) {
    const neat = (g * line.dilution) / 100;
    draw.set(line.ingredient.id, (draw.get(line.ingredient.id) ?? 0) + neat);
  }
  return [...draw.entries()].map(([ingredientId, grams]) => ({ ingredientId, grams }));
}

/** Applies movements to stock. `sign` is -1 to consume, +1 to give back. */
export async function applyStockMovements(moves: Movement[], sign: 1 | -1) {
  const db = getDb();
  for (const m of moves) {
    const rows = await db.select().from(ingredients).where(eq(ingredients.id, m.ingredientId));
    const current = rows[0];
    if (!current) continue;
    await db
      .update(ingredients)
      .set({ stockG: Math.max(0, current.stockG + sign * m.grams), updatedAt: new Date() })
      .where(eq(ingredients.id, m.ingredientId));
  }
}

/** Compound mass a batch of finished product requires, grams. */
export function batchCompoundMass(o: {
  volumeMl: number;
  density: number;
  concentration: number;
  units: number;
}) {
  return ((o.volumeMl * o.density * o.concentration) / 100) * o.units;
}
