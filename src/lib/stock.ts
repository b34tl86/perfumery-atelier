import { eq, sql, type SQL } from "drizzle-orm";
import { getDb } from "@/db";
import { accords, batches, dilutionBottles, formulas, ingredients, stockTransactions } from "@/db/schema";
import { analyseFormula, scaleToMass } from "./calc";
import { bottleId, splitDraw, type Dose } from "./dilutionBottles";
import { findAlcoholIngredient, type StockIngredientLike } from "./inspiredOilStock";

/**
 * Inventory movement, kept free of framework imports so it can be exercised
 * directly. Stock is held as neat material, so a formula's dosed solution is
 * converted back through each line's dilution before it is drawn down.
 */

/**
 * `grams` is what the batch used; `takenG` is what stock had to give, less when
 * it ran out. With `dilution` they come from that diluted bottle, and are the
 * neat grams in the solution taken.
 */
export type Movement = { ingredientId: string; grams: number; takenG?: number; cost?: number; dilution?: number };

/**
 * Adds the alcohol that fills a batch's bottles. It carries no cost: what a
 * draw costs becomes the price of the oil the batch made, and costing that oil
 * adds its alcohol again.
 */
export function withAlcohol(moves: Movement[], alcoholG: number, library: readonly StockIngredientLike[]): Movement[] {
  const alcohol = alcoholG > 0 ? findAlcoholIngredient(library) : null;
  if (!alcohol) return moves;
  if (!moves.some((m) => m.ingredientId === alcohol.id && !m.dilution)) return [...moves, { ingredientId: alcohol.id, grams: alcoholG }];
  return moves.map((m) => (m.ingredientId === alcohol.id && !m.dilution ? { ...m, grams: m.grams + alcoholG } : m));
}

/** Whether these can be drawn or weighed. An amount below 0 would put stock up instead. */
export const realAmounts = (...amounts: unknown[]): boolean => amounts.every((n) => typeof n === "number" && Number.isFinite(n) && n >= 0);

/** What a batch's doses take, from diluted bottles first, with its cost. */
export async function drawFor(doses: Dose[], library: readonly { id: string; pricePerG: number }[]): Promise<Movement[]> {
  if (!doses.every((d) => realAmounts(d.grams, d.dilution))) throw new Error("A line has an amount or a strength below 0. Correct the formula first.");
  const bottles = await getDb().select().from(dilutionBottles);
  const price = new Map(library.map((i) => [i.id, i.pricePerG]));
  return splitDraw(doses, bottles).map((m) => ({ ...m, cost: m.grams * (price.get(m.ingredientId) ?? 0) }));
}

/** Neat grams of each material a compound of `compoundG` consumes, and `alcoholG` of alcohol for its bottles. */
export async function computeBatchDraw(
  formulaId: string,
  compoundG: number,
  alcoholPricePerG: number,
  alcoholG = 0,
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

  const doses = scaleToMass(analysis, compoundG).map(({ line, grams }) => ({ ingredientId: line.ingredient.id, dilution: line.dilution, grams }));
  const moves = await drawFor(doses, allIngredients);
  return withAlcohol(moves, alcoholG, allIngredients);
}

type MoveMeta = { type?: string; refType?: string; refId?: string; note?: string };
type MovedRow = { id: string; stock_g: number; moved: number };

/**
 * The statement that moves stock and writes the stock history for it, together
 * or not at all. `sign` is -1 to consume, +1 to give back; `when` holds it back
 * unless the condition is true. Stock stops at zero.
 *
 * Done as one statement: a formula of 18 materials would otherwise be 36
 * sequential round-trips, which took four seconds against a remote database.
 */
