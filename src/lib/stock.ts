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

/** The one refusal of `drawFor`, in the words the person reads. */
export const BAD_LINE = "A line has an amount or a strength below 0. Correct the formula first.";

/** What a batch's doses take, from diluted bottles first, with its cost. `returned` is what goes back to stock just before. */
export async function drawFor(doses: Dose[], library: readonly { id: string; pricePerG: number }[], returned: Movement[] = []): Promise<Movement[]> {
  if (!doses.every((d) => realAmounts(d.grams, d.dilution))) throw new Error(BAD_LINE);
  const bottles = (await getDb().select().from(dilutionBottles)).map((b) => {
    const back = returned.find((m) => m.dilution && bottleId(m.ingredientId, m.dilution) === b.id);
    return back ? { ...b, stockG: b.stockG + ((back.takenG ?? back.grams) * 100) / back.dilution! } : b;
  });
  const price = new Map(library.map((i) => [i.id, i.pricePerG]));
  return splitDraw(doses, bottles).map((m) => ({ ...m, cost: m.grams * (price.get(m.ingredientId) ?? 0) }));
}

/** Neat grams of each material a compound of `compoundG` consumes, and `alcoholG` of alcohol for its bottles. */
export async function computeBatchDraw(
  formulaId: string,
  compoundG: number,
  alcoholPricePerG: number,
  alcoholG = 0,
  returned: Movement[] = [],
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
  const moves = await drawFor(doses, allIngredients, returned);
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
 * The history gets the clock's time, not the transaction's, so a return and a new
 * draw sent together still list in the order they happened.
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
      INSERT INTO ${stockTransactions} (id, ingredient_id, type, delta_g, balance_after_g, ref_type, ref_id, note, created_at)
      SELECT gen_random_uuid()::text, id, ${meta?.type ?? (sign === -1 ? "batch_draw" : "reversal")}::text, moved, stock_g,
             ${meta?.refType ?? "batch"}::text, ${meta?.refId ?? null}::text, ${meta?.note ?? null}::text, clock_timestamp()
        FROM moved
    )
    SELECT id, stock_g, moved FROM moved
  `;
}

/** The same for diluted bottles. Moves are neat grams; the bottle and its history are grams of solution. */
function moveBottleSql(moves: Movement[], sign: 1 | -1, meta?: MoveMeta, when: SQL = sql`true`): SQL<MovedRow> {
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
               WHERE ${when}
                 FOR UPDATE OF o) AS b
       WHERE i.id = b.id
      RETURNING i.id, i.ingredient_id, i.percent, i.stock_g, i.stock_g - b.stock_g AS moved
    ), logged AS (
      INSERT INTO ${stockTransactions} (id, ingredient_id, dilution, type, delta_g, balance_after_g, ref_type, ref_id, note, created_at)
      SELECT gen_random_uuid()::text, ingredient_id, percent, ${meta?.type ?? (sign === -1 ? "batch_draw" : "reversal")}::text, moved, stock_g,
             ${meta?.refType ?? "batch"}::text, ${meta?.refId ?? null}::text, ${meta?.note ?? null}::text, clock_timestamp()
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

/**
 * The statements that move stock, bottles first. They do nothing until sent:
 * put them in one `db.batch` with the write they belong to, so both happen or neither.
 */
export function stockMoves(moves: Movement[], sign: 1 | -1, meta?: MoveMeta, when?: SQL) {
  const neat = moves.filter((m) => !m.dilution);
  const diluted = moves.filter((m) => m.dilution);
  return [
    ...(diluted.length ? [moveBottleSql(diluted, sign, meta, when)] : []),
    ...(neat.length ? [moveStockSql(neat, sign, meta, when)] : []),
  ].map((statement) => getDb().execute(statement));
}

/**
 * The statements that take a batch's materials from stock and keep on the batch
 * what each really gave, for the same `db.batch` that writes the batch before them.
 */
export function batchDraw(batchId: string, deductions: Movement[], note: string) {
  if (deductions.length === 0) return [];
  const planned = [...deductions.filter((m) => !m.dilution), ...deductions.filter((m) => m.dilution)];
  // Read back from the history this same transaction wrote (xmin), not that of an earlier draw for the batch.
  const keepTaken = getDb().execute(sql`
    UPDATE ${batches} AS b
       SET deductions = (
         SELECT jsonb_agg(p || jsonb_build_object('takenG', COALESCE(
                  (SELECT COALESCE(abs(t.delta_g) * t.dilution / 100, abs(t.delta_g))
                     FROM ${stockTransactions} AS t
                    WHERE t.ref_id = b.id AND t.type = 'batch_draw' AND t.xmin = pg_current_xact_id()::xid
                      AND t.ingredient_id = p->>'ingredientId'
                      AND t.dilution IS NOT DISTINCT FROM round(NULLIF((p->>'dilution')::numeric, 0), 2)::double precision), 0)))
           FROM jsonb_array_elements(${JSON.stringify(planned)}::jsonb) AS p)
     WHERE b.id = ${batchId}
  `);
  return [...stockMoves(deductions, -1, { type: "batch_draw", refType: "batch", refId: batchId, note }), keepTaken];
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
