import "server-only";

import { getDb } from "@/db";
import { BACKUP_TABLES, restoreStatements, type Row } from "./backup";

/** Every row of every backed-up table, as the database holds it now. */
export async function readBenchTables(): Promise<Record<string, Row[]>> {
  const db = getDb();
  const entries = await Promise.all(
    BACKUP_TABLES.map(async ({ name, table }) => [name, (await db.select().from(table)) as Row[]] as const),
  );
  return Object.fromEntries(entries);
}

/**
 * Writes the rows a restore plan chose. Everything goes to the database as one
 * batch, which it applies as a single transaction: if any row is refused, none
 * of them is written.
 */
export async function writeRestore(writes: Record<string, Row[]>): Promise<number> {
  const db = getDb();
  const { statements, rows } = restoreStatements(db, writes);
  if (statements.length > 0) {
    await db.batch(statements as [(typeof statements)[number], ...(typeof statements)[number][]]);
  }
  return rows;
}