export function moveStockSql(moves: Movement[], sign: 1 | -1, meta?: MoveMeta, when: SQL = sql`true`): SQL<MovedRow> {
  const values = sql.join(
    moves.map((m) => sql`(${m.ingredientId}, ${sign * (sign === 1 ? (m.takenG ?? m.grams) : m.grams)}::double precision)`),
    sql`, `,
  );
  return sql`
    WITH moved AS (
      UPDATE ${ingredients} AS i
         SET stock_g   = GREATEST(0, b.stock_g + b.delta),
             -- A draw is a use; a reversal gives stock back but the use still happened.
             last_used_at = CASE WHEN b.delta < 0 THEN now() ELSE i.last_used_at END,
             updated_at = now()
        FROM (SELECT o.id, o.stock_g, v.delta
                FROM ${ingredients} AS o
                JOIN (VALUES ${values}) AS v(id, delta) ON o.id = v.id
               WHERE ${when}
                 FOR UPDATE OF o) AS b
       WHERE i.id = b.id
      RETURNING i.id, i.stock_g, i.stock_g - b.stock_g AS moved
    ), logged AS (
      INSERT INTO ${stockTransactions} (id, ingredient_id, type, delta_g, balance_after_g, ref_type, ref_id, note)
      SELECT gen_random_uuid()::text, id, ${meta?.type ?? (sign === -1 ? "batch_draw" : "reversal")}::text, moved, stock_g,
             ${meta?.refType ?? "batch"}::text, ${meta?.refId ?? null}::text, ${meta?.note ?? null}::text
        FROM moved
    )
    SELECT id, stock_g, moved FROM moved
  `;
}

/** The same for diluted bottles. Moves are neat grams; the bottle and its history are grams of solution. */
function moveBottleSql(moves: Movement[], sign: 1 | -1, meta?: MoveMeta): SQL<MovedRow> {
  const values = sql.join(
    moves.map((m) => sql`(${bottleId(m.ingredientId, m.dilution!)}, ${(sign * (sign === 1 ? (m.takenG ?? m.grams) : m.grams) * 100) / m.dilution!}::double precision)`),
    sql`, `,
  );
  return sql`
    WITH moved AS (
      UPDATE ${dilutionBottles} AS i
         SET stock_g = GREATEST(0, b.stock_g + b.delta), updated_at = now()
        FROM (SELECT o.id, o.stock_g, v.delta
                FROM ${dilutionBottles} AS o
                JOIN (VALUES ${values}) AS v(id, delta) ON o.id = v.id
                 FOR UPDATE OF o) AS b
       WHERE i.id = b.id
      RETURNING i.id, i.ingredient_id, i.percent, i.stock_g, i.stock_g - b.stock_g AS moved
    ), logged AS (
      INSERT INTO ${stockTransactions} (id, ingredient_id, dilution, type, delta_g, balance_after_g, ref_type, ref_id, note)
      SELECT gen_random_uuid()::text, ingredient_id, percent, ${meta?.type ?? (sign === -1 ? "batch_draw" : "reversal")}::text, moved, stock_g,
             ${meta?.refType ?? "batch"}::text, ${meta?.refId ?? null}::text, ${meta?.note ?? null}::text
        FROM moved
    )
    SELECT id, stock_g, moved FROM moved
  `;
}

/** Each move with the grams that really moved as `takenG`, so giving back returns those and not the grams asked for. */
export function withTaken(moves: Movement[], rows: MovedRow[]): Movement[] {
  const moved = new Map(rows.map((r) => [r.id, Math.abs(Number(r.moved))]));
  return moves.map((m) => ({ ...m, takenG: moved.get(m.ingredientId) ?? 0 }));
}

/** Applies movements to stock and returns what each really moved. */
export async function applyStockMovements(moves: Movement[], sign: 1 | -1, meta?: MoveMeta): Promise<Movement[]> {
  if (moves.length === 0) return [];
  const db = getDb();
  const neat = moves.filter((m) => !m.dilution);
  const diluted = moves.filter((m) => m.dilution);
  if (diluted.length === 0) return withTaken(neat, (await db.execute<MovedRow>(moveStockSql(neat, sign, meta))).rows);

  const fromBottles = db.execute<MovedRow>(moveBottleSql(diluted, sign, meta));
  const [bottleRes, neatRes] = neat.length
    ? await db.batch([fromBottles, db.execute<MovedRow>(moveStockSql(neat, sign, meta))])
    : [await fromBottles, null];
  const moved = new Map(bottleRes.rows.map((r) => [r.id, Math.abs(Number(r.moved))]));
  return [
    ...withTaken(neat, neatRes?.rows ?? []),
    ...diluted.map((m) => ({ ...m, takenG: ((moved.get(bottleId(m.ingredientId, m.dilution!)) ?? 0) * m.dilution!) / 100 })),
  ];
}

/** Takes a recorded batch's materials from stock and keeps on the batch what each really gave. */
export async function drawBatch(batchId: string, deductions: Movement[], note: string) {
  if (deductions.length === 0) return;
  const taken = await applyStockMovements(deductions, -1, { type: "batch_draw", refType: "batch", refId: batchId, note });
  await getDb().update(batches).set({ deductions: taken }).where(eq(batches.id, batchId));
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
