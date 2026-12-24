import { eq, sql } from "drizzle-orm";
import { getDb, uid } from "@/db";
import { ingredients, inspiredOilRuns, inspiredOils } from "@/db/schema";
import { canBottle, computeOilBottlingDraw, oilRunProblem, type OilAdditive } from "./inspiredOilStock";
import { applyStockMovements, type Movement } from "./stock";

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
 * The run is written before anything moves, so stock never leaves without a
 * run to undo it, and then keeps what each really gave.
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
  await db.insert(inspiredOilRuns).values({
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
  if (input.skipStock) return { ok: true, id, code, takenOilMl: 0, deductions: [] };

  // Used never passes what was bought, and never drops when the bought amount was edited below it.
  const res = await db.execute<{ taken: number }>(sql`
    UPDATE ${inspiredOils} AS o
       SET used_quantity = GREATEST(o.used_quantity, LEAST(o.quantity, o.used_quantity + ${draw.oilUsedMl}::double precision)),
           updated_at = now()
      FROM (SELECT id, used_quantity FROM ${inspiredOils} WHERE id = ${oil.id} FOR UPDATE) AS prev
     WHERE o.id = prev.id
    RETURNING o.used_quantity - prev.used_quantity AS taken
  `);
  const takenOilMl = Number(res.rows[0]?.taken ?? 0);
  // Kept at once: if the materials fail, undo still returns the oil.
  await db.update(inspiredOilRuns).set({ takenOilMl }).where(eq(inspiredOilRuns.id, id));

  const deductions = await applyStockMovements(draw.movements, -1, {
    type: "bottling_draw",
    refType: "oil_run",
    refId: id,
    note: `Bottling ${units} × ${volumeMl} ml of ${oil.name} (${code})`,
  });
  if (deductions.length) await db.update(inspiredOilRuns).set({ deductions }).where(eq(inspiredOilRuns.id, id));
  return { ok: true, id, code, takenOilMl, deductions };
}

/**
 * Undoes a run: gives back what it really took. Deleting the run comes first
 * and only one caller can do it, so a second undo finds nothing to return.
 */
export async function undoOilRun(runId: string): Promise<{ ok: true } | Refused> {
  const db = getDb();
  const [run] = await db.delete(inspiredOilRuns).where(eq(inspiredOilRuns.id, runId)).returning();
  if (!run) return refuse("This run was already undone.");

  if (run.takenOilMl > 0) {
    await db.execute(sql`
      UPDATE ${inspiredOils}
         SET used_quantity = GREATEST(0, used_quantity - ${run.takenOilMl}::double precision), updated_at = now()
       WHERE id = ${run.inspiredOilId}
    `);
  }
  await applyStockMovements(run.deductions, 1, {
    type: "reversal",
    refType: "oil_run",
    refId: run.id,
    note: `Reversal on undone bottling run ${run.code}`,
  });
  return { ok: true };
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
