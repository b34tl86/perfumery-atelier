import { sql } from "drizzle-orm";
import { accords, batches, formulas, ingredients } from "@/db/schema";

/*
 * What a page is given with a record and sends back with its save. The save is
 * an UPDATE that only finds the row while its version is still the same, so of
 * two people the second one is refused. It is worked out by the database, and
 * compared there as text: a JavaScript date would lose the microseconds.
 */

/** Every edit of a formula moves updated_at. Its picture can be large, so the row itself is not read. */
export const formulaVersion = sql<string>`concat_ws('/', extract(epoch from ${formulas.updatedAt}), extract(epoch from ${formulas.deletedAt}))`;

/** Renaming a family in Settings leaves updated_at alone, so an accord's version is made from its content. */
export const accordVersion = sql<string>`md5((to_jsonb(${accords}) - '{created_at,updated_at}'::text[])::text)`;

/**
 * A material's too: batches, deliveries and dilutions move its updated_at. What
 * they change is left out, and the editor sends those boxes only when they were touched.
 */
export const materialVersion = sql<string>`md5((to_jsonb(${ingredients}) - '{stock_g,owned,dilutions,last_used_at,created_at,updated_at,deleted_at}'::text[])::text)`;

/** A batch marked done meanwhile can still be corrected. */
export const batchVersion = sql<string>`md5((to_jsonb(${batches}) - '{done_on,created_at}'::text[])::text)`;
