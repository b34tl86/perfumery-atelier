"use server";

import { eq, inArray } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { getDb } from "@/db";
import { accords, ingredients, settings } from "@/db/schema";
import { requireAccess } from "@/lib/auth";
import { cleanName, familyOf, idIn, keptAfter, LIST_KEYS, listRows, nameOf, nameProblem, parseLists, showName, type ListKey, type ListRow, type Lists } from "@/lib/materialLists";
import { readSpec, writeTags } from "@/lib/materialSpec";

export interface ListResult {
  ok: boolean;
  message: string;
}

const refuse = (message: string): ListResult => ({ ok: false, message });

async function read(key: ListKey) {
  const db = getDb();
  const [saved, all, blends] = await Promise.all([
    db.select({ lists: settings.materialLists }).from(settings).where(eq(settings.id, "settings")),
    db
      .select({ id: ingredients.id, maker: ingredients.maker, origin: ingredients.origin, type: ingredients.type, family: ingredients.family, tags: ingredients.tags, deletedAt: ingredients.deletedAt })
      .from(ingredients),
    db.select({ family: accords.family, deletedAt: accords.deletedAt }).from(accords),
  ]);
  const kept = parseLists(saved[0]?.lists);
  const rows = listRows(key, all.filter((m) => !m.deletedAt), blends.filter((a) => !a.deletedAt), kept);
  return { all, kept, rows };
}

const saving = (lists: Lists) => {
  const materialLists = JSON.stringify(lists);
  return getDb().insert(settings).values({ id: "settings", materialLists }).onConflictDoUpdate({ target: settings.id, set: { materialLists } });
};

/** Runs one change to a list. A failure is told in words, and the list is read again by every page. */
async function run(key: ListKey, work: (list: Awaited<ReturnType<typeof read>>) => Promise<ListResult>): Promise<ListResult> {
  if (!LIST_KEYS.includes(key)) return refuse("That list does not exist.");
  try {
    const result = await work(await read(key));
    if (result.ok) revalidatePath("/", "layout");
    return result;
  } catch (err) {
    console.error("Material lists failed:", err);
    return refuse("The list could not be saved. Try again.");
  }
}

/** Adds a typed name. A sub-family needs the family it belongs to. */
export async function addListName(key: ListKey, typed: string, family = ""): Promise<ListResult> {
  await requireAccess("settings", "edit");
  return run(key, async ({ kept, rows }) => {
    const name = cleanName(key, String(typed));
    const id = key === "sub" ? `${cleanName("family", String(family))}|${name}` : name;
    if (key === "sub" && !familyOf(id)) return refuse("Choose the odour family it belongs to.");
    const problem = nameProblem(key, id, rows);
    if (problem) return refuse(problem);
    await saving({ ...kept, [key]: [...kept[key], id] });
    return { ok: true, message: `${showName(key, id)} added.` };
  });
}

/** Keeps names that came in with materials, so they are no longer marked as new. */
export async function keepListNames(key: ListKey, ids: string[]): Promise<ListResult> {
  await requireAccess("settings", "edit");
  return run(key, async ({ kept, rows }) => {
    const fresh = rows.filter((r) => r.isNew && ids.includes(r.id)).map((r) => r.id);
    await saving({ ...kept, [key]: [...kept[key], ...fresh] });
    return { ok: true, message: fresh.length === 1 ? `${showName(key, fresh[0])} kept.` : `${fresh.length} names kept.` };
  });
}

/** Renames a name, or merges it into another one in the list. Every material that uses it follows, deleted ones too, so restoring one does not bring the old name back. */
export async function changeListName(key: ListKey, from: string, typed: string, merge: boolean): Promise<ListResult> {
  await requireAccess("settings", "edit");
  return run(key, async ({ all, kept, rows }) => {
    const row = rows.find((r) => r.id === from);
    if (!row) return refuse("That name is no longer in the list.");
    if (row.builtIn) return refuse(`${showName(key, from)} is part of the app and cannot be changed.`);
    const others = rows.filter((r) => r.id !== from);
    const name = cleanName(key, String(typed));
    const to = merge ? String(typed) : key === "sub" ? `${familyOf(from)}|${name}` : name;
    if (merge) {
      if (!others.some((r) => r.id === to) || (key === "sub" && familyOf(to) !== familyOf(from))) return refuse("Choose a name from the list to merge into.");
    } else {
      const problem = nameProblem(key, to, others);
      if (problem) return refuse(problem.endsWith("already in the list.") ? `${problem} Use Merge instead.` : problem);
    }

    const db = getDb();
    const used = all.filter((m) => idIn(key, m) === from);
    const ids = used.map((m) => m.id);
    const value = nameOf(key, to);
    // All or nothing: a half-done rename would leave two spellings.
    await db.batch([
      saving(keptAfter(key, kept, from, to)),
      ...(key === "sub"
        ? used.map((m) => db.update(ingredients).set({ tags: writeTags(m.tags, { ...readSpec(m.tags), subFamily: value }) }).where(eq(ingredients.id, m.id)))
        : ids.length ? [db.update(ingredients).set({ [key]: value }).where(inArray(ingredients.id, ids))] : []),
      ...(key === "family" ? [db.update(accords).set({ family: value }).where(eq(accords.family, from))] : []),
    ]);
    const counts = [`${row.materials} ${row.materials === 1 ? "material" : "materials"}`, row.accords && `${row.accords} ${row.accords === 1 ? "accord" : "accords"}`].filter(Boolean).join(" and ");
    return { ok: true, message: `${showName(key, from)} is now ${showName(key, to)}. ${counts} updated.` };
  });
}

/** Takes a name nothing uses off the list. */
export async function removeListName(key: ListKey, id: string): Promise<ListResult> {
  await requireAccess("settings", "full");
  return run(key, async ({ kept, rows }) => {
    const row: ListRow | undefined = rows.find((r) => r.id === id);
    if (row?.builtIn) return refuse(`${showName(key, id)} is part of the app and cannot be removed.`);
    if (row && (row.materials || row.accords)) return refuse(`${showName(key, id)} is in use. Merge it into another name instead.`);
    await saving({ ...kept, [key]: kept[key].filter((n) => n !== id) });
    return { ok: true, message: `${showName(key, id)} removed.` };
  });
}
