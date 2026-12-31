import { eq, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { deletedBottles, type DeletedBottles } from "@/db/schema";
import { lotTable, must } from "./bottleGuards";
import type { LotKind } from "./bottleLots";

/*
 * Deleted batches and bottling runs. The whole row moves to a table of its own,
 * so nothing that counts bottles or stock has to know about deleted ones. Kept
 * free of framework imports, because bottling runs use it too.
 */

export const NOT_DELETED = "These bottles are no longer in Deleted items.";

/** Keeps the row as it is now. Sent before the statement that deletes it. */
export const keepDeleted = (kind: LotKind, id: string) =>
  getDb().execute(sql`
    INSERT INTO ${deletedBottles} (id, kind, record)
    SELECT r.id, ${kind}, to_jsonb(r) FROM ${lotTable(kind)} AS r WHERE r.id = ${id}
    ON CONFLICT (id) DO UPDATE SET kind = excluded.kind, record = excluded.record, deleted_at = now()
  `);

export const readDeleted = async (kind: LotKind, id: string): Promise<DeletedBottles | null> => {
  const [row] = await getDb().select().from(deletedBottles).where(eq(deletedBottles.id, id));
  return row?.kind === kind ? row : null;
};

export const forgetDeleted = (id: string) => getDb().delete(deletedBottles).where(eq(deletedBottles.id, id));

/** Puts the row back as it was, once: a second restore waits for the first, then finds nothing. */
export const putBack = ({ id, kind, record }: DeletedBottles) =>
  [
    getDb().select({ id: deletedBottles.id }).from(deletedBottles).where(eq(deletedBottles.id, id)).for("update"),
    must(sql`EXISTS (SELECT 1 FROM ${deletedBottles} AS d WHERE d.id = ${id} AND d.record = ${JSON.stringify(record)}::jsonb)`),
    getDb().execute(sql`
      INSERT INTO ${lotTable(kind)}
      SELECT (jsonb_populate_record(NULL::${lotTable(kind)}, d.record)).* FROM ${deletedBottles} AS d WHERE d.id = ${id}
    `),
    forgetDeleted(id),
  ] as const;
