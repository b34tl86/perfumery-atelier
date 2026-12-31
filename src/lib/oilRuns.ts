import { eq, sql } from "drizzle-orm";
import type { BatchItem } from "drizzle-orm/batch";
import { getDb, uid } from "@/db";
import { ingredients, inspiredOilRuns, inspiredOils, stockTransactions, type InspiredOilRun } from "@/db/schema";
import { bottlesMoved, failedCheck, LOT_IN_USE, lotHolds, lotTooSmall, lotUnused, must } from "./bottleGuards";
import { keepDeleted, NOT_DELETED, putBack, readDeleted } from "./deletedBottles";
import { canBottle, computeOilBottlingDraw, oilRunProblem, oilSizesProblem, type BottleSize, type OilAdditive } from "./inspiredOilStock";
import { nextBatchCode } from "./nextBatchCode";
import { moveStockSql, type Movement } from "./stock";

/**
 * Bottling runs in the database, kept free of framework imports so they can be
 * exercised directly. The server actions check the session and call these.
 */

export type OilRunInput = {
  inspiredOilId: string;
  /** The bottles of one production: each size is its own run, all under one code. */
  sizes: BottleSize[];
  concentratePercent: number;
  additives: OilAdditive[];
  date?: string;
  code?: string;
  skipStock?: boolean;
  includeAlcohol?: boolean;
};

type Refused = { ok: false; error: string };
const refuse = (error: string): Refused => ({ ok: false, error });

const liveOil = async (id: string) => {
  const [oil] = await getDb().select().from(inspiredOils).where(eq(inspiredOils.id, id));
  return oil && !oil.deletedAt ? oil : null;
};

/** Takes a run's oil from stock, and keeps on the run what the oil really gave. */
const takeOilSql = (runId: string, oilId: string, ml: number) =>
  // Used never passes what was bought, and never drops when the bought amount was edited below it.
  getDb().execute<{ taken: number }>(sql`
    WITH oil AS (
      UPDATE ${inspiredOils} AS o
         SET used_quantity = GREATEST(o.used_quantity, LEAST(o.quantity, o.used_quantity + ${ml}::double precision)),
             updated_at = now()
        FROM (SELECT id, used_quantity FROM ${inspiredOils} WHERE id = ${oilId} FOR UPDATE) AS prev
       WHERE o.id = prev.id
      RETURNING o.used_quantity - prev.used_quantity AS taken
    )
    UPDATE ${inspiredOilRuns} AS r SET taken_oil_ml = oil.taken FROM oil WHERE r.id = ${runId} RETURNING oil.taken
  `);

/** Takes a run's additives and alcohol from stock, and keeps on the run what each really gave. */
const takeMaterialsSql = (runId: string, movements: Movement[], note: string) =>
  [
    getDb().execute<{ id: string; stock_g: number; moved: number }>(
      moveStockSql(movements, -1, { type: "bottling_draw", refType: "oil_run", refId: runId, note }),
    ),
    // Read back from the history this same transaction wrote (xmin), not that of an earlier draw for the run.
    getDb().execute(sql`
      UPDATE ${inspiredOilRuns} AS r
         SET deductions = (
           SELECT jsonb_agg(p || jsonb_build_object('takenG', COALESCE(
                    (SELECT -t.delta_g FROM ${stockTransactions} AS t
                      WHERE t.ref_id = r.id AND t.type = 'bottling_draw' AND t.xmin = pg_current_xact_id()::xid
                        AND t.ingredient_id = p->>'ingredientId'), 0)))
             FROM jsonb_array_elements(${JSON.stringify(movements)}::jsonb) AS p)
       WHERE r.id = ${runId}
    `),
  ] as const;

const lockRun = (id: string) => getDb().select({ id: inspiredOilRuns.id }).from(inspiredOilRuns).where(eq(inspiredOilRuns.id, id)).for("update");

/** The run is still as it was read, or what it gives back would not be what it took. */
const asRead = (run: InspiredOilRun) =>
  must(sql`EXISTS (SELECT 1 FROM ${inspiredOilRuns} AS v WHERE v.id = ${run.id} AND v.units = ${run.units} AND v.volume_ml = ${run.volumeMl} AND v.taken_oil_ml = ${run.takenOilMl} AND v.deductions = ${JSON.stringify(run.deductions)}::jsonb)`);
