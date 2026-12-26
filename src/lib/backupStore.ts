import "server-only";

import { and, asc, inArray, like, not, or } from "drizzle-orm";
import { getDb } from "@/db";
import { attachments } from "@/db/schema";
import { BACKUP_TABLES, PHOTO_PREFIX, restoreStatements, type Row } from "./backup";

const isPhoto = like(attachments.id, `${PHOTO_PREFIX}%`);

/** Every row of every backed-up table, as the database holds it now. Of the material photos, only those asked for. */
export async function readBenchTables(photoIds: string[] = []): Promise<Record<string, Row[]>> {
  const db = getDb();
  const entries = await Promise.all(
    BACKUP_TABLES.map(async ({ name, table }) => {
      const rows = db.select().from(table);
      return [name, (await (table === attachments ? rows.where(or(not(isPhoto), inArray(attachments.id, photoIds))) : rows)) as Row[]] as const;
    }),
  );
  return Object.fromEntries(entries);
}

/** The saved photos and their sizes, without their contents. */
export async function listPhotos(ids?: string[]): Promise<{ id: string; size: number }[]> {
  return getDb()
    .select({ id: attachments.id, size: attachments.fileSize })
    .from(attachments)
    .where(ids ? and(isPhoto, inArray(attachments.id, ids)) : isPhoto)
    .orderBy(asc(attachments.id));
}

export async function readPhotos(ids: string[]): Promise<Row[]> {
  return getDb().select().from(attachments).where(and(isPhoto, inArray(attachments.id, ids))).orderBy(asc(attachments.id));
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
