import type { DeletedBottles } from "@/db/schema";
import { grams } from "./format";
import { visibleOils } from "./inspiredOils";
import { allows, mayName, type Permissions } from "./permissions";

/**
 * Deleting on the bench hides a record; it does not erase it. This turns the
 * kinds of deleted record into one list for the Deleted items page.
 *
 * `kind` is spelled the way the restore action takes it, so a row can be
 * handed straight back.
 */
export type DeletedKind = "ingredients" | "formulas" | "accords" | "inspiredOils" | "batches" | "bottlings";

export interface DeletedRow {
  kind: DeletedKind;
  id: string;
  name: string;
  /** "Material", "Formula", … for the reader. */
  label: string;
  /** Enough to tell this one from another with the same name. */
  detail: string;
  deletedAt: Date | null;
  /** What still needs a deleted material. While there is anything here it cannot be erased. */
  neededBy?: string[];
  /** Deleted formulas, accords and oils that would come back without this material. */
  missedBy?: string[];
}

type Refs = { id: string; name: string; deletedAt: Date | null; components: { refId: string }[] };
type Drawn = { code: string; deductions: { ingredientId: string }[]; deleted?: boolean };

export interface MaterialUses {
  formulas: Refs[];
  accords: Refs[];
  oils: { id: string; name: string; internalName: string | null; date: Date; deletedAt: Date | null; additives: { ingredientId: string }[] }[];
  /** Batches and bottling runs: undoing one returns its materials to the shelf, so it needs them to exist. */
  made: Drawn[];
}

/** The same uses, with "a formula" in place of a name this person may not know. */
export function hideNames({ formulas, accords, oils, made }: MaterialUses, p: Permissions): MaterialUses {
  const call = <T extends { name: string }>(rows: T[], known: boolean, name: string) => (known ? rows : rows.map((r) => ({ ...r, name })));
  return {
    formulas: call(formulas, mayName(p, "formulas"), "a formula"),
    accords: call(accords, mayName(p, "accords"), "an accord"),
    oils: call(visibleOils(oils, p), mayName(p, "oils"), "an inspired oil"),
    // Batches and bottling runs come in one list, so a code is given only to who may open both.
    made: allows(p, "production", "view") && allows(p, "oils", "view") ? made : made.map((m) => ({ ...m, code: "" })),
  };
}

/** Where each material is used, split by whether erasing it would break something or only something already deleted. */
export function materialUse({ formulas, accords, oils, made }: MaterialUses): Map<string, { neededBy: Set<string>; missedBy: Set<string> }> {
  const use = new Map<string, { neededBy: Set<string>; missedBy: Set<string> }>();
  const note = (id: string, needed: boolean, name: string) => {
    if (!use.has(id)) use.set(id, { neededBy: new Set(), missedBy: new Set() });
    use.get(id)![needed ? "neededBy" : "missedBy"].add(name);
  };
  // A deleted accord still counts while something live is built on it.
  const recipes = [...formulas, ...accords];
  const needed = new Set(recipes.filter((r) => !r.deletedAt).map((r) => r.id));
  for (let before = -1; before !== needed.size; ) {
    before = needed.size;
    for (const r of recipes) if (needed.has(r.id)) for (const c of r.components) if (accords.some((a) => a.id === c.refId)) needed.add(c.refId);
  }
  for (const r of recipes) for (const c of r.components) note(c.refId, needed.has(r.id), r.name);
  for (const o of oils) for (const a of o.additives) note(a.ingredientId, !o.deletedAt, o.name);
  for (const m of made) for (const d of m.deductions) note(d.ingredientId, !m.deleted, m.code ? `batch ${m.code}` : "a batch");
  return use;
}

export const KIND_LABEL: Record<DeletedKind, string> = {
  ingredients: "Material",
  formulas: "Formula",
  accords: "Accord",
  inspiredOils: "Inspired oil",
  batches: "Bottles, Production",
  bottlings: "Bottles, inspired oil",
};

/** Deleted batches and bottling runs, called by their perfume as this person may know it. */
export function bottleRows(deleted: DeletedBottles[], { formulas, oils }: { formulas: { id: string; name: string }[]; oils: { id: string; name: string }[] }) {
  return deleted.map(({ id, kind, record, deletedAt }) => {
    const r = record as { formula_id?: string; inspired_oil_id?: string; made?: { name?: string } | null; code: string; units: number; volume_ml: number };
    const name = kind === "batch" ? (formulas.find((f) => f.id === r.formula_id)?.name ?? r.made?.name ?? "Deleted formula") : (oils.find((o) => o.id === r.inspired_oil_id)?.name ?? "Inspired oil");
    return { id, kind: kind === "batch" ? ("batches" as const) : ("bottlings" as const), name, deletedAt, detail: `${r.code}, ${r.units} × ${Number(r.volume_ml.toFixed(2))} ml` };
  });
}

const lines = (n: number) => `${n} ${n === 1 ? "line" : "lines"}`;

export function toDeletedRows(input: {
  materials: { id: string; name: string; deletedAt: Date | null; owned: boolean; stockG: number }[];
  formulas: { id: string; name: string; deletedAt: Date | null; version: number; components: unknown[] }[];
  accords: { id: string; name: string; deletedAt: Date | null; components: unknown[] }[];
  inspiredOils: { id: string; name: string; deletedAt: Date | null; supplier: string | null }[];
  bottles?: ReturnType<typeof bottleRows>;
}, use: ReturnType<typeof materialUse> = new Map()): DeletedRow[] {
  const row = (kind: DeletedKind, r: { id: string; name: string; deletedAt: Date | null }, detail: string): DeletedRow => ({
    kind,
    id: r.id,
    name: r.name,
    label: KIND_LABEL[kind],
    detail,
    deletedAt: r.deletedAt,
  });

  return [
    ...input.materials.map((m) => ({
      ...row("ingredients", m, m.owned ? `Owned, ${grams(m.stockG)} in stock` : "Wishlist"),
      neededBy: [...(use.get(m.id)?.neededBy ?? [])],
      missedBy: [...(use.get(m.id)?.missedBy ?? [])],
    })),
    ...input.formulas.map((f) => row("formulas", f, `v${f.version}, ${lines(f.components.length)}`)),
    ...input.accords.map((a) => row("accords", a, lines(a.components.length))),
    ...input.inspiredOils.map((o) => row("inspiredOils", o, o.supplier ?? "")),
    ...(input.bottles ?? []).map((b) => row(b.kind, b, b.detail)),
  ].sort((a, b) => (b.deletedAt?.getTime() ?? 0) - (a.deletedAt?.getTime() ?? 0));
}

/** The selection after a click on one row. With Shift it adds every row from the last one clicked; otherwise it turns that row on or off. */
export function clickRow(keys: string[], picked: ReadonlySet<string>, key: string, last: string | null, shift: boolean): Set<string> {
  const next = new Set(picked);
  const from = shift && last ? keys.indexOf(last) : -1;
  const to = keys.indexOf(key);
  if (from >= 0 && to >= 0) for (const k of keys.slice(Math.min(from, to), Math.max(from, to) + 1)) next.add(k);
  else if (!next.delete(key)) next.add(key);
  return next;
}
