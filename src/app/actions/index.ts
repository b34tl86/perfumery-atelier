"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { getDb, uid } from "@/db";
import {
  accords,
  batches,
  evaluations,
  formulas,
  ingredients,
  settings,
  type Component,
} from "@/db/schema";

const num = (v: FormDataEntryValue | null, fallback = 0) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
};
const str = (v: FormDataEntryValue | null) => (v == null ? "" : String(v).trim());
const nullable = (v: FormDataEntryValue | null) => {
  const s = str(v);
  return s === "" ? null : s;
};

function revalidateAll() {
  for (const p of ["/", "/ingredients", "/accords", "/formulas", "/evaluations", "/production"]) {
    revalidatePath(p);
  }
}

/* ---------------------------------------------------------------- materials */

export async function saveIngredient(formData: FormData) {
  const id = str(formData.get("id")) || uid();
  const descriptors = str(formData.get("descriptors"))
    .split(",")
    .map((d) => d.trim())
    .filter(Boolean);
  const ifraRaw = str(formData.get("ifraLimit"));

  const row = {
    id,
    name: str(formData.get("name")),
    synonym: nullable(formData.get("synonym")),
    cas: nullable(formData.get("cas")),
    type: str(formData.get("type")) || "aroma-chemical",
    family: str(formData.get("family")) || "woody",
    note: str(formData.get("note")) || "heart",
    impact: num(formData.get("impact"), 5),
    tenacity: num(formData.get("tenacity"), 24),
    dilution: num(formData.get("dilution"), 10),
    solvent: nullable(formData.get("solvent")),
    ifraLimit: ifraRaw === "" ? null : num(formData.get("ifraLimit")),
    supplier: nullable(formData.get("supplier")),
    pricePerKg: num(formData.get("pricePerKg")),
    stockG: num(formData.get("stockG")),
    reorderG: num(formData.get("reorderG")),
    descriptors,
    notes: nullable(formData.get("notes")),
    updatedAt: new Date(),
  };

  await getDb()
    .insert(ingredients)
    .values(row)
    .onConflictDoUpdate({ target: ingredients.id, set: row });
  revalidateAll();
}

export async function deleteIngredient(formData: FormData) {
  await getDb().delete(ingredients).where(eq(ingredients.id, str(formData.get("id"))));
  revalidateAll();
}

/** Adjusts stock by a signed amount in grams — a delivery or a decant. */
export async function adjustStock(formData: FormData) {
  const id = str(formData.get("id"));
  const delta = num(formData.get("delta"));
  const db = getDb();
  const rows = await db.select().from(ingredients).where(eq(ingredients.id, id));
  if (!rows[0]) return;
  await db
    .update(ingredients)
    .set({ stockG: Math.max(0, rows[0].stockG + delta), updatedAt: new Date() })
    .where(eq(ingredients.id, id));
  revalidateAll();
}

/* ------------------------------------------------------------------ accords */

export async function saveAccord(formData: FormData) {
  const id = str(formData.get("id")) || uid();
  const row = {
    id,
    name: str(formData.get("name")),
    family: str(formData.get("family")) || "woody",
    components: JSON.parse(str(formData.get("components")) || "[]") as Component[],
    notes: nullable(formData.get("notes")),
    updatedAt: new Date(),
  };
  await getDb().insert(accords).values(row).onConflictDoUpdate({ target: accords.id, set: row });
  revalidateAll();
}

export async function deleteAccord(formData: FormData) {
  await getDb().delete(accords).where(eq(accords.id, str(formData.get("id"))));
  revalidateAll();
}

/* ----------------------------------------------------------------- formulas */

export async function saveFormula(formData: FormData) {
  const existingId = str(formData.get("id"));
  const id = existingId || uid();
  const row = {
    id,
    name: str(formData.get("name")),
    code: nullable(formData.get("code")),
    version: num(formData.get("version"), 1),
    parentId: nullable(formData.get("parentId")),
    status: str(formData.get("status")) || "concept",
    concentration: num(formData.get("concentration"), 20),
    components: JSON.parse(str(formData.get("components")) || "[]") as Component[],
    brief: nullable(formData.get("brief")),
    notes: nullable(formData.get("notes")),
    updatedAt: new Date(),
  };
  await getDb().insert(formulas).values(row).onConflictDoUpdate({ target: formulas.id, set: row });
  revalidateAll();
  revalidatePath(`/formulas/${id}`);
  // A brand new formula goes straight to its bench.
  if (!existingId) redirect(`/formulas/${id}`);
}

/** Branches a formula into the next version, preserving lineage. */
export async function branchFormula(formData: FormData) {
  const sourceId = str(formData.get("id"));
  const db = getDb();
  const rows = await db.select().from(formulas).where(eq(formulas.id, sourceId));
  const src = rows[0];
  if (!src) return;
  const id = uid();
  await db.insert(formulas).values({
    ...src,
    id,
    version: src.version + 1,
    parentId: src.id,
    status: "trial",
    createdAt: new Date(),
    updatedAt: new Date(),
  });
  revalidateAll();
  redirect(`/formulas/${id}`);
}

export async function deleteFormula(formData: FormData) {
  await getDb().delete(formulas).where(eq(formulas.id, str(formData.get("id"))));
  revalidateAll();
  redirect("/formulas");
}

/* -------------------------------------------------------------- evaluations */

export async function saveEvaluation(formData: FormData) {
  const id = str(formData.get("id")) || uid();
  const row = {
    id,
    formulaId: str(formData.get("formulaId")),
    date: str(formData.get("date")) || new Date().toISOString().slice(0, 10),
    timepoint: num(formData.get("timepoint")),
    substrate: str(formData.get("substrate")) || "blotter",
    rating: num(formData.get("rating"), 5),
    impression: str(formData.get("impression")),
    action: nullable(formData.get("action")),
  };
  await getDb()
    .insert(evaluations)
    .values(row)
    .onConflictDoUpdate({ target: evaluations.id, set: row });
  revalidateAll();
  revalidatePath(`/formulas/${row.formulaId}`);
}

export async function deleteEvaluation(formData: FormData) {
  await getDb().delete(evaluations).where(eq(evaluations.id, str(formData.get("id"))));
  revalidateAll();
}

/* ------------------------------------------------------------------ batches */

export async function saveBatch(formData: FormData) {
  const id = str(formData.get("id")) || uid();
  const row = {
    id,
    formulaId: str(formData.get("formulaId")),
    code: str(formData.get("code")),
    date: str(formData.get("date")) || new Date().toISOString().slice(0, 10),
    volumeMl: num(formData.get("volumeMl"), 50),
    concentration: num(formData.get("concentration"), 20),
    density: num(formData.get("density"), 0.87),
    packagingCost: num(formData.get("packagingCost")),
    units: num(formData.get("units"), 1),
    notes: nullable(formData.get("notes")),
  };
  await getDb().insert(batches).values(row).onConflictDoUpdate({ target: batches.id, set: row });
  revalidateAll();
}

export async function deleteBatch(formData: FormData) {
  await getDb().delete(batches).where(eq(batches.id, str(formData.get("id"))));
  revalidateAll();
}

/* ----------------------------------------------------------------- settings */

export async function saveSettings(formData: FormData) {
  const row = {
    id: "settings",
    currency: str(formData.get("currency")) || "£",
    alcoholPricePerKg: num(formData.get("alcoholPricePerKg"), 12),
    macerationDays: num(formData.get("macerationDays"), 28),
  };
  await getDb().insert(settings).values(row).onConflictDoUpdate({ target: settings.id, set: row });
  revalidateAll();
  revalidatePath("/settings");
}