const CHANGED = "This run was changed a moment ago. Reload and try again.";
const readRun = async (id: string) => (await getDb().select().from(inspiredOilRuns).where(eq(inspiredOilRuns.id, id)))[0] as InspiredOilRun | undefined;

/** Gives back the oil and the materials a run really took, as long as the run is still there. */
const returnTaken = (run: InspiredOilRun, note: string) => {
  const stillThere = sql`EXISTS (SELECT 1 FROM ${inspiredOilRuns} AS r WHERE r.id = ${run.id})`;
  return [
    getDb().execute(sql`
      UPDATE ${inspiredOils}
         SET used_quantity = GREATEST(0, used_quantity - ${run.takenOilMl}::double precision), updated_at = now()
       WHERE id = ${run.inspiredOilId} AND ${stillThere}
    `),
    ...(run.deductions.length ? [getDb().execute(moveStockSql(run.deductions, 1, { type: "reversal", refType: "oil_run", refId: run.id, note }, stillThere))] : []),
  ];
};

/**
 * Records a production, one run for each bottle size, and takes its oil,
 * additives and alcohol from stock. It all goes as one transaction: if the
 * connection drops, either every run is there with what it took, or nothing
 * happened.
 */
export async function recordOilRun(
  input: OilRunInput,
): Promise<{ ok: true; ids: string[]; code: string; takenOilMl: number } | Refused> {
  const problem = oilSizesProblem(input);
  if (problem) return refuse(problem);
  const oil = await liveOil(input.inspiredOilId);
  if (!oil) return refuse("Inspired oil not found.");
  if (!canBottle(oil)) return refuse("A batch's bottles are recorded in Production.");

  const db = getDb();
  const materials = await db.select().from(ingredients);
  const date = input.date?.trim() || new Date().toISOString().slice(0, 10);
  const code = input.code?.trim().slice(0, 60) || (await nextBatchCode("oil", date));
  const runs = input.sizes.map(({ units, volumeMl }) => ({ id: uid(), units, volumeMl, draw: computeOilBottlingDraw({ ...input, units, volumeMl, oil, ingredients: materials }) }));

  const insertRuns = db.insert(inspiredOilRuns).values(
    runs.map(({ id, units, volumeMl, draw }) => ({
      id,
      inspiredOilId: oil.id,
      code,
      date,
      units,
      volumeMl,
      concentratePercent: input.concentratePercent,
      oilUsedMl: draw.oilUsedMl,
      alcoholUsedMl: draw.alcoholUsedMl,
      takenOilMl: 0,
      deductions: [],
    })),
  );
  const ids = runs.map((r) => r.id);
  if (input.skipStock) {
    await insertRuns;
    return { ok: true, ids, code, takenOilMl: 0 };
  }

  const takeOil = runs.map((r) => takeOilSql(r.id, oil.id, r.draw.oilUsedMl));
  const takeMaterials = runs.flatMap(({ id, units, volumeMl, draw }): BatchItem<"pg">[] =>
    draw.movements.length ? [...takeMaterialsSql(id, draw.movements, `Bottling ${units} × ${volumeMl} ml of ${oil.name} (${code})`)] : [],
  );
  const [, ...done] = await db.batch([insertRuns, ...takeOil, ...takeMaterials]);
  const taken = done.slice(0, runs.length) as Awaited<(typeof takeOil)[number]>[];
  return { ok: true, ids, code, takenOilMl: taken.reduce((sum, r) => sum + Number(r.rows[0]?.taken ?? 0), 0) };
}

/**
 * Undoes a run: gives back what it really took, as one transaction. It locks
 * the run first and every step needs the run to be there still, so a second
 * undo finds nothing to return, and one that fails can be tried again. The
 * run goes to Deleted items.
 */
export async function undoOilRun(runId: string): Promise<{ ok: true } | Refused> {
  const db = getDb();
  const gone = "This run was already undone.";
  const run = await readRun(runId);
  if (!run) return refuse(gone);

  try {
    const done = await db.batch([
      lockRun(run.id),
      asRead(run),
      ...returnTaken(run, `Reversal on undone bottling run ${run.code}`),
      // Last, so that it sees a bottle that left the run a moment ago.
      lotUnused("oil_run", run.id),
      keepDeleted("oil_run", run.id),
      db.delete(inspiredOilRuns).where(eq(inspiredOilRuns.id, run.id)).returning({ id: inspiredOilRuns.id }),
    ]);
    const removed = done[done.length - 1] as { id: string }[];
    return removed.length ? { ok: true } : refuse(gone);
  } catch (err) {
    if (!failedCheck(err)) throw err;
    if (await bottlesMoved("oil_run", run.id)) return refuse(LOT_IN_USE);
    return refuse((await readRun(run.id)) ? CHANGED : gone);
  }
}

