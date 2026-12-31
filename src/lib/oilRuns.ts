import { eq, sql } from "drizzle-orm";
import { getDb, uid } from "@/db";
import { ingredients, inspiredOilRuns, inspiredOils, stockTransactions } from "@/db/schema";
import { failedCheck, LOT_IN_USE, lotUnused } from "./bottleGuards";
import { canBottle, computeOilBottlingDraw, oilRunProblem, type OilAdditive } from "./inspiredOilStock";
import { moveStockSql, withTaken, type Movement } from "./stock";

/**
 * Bottling runs in the database, kept free of framework imports so they can be
 * exercised directly. The server actions check the session and call these.
 */

export type OilRunInput = {
  inspiredOilId: string;
  units: number;
  volumeMl: number;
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

/**
 * Records a bottling run and takes its oil, additives and alcohol from stock.
 * It all goes as one transaction: if the connection drops, either the run is
 * there with everything it took, or nothing happened.
 */
export async function recordOilRun(
  input: OilRunInput,
): Promise<{ ok: true; id: string; code: string; takenOilMl: number; deductions: Movement[] } | Refused> {
  const problem = oilRunProblem(input);
  if (problem) return refuse(problem);
  const oil = await liveOil(input.inspiredOilId);
  if (!oil) return refuse("Inspired oil not found.");
  if (!canBottle(oil)) return refuse("A batch's bottles are recorded in Production.");

  const db = getDb();
  const { units, volumeMl, concentratePercent } = input;
  const draw = computeOilBottlingDraw({ ...input, oil, ingredients: await db.select().from(ingredients) });

  const id = uid();
  const date = input.date?.trim() || new Date().toISOString().slice(0, 10);
  const code = input.code?.trim().slice(0, 60) || `OIL-${date.replace(/-/g, "")}-${Math.floor(100 + Math.random() * 900)}`;
  const insertRun = db.insert(inspiredOilRuns).values({
    id,
    inspiredOilId: oil.id,
    code,
    date,
    units,
    volumeMl,
    concentratePercent,
    oilUsedMl: draw.oilUsedMl,
    alcoholUsedMl: draw.alcoholUsedMl,
    takenOilMl: 0,
    deductions: [],
  });
  if (input.skipStock) {
    await insertRun;
    return { ok: true, id, code, takenOilMl: 0, deductions: [] };
  }

  // Used never passes what was bought, and never drops when the bought amount was edited below it.
  const takeOil = db.execute<{ taken: number }>(sql`
    WITH oil AS (
      UPDATE ${inspiredOils} AS o
         SET used_quantity = GREATEST(o.used_quantity, LEAST(o.quantity, o.used_quantity + ${draw.oilUsedMl}::double precision)),
             updated_at = now()
        FROM (SELECT id, used_quantity FROM ${inspiredOils} WHERE id = ${oil.id} FOR UPDATE) AS prev
       WHERE o.id = prev.id
      RETURNING o.used_quantity - prev.used_quantity AS taken
    )
    UPDATE ${inspiredOilRuns} AS r SET taken_oil_ml = oil.taken FROM oil WHERE r.id = ${id} RETURNING oil.taken
  `);
  if (draw.movements.length === 0) {
    const [, oilRes] = await db.batch([insertRun, takeOil]);
    return { ok: true, id, code, takenOilMl: Number(oilRes.rows[0]?.taken ?? 0), deductions: [] };
  }
  const takeMaterials = db.execute<{ id: string; stock_g: number; moved: number }>(
    moveStockSql(draw.movements, -1, {
      type: "bottling_draw",
      refType: "oil_run",
      refId: id,
      note: `Bottling ${units} × ${volumeMl} ml of ${oil.name} (${code})`,
    }),
  );
  // What each material really gave is read back from the history the step above wrote.
  const keepTaken = db.execute(sql`
    UPDATE ${inspiredOilRuns} AS r
       SET deductions = (
         SELECT jsonb_agg(p || jsonb_build_object('takenG', COALESCE(
                  (SELECT -t.delta_g FROM ${stockTransactions} AS t WHERE t.ref_id = r.id AND t.ingredient_id = p->>'ingredientId'), 0)))
           FROM jsonb_array_elements(${JSON.stringify(draw.movements)}::jsonb) AS p)
     WHERE r.id = ${id}
  `);
  const [, oilRes, moved] = await db.batch([insertRun, takeOil, takeMaterials, keepTaken]);
  return {
    ok: true,
    id,
    code,
    takenOilMl: Number(oilRes.rows[0]?.taken ?? 0),
    deductions: withTaken(draw.movements, moved.rows),
  };
}

/**
 * Undoes a run: gives back what it really took, as one transaction. It locks
 * the run first and every step needs the run to be there still, so a second
 * undo finds nothing to return, and one that fails can be tried again.
 */
export async function undoOilRun(runId: string): Promise<{ ok: true } | Refused> {
  const db = getDb();
  const gone = "This run was already undone.";
  const [run] = await db.select().from(inspiredOilRuns).where(eq(inspiredOilRuns.id, runId));
  if (!run) return refuse(gone);

  const stillThere = sql`EXISTS (SELECT 1 FROM ${inspiredOilRuns} AS r WHERE r.id = ${run.id})`;
  const lock = db.select({ id: inspiredOilRuns.id }).from(inspiredOilRuns).where(eq(inspiredOilRuns.id, run.id)).for("update");
  const returnOil = db.execute(sql`
    UPDATE ${inspiredOils}
       SET used_quantity = GREATEST(0, used_quantity - ${run.takenOilMl}::double precision), updated_at = now()
     WHERE id = ${run.inspiredOilId} AND ${stillThere}
  `);
  const remove = db.delete(inspiredOilRuns).where(eq(inspiredOilRuns.id, run.id)).returning({ id: inspiredOilRuns.id });
  // Last, so that it sees a bottle that left the run a moment ago.
  const unused = lotUnused("oil_run", run.id);
  const undo = async () => run.deductions.length
    ? (
        await db.batch([
          lock,
          returnOil,
          db.execute(
            moveStockSql(
              run.deductions,
              1,
              { type: "reversal", refType: "oil_run", refId: run.id, note: `Reversal on undone bottling run ${run.code}` },
              stillThere,
            ),
          ),
          remove,
          unused,
        ])
      )[3]
    : (await db.batch([lock, returnOil, remove, unused]))[2];
  try {
    return (await undo()).length ? { ok: true } : refuse(gone);
  } catch (err) {
    if (failedCheck(err)) return refuse(LOT_IN_USE);
    throw err;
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
