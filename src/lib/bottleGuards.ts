import { and, eq, sql, type SQL } from "drizzle-orm";
import { getDb } from "@/db";
import { batches, bottleMoves, inspiredOilRuns } from "@/db/schema";
import type { LotKind } from "./bottleLots";

/*
 * What keeps a batch from having fewer bottles than left it. Kept free of
 * framework imports, because bottling runs use it too.
 */

export const LOT_IN_USE = "Bottles from this batch are already recorded as used. Take those records back first.";
export const lotTooSmall = (moved: number) => `${moved} ${moved === 1 ? "bottle" : "bottles"} from this batch ${moved === 1 ? "is" : "are"} already recorded as used, so it cannot have fewer.`;

/** Undoes the whole request unless the condition holds. */
export const must = (condition: SQL) => getDb().execute(sql`SELECT 1 / (CASE WHEN ${condition} THEN 1 ELSE 0 END)`);
export const failedCheck = (err: unknown) => /division by zero/.test(`${err} ${(err as Error).cause ?? ""}`);

export const lotTable = (kind: LotKind) => (kind === "batch" ? batches : inspiredOilRuns);
const movedFrom = (kind: LotKind, id: string) => sql`(SELECT COALESCE(SUM(m.units), 0) FROM ${bottleMoves} AS m WHERE m.lot_kind = ${kind} AND m.lot_id = ${id})`;
/** The lot is there and made at least what left it. Sent after a write that locks the lot's row. */
export const lotHolds = (kind: LotKind, id: string) => must(sql`EXISTS (SELECT 1 FROM ${lotTable(kind)} AS l WHERE l.id = ${id} AND l.units >= ${movedFrom(kind, id)})`);
/** Nothing left the lot, so it can go. */
export const lotUnused = (kind: LotKind, id: string) => must(sql`${movedFrom(kind, id)} = 0`);
export async function bottlesMoved(kind: LotKind, id: string): Promise<number> {
  const rows = await getDb().select({ units: bottleMoves.units }).from(bottleMoves).where(and(eq(bottleMoves.lotKind, kind), eq(bottleMoves.lotId, id)));
  return rows.reduce((sum, r) => sum + r.units, 0);
}