/** Puts a deleted run back and takes its oil and materials from stock again, as one transaction. */
export async function restoreOilRun(runId: string): Promise<{ ok: true } | Refused> {
  const kept = await readDeleted("oil_run", runId);
  if (!kept) return refuse(NOT_DELETED);
  const run = kept.record as { code: string; inspired_oil_id: string; oil_used_ml: number; taken_oil_ml: number; deductions: Movement[] };
  // Recorded without touching stock, a run has nothing to take.
  const moves = run.taken_oil_ml > 0 || run.deductions.length > 0;
  try {
    await getDb().batch([
      ...putBack(kept),
      ...(moves ? [takeOilSql(runId, run.inspired_oil_id, run.oil_used_ml)] : []),
      ...(run.deductions.length ? takeMaterialsSql(runId, run.deductions, `Restored bottling run ${run.code}`) : []),
    ]);
    return { ok: true };
  } catch (err) {
    if (failedCheck(err)) return refuse(NOT_DELETED);
    throw err;
  }
}

export type OilRunEdit = { code: string; date: string; units: number; volumeMl: number };

/**
 * Corrects a recorded run. Another number or size of bottles makes what it
 * used larger or smaller: it gives back what it took and takes the new amount,
 * as one transaction. The strength and the additives stay as they were bottled.
 */
export async function editOilRun(runId: string, input: OilRunEdit): Promise<{ ok: true } | Refused> {
  const { units, volumeMl } = input;
  const code = input.code.trim().slice(0, 60);
  if (!code) return refuse("Enter a code.");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.date) || Number.isNaN(Date.parse(input.date))) return refuse("Enter a date.");
  const db = getDb();
  const run = await readRun(runId);
  if (!run) return refuse("This run no longer exists.");
  const problem = oilRunProblem({ units, volumeMl, concentratePercent: run.concentratePercent, additives: [] });
  if (problem) return refuse(problem);

  const ratio = (units * volumeMl) / (run.units * run.volumeMl);
  const oilUsedMl = run.oilUsedMl * ratio;
  const deductions = run.deductions.map(({ ingredientId, grams, cost }) => ({ ingredientId, grams: grams * ratio, ...(cost === undefined ? {} : { cost: cost * ratio }) }));
  // Recorded without touching stock, a run has nothing to correct there.
  const moves = ratio !== 1 && (run.takenOilMl > 0 || run.deductions.length > 0);
  try {
    await db.batch([
      lockRun(run.id),
      asRead(run),
      ...(moves ? returnTaken(run, `Reversal for corrected bottling run ${run.code}`) : []),
      db.update(inspiredOilRuns).set({ code, date: input.date, units, volumeMl, oilUsedMl, alcoholUsedMl: run.alcoholUsedMl * ratio }).where(eq(inspiredOilRuns.id, run.id)),
      lotHolds("oil_run", run.id),
      ...(moves ? [takeOilSql(run.id, run.inspiredOilId, oilUsedMl)] : []),
      ...(moves && deductions.length ? takeMaterialsSql(run.id, deductions, `Bottling ${units} × ${volumeMl} ml (${code})`) : []),
    ]);
    return { ok: true };
  } catch (err) {
    if (!failedCheck(err)) throw err;
    const moved = await bottlesMoved("oil_run", run.id);
    return refuse(units < moved ? lotTooSmall(moved) : CHANGED);
  }
}

/** Sets what is left of an oil, for one in use before runs were recorded. The bought amount, and so its cost, stays. */
export async function setOilLeft(oilId: string, leftMl: number): Promise<{ ok: true } | Refused> {
  const oil = await liveOil(oilId);
  if (!oil) return refuse("Inspired oil not found.");
  if (!(leftMl >= 0 && leftMl <= oil.quantity)) return refuse(`Enter an amount from 0 to ${oil.quantity} ml.`);
  await getDb()
    .update(inspiredOils)
    .set({ usedQuantity: sql`${inspiredOils.quantity} - ${leftMl}::double precision`, updatedAt: new Date() })
    .where(eq(inspiredOils.id, oilId));
  return { ok: true };
}
