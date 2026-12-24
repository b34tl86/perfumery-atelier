import { and, eq, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { dilutionBottles, ingredients, stockTransactions } from "@/db/schema";
import { bottleId, isDiluted, roundPercent } from "./dilutionBottles";
import { moveStockSql } from "./stock";

/** Diluted bottles in the database, kept free of framework imports so they can be exercised directly. */

type Refused = { ok: false; error: string };
const refuse = (error: string): Refused => ({ ok: false, error });
const g = (v: number) => Number(v.toFixed(3));

/** Lists a strength on the material, so a formula offers it. */
const keepStrength = (ingredientId: string, percent: number) => sql`
  UPDATE ${ingredients}
     SET dilutions = (SELECT jsonb_agg(v ORDER BY v DESC) FROM (SELECT DISTINCT e::double precision AS v FROM jsonb_array_elements_text(dilutions || to_jsonb(${percent}::double precision)) AS e) AS s),
         updated_at = now()
   WHERE id = ${ingredientId}
`;

/** Makes up a solution: takes the neat material and the solvent, and fills the bottle. All of it or none. */
export async function makeDilution(input: { ingredientId: string; percent: number; totalG: number; solventId?: string | null }): Promise<{ ok: true; leftG: number } | Refused> {
  const percent = roundPercent(input.percent);
  const { ingredientId, totalG } = input;
  if (!Number.isFinite(percent) || !isDiluted(percent)) return refuse("Enter a strength above 0% and below 100%.");
  if (!Number.isFinite(totalG) || totalG <= 0) return refuse("Nothing to weigh out.");
  if (input.solventId === ingredientId) return refuse("Choose a solvent other than the material itself.");
  const db = getDb();
  const [material] = await db.select({ id: ingredients.id }).from(ingredients).where(eq(ingredients.id, ingredientId));
  if (!material) return refuse("Material not found.");

  const neatG = (totalG * percent) / 100;
  const moves = [{ ingredientId, grams: neatG }];
  if (input.solventId) moves.push({ ingredientId: input.solventId, grams: totalG - neatG });
  const id = bottleId(ingredientId, percent);
  const note = `Made ${g(totalG)} g at ${percent}%`;
  const [, filled] = await db.batch([
    db.execute(moveStockSql(moves, -1, { type: "batch_draw", refType: "dilution", refId: id, note })),
    db.execute<{ stock_g: number }>(sql`
      WITH filled AS (
        INSERT INTO ${dilutionBottles} AS b (id, ingredient_id, percent, stock_g)
        VALUES (${id}, ${ingredientId}, ${percent}::double precision, ${totalG}::double precision)
        ON CONFLICT (id) DO UPDATE SET stock_g = b.stock_g + EXCLUDED.stock_g, updated_at = now()
        RETURNING b.ingredient_id, b.percent, b.stock_g
      ), logged AS (
        INSERT INTO ${stockTransactions} (id, ingredient_id, dilution, type, delta_g, balance_after_g, ref_type, ref_id, note)
        SELECT gen_random_uuid()::text, ingredient_id, percent, 'dilution', ${totalG}::double precision, stock_g, 'dilution', ${id}, ${note} FROM filled
      )
      SELECT stock_g FROM filled
    `),
    db.execute(keepStrength(ingredientId, percent)),
  ]);
  return { ok: true, leftG: Number(filled.rows[0].stock_g) };
}

/** Sets what is in a bottle, for one made before bottles were counted, or after a check on the scale. */
export async function setBottleLeft(ingredientId: string, percentIn: number, leftG: number): Promise<{ ok: true } | Refused> {
  const percent = roundPercent(percentIn);
  if (!Number.isFinite(percent) || !isDiluted(percent)) return refuse("Only a diluted strength has its own bottle.");
  if (!Number.isFinite(leftG) || leftG < 0) return refuse("Enter 0 g or more.");
  const db = getDb();
  const [material] = await db.select({ id: ingredients.id }).from(ingredients).where(eq(ingredients.id, ingredientId));
  if (!material) return refuse("Material not found.");
  const id = bottleId(ingredientId, percent);
  await db.batch([
    db.insert(dilutionBottles).values({ id, ingredientId, percent }).onConflictDoNothing(),
    db.execute(sql`
      WITH moved AS (
        UPDATE ${dilutionBottles} AS b SET stock_g = ${leftG}::double precision, updated_at = now()
          FROM (SELECT id, stock_g FROM ${dilutionBottles} WHERE id = ${id} FOR UPDATE) AS o
         WHERE b.id = o.id
        RETURNING b.ingredient_id, b.percent, b.stock_g, b.stock_g - o.stock_g AS moved
      )
      INSERT INTO ${stockTransactions} (id, ingredient_id, dilution, type, delta_g, balance_after_g, ref_type, ref_id, note)
      SELECT gen_random_uuid()::text, ingredient_id, percent, 'correction', moved, stock_g, 'dilution', ${id}, 'Amount in the bottle corrected' FROM moved WHERE moved <> 0
    `),
    db.execute(keepStrength(ingredientId, percent)),
  ]);
  return { ok: true };
}

export type BottleSummary = { percent: number; stockG: number; madeG: number; usedG: number };

/** A material's bottles, with what was made and what batches used, both in grams of solution. */
export async function bottlesOf(ingredientId: string): Promise<BottleSummary[]> {
  return getDb()
    .select({
      percent: dilutionBottles.percent,
      stockG: dilutionBottles.stockG,
      madeG: sql<number>`COALESCE(SUM(${stockTransactions.deltaG}) FILTER (WHERE ${stockTransactions.type} = 'dilution'), 0)::double precision`,
      usedG: sql<number>`COALESCE(-SUM(${stockTransactions.deltaG}) FILTER (WHERE ${stockTransactions.type} IN ('batch_draw', 'reversal')), 0)::double precision`,
    })
    .from(dilutionBottles)
    .leftJoin(stockTransactions, and(eq(stockTransactions.ingredientId, dilutionBottles.ingredientId), eq(stockTransactions.dilution, dilutionBottles.percent)))
    .where(eq(dilutionBottles.ingredientId, ingredientId))
    .groupBy(dilutionBottles.id)
    .orderBy(sql`${dilutionBottles.percent} DESC`);
}
