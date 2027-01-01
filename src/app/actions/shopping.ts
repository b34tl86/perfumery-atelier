"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getDb } from "@/db";
import { shoppingLines } from "@/db/schema";
import { requireAny } from "@/lib/auth";
import type { ShoppingChanges } from "@/lib/shoppingList";

const amount = z.number().nonnegative().nullable();
const Changes = z.record(
  z.string().min(1).max(100),
  z.strictObject({
    planType: z.enum(["formula", "accord", "material"]).nullable(),
    planG: amount,
    ordered: z.boolean(),
    orderedOn: z.iso.date().nullable(),
    orderedG: amount,
    orderedFrom: z.string().max(200).nullable(),
    supplier: z.string().max(200).nullable(),
    skipped: z.boolean(),
    removed: z.boolean(),
    batch: z.string().trim().min(1).max(60).nullable(),
  }).partial(),
);

/** Saves what changed on the shopping list, all of it or none. Fields not sent keep what another device saved. */
export async function saveShoppingLines(changes: ShoppingChanges): Promise<{ ok: boolean }> {
  await requireAny(["materials", "edit"], ["shopping", "edit"]);
  const read = Changes.safeParse(changes);
  if (!read.success) return { ok: false };
  const db = getDb();
  const updatedAt = new Date();
  const [first, ...rest] = Object.entries(read.data).map(([id, line]) =>
    db.insert(shoppingLines).values({ id, ...line, updatedAt }).onConflictDoUpdate({ target: shoppingLines.id, set: { ...line, updatedAt } }),
  );
  if (!first) return { ok: true };
  try {
    await db.batch([first, ...rest]);
  } catch (err) {
    console.error("saveShoppingLines failed:", err);
    return { ok: false };
  }
  // Going back to Shopping must not show the list as it was before.
  revalidatePath("/shopping");
  return { ok: true };
}
