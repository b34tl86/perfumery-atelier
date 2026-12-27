/**
 * Inspired oils: the search the list uses, and the record a production batch
 * leaves behind.
 */
import { labelValues, type FieldKey } from "./labelFields";
import { readyOn } from "./labels";
import { allows, type Permissions } from "./permissions";

/** Whether a production batch wrote this oil. Its stored name and description hold the formula's name and the batch code. */
export const isBatchOil = (id: string) => id.startsWith("batch-");

/**
 * Oils as this person may know them. Production shows formulas and batches; without it
 * an oil a batch made goes by its internal name, or "In-house oil", and has no description.
 * Oils left with one name are told apart by the day they were made.
 */
export function visibleOils<T extends { id: string; name: string; internalName: string | null; date: Date }>(oils: T[], p: Permissions): T[] {
  if (allows(p, "production", "view")) return oils;
  const day = (o: T) => o.date.toISOString().slice(0, 10);
  const called = oils.map((o) => (isBatchOil(o.id) ? o.internalName?.trim() || "In-house oil" : o.name));
  return oils.map((o, i) => {
    if (!isBatchOil(o.id)) return o;
    const alike = oils.filter((_, k) => called[k] === called[i]);
    const sameDay = alike.filter((x) => isBatchOil(x.id) && day(x) === day(o)).map((x) => x.id).sort();
    const name = called[i] + (alike.length > 1 ? `, made ${day(o)}` : "") + (sameDay.length > 1 ? ` (${sameDay.indexOf(o.id) + 1})` : "");
    return { ...o, name, ...("description" in o ? { description: null } : {}) };
  });
}

/** What an oil's label takes from the batch that made it. */
export type OilBatch = { code: string; made: string; ready: string };

/** Null for a bought oil. Without its batch the ready date is not known, so it stays blank. */
export function oilBatch(
  oil: { id: string; date: Date },
  batches: { id: string; code: string; date: string }[],
  days: { maturationDays: number; macerationDays: number },
  seesCode: boolean,
): OilBatch | null {
  if (!isBatchOil(oil.id)) return null;
  const b = batches.find((x) => `batch-${x.id}` === oil.id);
  if (!b) return { code: "", made: oil.date.toISOString().slice(0, 10), ready: "" };
  return { code: seesCode ? b.code : "", made: b.date, ready: readyOn(b.date, days.maturationDays, days.macerationDays) };
}

/** Name, supplier, or the internal name the owner gave it. */
export function oilMatchesSearch(
  oil: { name: string; supplier?: string | null; internalName?: string | null },
  search: string,
): boolean {
  const needle = search.trim().toLowerCase();
  if (!needle) return true;
  return [oil.name, oil.supplier, oil.internalName].some((v) => (v ?? "").toLowerCase().includes(needle));
}

/** The live formula that recreates this oil, or null when none is set, it is unknown, or it was deleted. */
export function recreationOf(
  oil: { formulaId: string | null },
  formulas: { id: string; name: string; deletedAt: Date | null }[],
): { id: string; name: string } | null {
  const f = oil.formulaId ? formulas.find((x) => x.id === oil.formulaId && !x.deletedAt) : undefined;
  return f ? { id: f.id, name: f.name } : null;
}

/**
 * What a batch writes into Inspired oils, so the oil it made can be costed and
 * sold like any other. `insert` is the first record; `update` is what a later
 * save of the same batch refreshes.
 *
 * The update leaves out everything typed on the oil itself — its internal
 * name, its additives, its margin — so re-saving a batch never undoes that.
 */
export function batchOilRecord(input: {
  batch: { id: string; code: string; date: string; volumeMl: number; concentration: number; units: number };
  formula: { name: string; version?: number | null };
  /** Grams of compound the batch used. */
  compoundG: number;
  /** What the materials drawn for it cost. */
  materialCost: number;
}) {
  const { batch, formula, compoundG, materialCost } = input;
  const made = new Date(`${batch.date}T00:00:00Z`);
  const units = `${batch.units} ${batch.units === 1 ? "unit" : "units"}`;
  const update = {
    name: `${formula.name} - Batch ${batch.code}`,
    description:
      `Formula ${formula.name}${formula.version != null ? ` v${formula.version}` : ""}, batch ${batch.code}, ` +
      `${units} of ${batch.volumeMl} ml at ${batch.concentration}%, made ${batch.date}`,
    quantity: compoundG,
    price: materialCost,
    targetVolume: batch.volumeMl,
    concentratePercent: batch.concentration,
    date: Number.isNaN(made.getTime()) ? new Date() : made,
  };
  return { insert: { id: `batch-${batch.id}`, supplier: "In-House", ...update }, update };
}

/** "Brand - Perfume" split into lowercase words, with emoji, accents, "(source)" and a trailing "type formula" dropped. */
function perfumeParts(name: string): { brand: string[]; perfume: string } {
  const words = (s: string) =>
    s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim().split(" ").filter(Boolean);
  const bare = name.replace(/\([^)]*\)/g, " ").replace(/\btype(\s+formula)?\s*$/i, " ");
  const [a, b] = bare.split(/\s+[-–—]\s+|\s*\|\s*/, 2);
  return b === undefined ? { brand: [], perfume: words(a).join(" ") } : { brand: words(a), perfume: words(b).join(" ") };
}

/**
 * For an oil with no recreation set, the live formula named after the same
 * perfume: same perfume name and, when both name a brand, at least one brand
 * word in common ("Hugo Boss" / "Boss"). An exact name wins, then the shorter.
 */
export function suggestRecreation(
  oil: { name: string; formulaId: string | null },
  formulas: { id: string; name: string; deletedAt: Date | null }[],
): { id: string; name: string } | null {
  if (oil.formulaId) return null;
  const want = perfumeParts(oil.name);
  if (!want.perfume) return null;
  const exact = oil.name.trim().toLowerCase();
  const hit = formulas
    .filter((f) => {
      if (f.deletedAt) return false;
      const got = perfumeParts(f.name);
      if (got.perfume !== want.perfume) return false;
      return !want.brand.length || !got.brand.length || got.brand.some((w) => want.brand.includes(w));
    })
    .sort((x, y) => Number(y.name.trim().toLowerCase() === exact) - Number(x.name.trim().toLowerCase() === exact) || x.name.length - y.name.length)[0];
  return hit ? { id: hit.id, name: hit.name } : null;
}

/**
 * Label {fields} for an inspired oil, from what is saved on it: titled with its
 * internal name only, never a guess. An oil a batch made carries that batch's
 * code and dates, as Production prints them; a bought one has no code and is
 * ready the day it was bought.
 */
export function oilLabelValues(o: {
  oil: { internalName: string | null; name: string; targetVolume: number; concentratePercent: number };
  formula: { name: string; version?: number | null } | null;
  /** The oil's saved date, YYYY-MM-DD. */
  made: string;
  batch: OilBatch | null;
}): Record<FieldKey, string> {
  const v = labelValues({
    batch: { code: o.batch?.code ?? "", date: o.batch?.made ?? o.made, volumeMl: o.oil.targetVolume, concentration: o.oil.concentratePercent },
    formula: { name: o.formula?.name ?? "", version: o.formula?.version ?? 0 },
    title: o.oil.internalName?.trim() ?? "",
    maturationDays: 0,
    macerationDays: 0,
  });
  return { ...v, ...(o.batch && { ready: o.batch.ready }), version: o.formula?.version != null ? v.version : "" };
}
