"use server";

import { revalidatePath } from "next/cache";
import { getDb } from "@/db";
import { settings } from "@/db/schema";
import { requireAccess } from "@/lib/auth";
import { parseLookup, type LookupSettings } from "@/lib/lookupSettings";

/** Saves which sources a lookup uses, and in what order. */
export async function saveLookupOrder(next: LookupSettings): Promise<{ ok: boolean; message: string }> {
  await requireAccess("settings", "edit");
  if (!Array.isArray(next?.order) || !next.order.some((s) => s?.on)) return { ok: false, message: "Keep at least one source on." };
  try {
    const lookupOrder = JSON.stringify(parseLookup(JSON.stringify(next)));
    await getDb().insert(settings).values({ id: "settings", lookupOrder }).onConflictDoUpdate({ target: settings.id, set: { lookupOrder } });
    revalidatePath("/", "layout");
    return { ok: true, message: "Saved. The next lookup uses this order." };
  } catch (err) {
    console.error("saveLookupOrder failed:", err);
    return { ok: false, message: "The order could not be saved. Try again." };
  }
}
