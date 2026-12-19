import { eq, sql } from "drizzle-orm";
import { getDb, uid } from "@/db";
import { accords, formulas, ingredients, stockTransactions } from "@/db/schema";
import { analyseFormula, scaleToMass } from "./calc";

/**
 * Inventory movement, kept free of framework imports so it can be exercised
 * directly. Stock is held as neat material, so a formula's dosed solution is
 * converted back through each line's dilution before it is drawn down.
 */

export type Movement = { ingredientId: string; grams: number; cost?: number };

/** Neat grams of each material a compound of `compoundG` consumes. */
export async function computeBatchDraw(
  formulaId: string,
  compoundG: number,
  alcoholPricePerG: number,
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
    alcoholPricePerG,
  });

  const draw = new Map<string, number>();
  for (const { line, grams: g } of scaleToMass(analysis, compoundG)) {
    const neat = (g * line.dilution) / 100;
    draw.set(line.ingredient.id, (draw.get(line.ingredient.id) ?? 0) + neat);
  }
  const priceByIngredient = new Map(allIngredients.map((ingredient) => [ingredient.id, ingredient.pricePerG]));
  return [...draw.entries()].map(([ingredientId, grams]) => ({
    ingredientId,
    grams,
    cost: grams * (priceByIngredient.get(ingredientId) ?? 0),
  }));
}

/**
 * Applies movements to stock. `sign` is -1 to consume, +1 to give back.
 *
 * Done as one statement: a formula of 18 materials would otherwise be 36
 * sequential round-trips, which took four seconds against a remote database.
 */
export async function applyStockMovements(
  moves: Movement[],
  sign: 1 | -1,
  meta?: { type?: string; refType?: string; refId?: string; note?: string },
) {
  if (moves.length === 0) return;
  const db = getDb();

  const values = sql.join(
    moves.map((m) => sql`(${m.ingredientId}, ${sign * m.grams}::double precision)`),
    sql`, `,
  );

  const res = await db.execute<{ id: string; stock_g: number; delta: number }>(sql`
    UPDATE ${ingredients} AS i
       SET stock_g   = GREATEST(0, i.stock_g + v.delta),
           -- A draw is a use; a reversal gives stock back but the use still happened.
           last_used_at = CASE WHEN v.delta < 0 THEN now() ELSE i.last_used_at END,
           updated_at = now()
      FROM (VALUES ${values}) AS v(id, delta)
     WHERE i.id = v.id
    RETURNING i.id, i.stock_g, v.delta
  `);

  if (res.rows && res.rows.length > 0) {
    const txs = res.rows.map((r) => ({
      id: uid(),
      ingredientId: r.id,
      type: meta?.type ?? (sign === -1 ? "batch_draw" : "reversal"),
      deltaG: Number(r.delta),
      balanceAfterG: Number(r.stock_g),
      refType: meta?.refType ?? "batch",
      refId: meta?.refId ?? null,
      note: meta?.note ?? null,
    }));
    await db.insert(stockTransactions).values(txs);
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
