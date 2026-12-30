import { sql } from "drizzle-orm";
import { batches, inspiredOilRuns, stockTransactions } from "../db/schema";

/**
 * The last day a material was used, as YYYY-MM-DD or null: the latest batch or
 * bottling it went into, or diluted bottle it was made into. Read from those
 * records and never stored, so deleting, correcting or backdating one is always
 * right, and so are the ones recorded before this existed.
 */
export function lastUsedSql(ingredientId: string) {
  const uses = sql`jsonb_build_array(jsonb_build_object('ingredientId', ${ingredientId}::text))`;
  return sql<{ day: string | null }>`
    SELECT max(day) AS day FROM (
      SELECT ${batches.date} AS day FROM ${batches} WHERE ${batches.deductions} @> ${uses}
      UNION ALL
      SELECT ${inspiredOilRuns.date} FROM ${inspiredOilRuns} WHERE ${inspiredOilRuns.deductions} @> ${uses}
      UNION ALL
      SELECT to_char(${stockTransactions.createdAt} AT TIME ZONE 'UTC', 'YYYY-MM-DD') FROM ${stockTransactions}
       WHERE ${stockTransactions.ingredientId} = ${ingredientId} AND ${stockTransactions.refType} = 'dilution' AND ${stockTransactions.deltaG} < 0
    ) AS used
  `;
}
