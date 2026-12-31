import { sql } from "drizzle-orm";
import { getDb } from "@/db";
import { batches, deletedBottles, inspiredOilRuns, settings } from "@/db/schema";
import { batchCode, codeFormat, freeCode, type CodeKind } from "./batchCode";

/**
 * The code a batch or a bottling of that date gets when none was typed.
 * ponytail: two saved in the same moment can get the same code; it is only a label and can be edited.
 */
export async function nextBatchCode(kind: CodeKind, date: string): Promise<string> {
  const db = getDb();
  const [saved] = await db.select({ format: kind === "oil" ? settings.oilCode : settings.productionCode }).from(settings).limit(1);
  const code = batchCode(codeFormat(kind, saved?.format), date);
  const start = code.split("#")[0];
  const taken = await Promise.all([
    db.select({ code: batches.code }).from(batches).where(sql`starts_with(${batches.code}, ${start})`),
    db.select({ code: inspiredOilRuns.code }).from(inspiredOilRuns).where(sql`starts_with(${inspiredOilRuns.code}, ${start})`),
    // A deleted one can be restored, so its code stays its own.
    db.select({ code: sql<string>`${deletedBottles.record}->>'code'` }).from(deletedBottles).where(sql`starts_with(${deletedBottles.record}->>'code', ${start})`),
  ]);
  return freeCode(code, taken.flat().map((r) => r.code));
}
