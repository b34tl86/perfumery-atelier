/**
 * Values for the {field} placeholders on label templates, and the rule that
 * picks {title}: the perfume's internal name. Pure: no React or database.
 */
import { readyOn, strengthName } from "./labels";

export type FieldKey = "title" | "house" | "formula" | "version" | "code" | "made" | "ready" | "volume" | "floz" | "strength" | "concentration";

export const FIELD_KEYS: FieldKey[] = ["title", "house", "formula", "version", "code", "made", "ready", "volume", "floz", "strength", "concentration"];

/** What each field holds, as the editor's field menu says it. */
export const FIELD_NAMES: Record<FieldKey, string> = {
  title: "Internal name",
  house: "Internal name (same as {title})",
  formula: "Formula name",
  version: "Formula version",
  code: "Batch code",
  made: "Date made",
  ready: "Ready date",
  volume: "Volume (ml)",
  floz: "Volume (fl oz)",
  strength: "Strength (Extrait, EDP…)",
  concentration: "Concentration %",
};

/** Text with its {fields} said by name, for lists and messages. */
export const sayFields = (text: string): string =>
  text.replace(/\{(\w+)\}/g, (m, k: string) => (k === "house" ? FIELD_NAMES.title : FIELD_KEYS.includes(k as FieldKey) ? FIELD_NAMES[k as FieldKey] : m));

export type TitleOil = { id: string; name: string; formulaId: string | null; internalName: string | null; deletedAt: Date | null; updatedAt: Date; concentrateOnly?: boolean };

/** Batch's own oil, then an oil on this formula or an earlier version (nearest, then newest), then the formula name. */
export function resolveTitle(o: {
  batchId: string;
  formula: { id: string; name: string; parentId: string | null } | null;
  formulas: { id: string; parentId: string | null }[];
  oils: TitleOil[];
}): { title: string; source: string } {
  const named = (x: TitleOil) => !x.deletedAt && !!x.internalName?.trim();
  const own = o.oils.find((x) => x.id === `batch-${o.batchId}` && named(x));
  if (own) return { title: own.internalName!.trim(), source: "batch oil" };

  // Distance 0 is the batch's formula; the visited set ends a cyclic chain.
  const distance = new Map<string, number>();
  const parent = new Map(o.formulas.map((f) => [f.id, f.parentId]));
  let id: string | null = o.formula?.id ?? null;
  for (let d = 0; id && !distance.has(id); d++) {
    distance.set(id, d);
    id = parent.get(id) ?? null;
  }
  const linked = o.oils
    .filter((x) => named(x) && x.formulaId && distance.has(x.formulaId))
    .sort((a, b) => distance.get(a.formulaId!)! - distance.get(b.formulaId!)! || b.updatedAt.getTime() - a.updatedAt.getTime())[0];
  if (linked) return { title: linked.internalName!.trim(), source: `Inspired Oil '${linked.name}'` };

  return { title: o.formula?.name ?? "", source: "formula name" };
}

export function labelValues(o: {
  batch: { code: string; date: string; volumeMl: number; concentration: number };
  formula: { name: string; version: number };
  title: string;
  maturationDays: number;
  macerationDays: number;
}): Record<FieldKey, string> {
  return {
    title: o.title,
    // The owner's choice: {house} is the perfume's internal name, not the maison name.
    house: o.title,
    formula: o.formula.name,
    version: `v${o.formula.version}`,
    code: o.batch.code,
    made: o.batch.date,
    ready: readyOn(o.batch.date, o.maturationDays, o.macerationDays),
    volume: `${Number(o.batch.volumeMl.toFixed(2))} ml`,
    floz: `${(Math.round((o.batch.volumeMl / 29.5735) * 10) / 10).toFixed(1)} fl oz`,
    strength: strengthName(o.batch.concentration),
    concentration: `${o.batch.concentration}%`,
  };
}

/** Replaces known {fields}; an unknown {word} stays literal and is listed once. */
export function fillFields(text: string, values: Record<FieldKey, string>): { text: string; unknown: string[] } {
  const unknown: string[] = [];
  const out = text.replace(/\{(\w+)\}/g, (m, k: string) => {
    if (FIELD_KEYS.includes(k as FieldKey)) return values[k as FieldKey];
    if (!unknown.includes(k)) unknown.push(k);
    return m;
  });
  return { text: out, unknown };
}

export const SAMPLE_VALUES: Record<FieldKey, string> = {
  title: "Éclat de Femme",
  house: "Éclat de Femme",
  formula: "Tonka Type Formula",
  version: "v2",
  code: "2026-10",
  made: "2026-12-19",
  ready: "2027-01-30",
  volume: "50 ml",
  floz: "1.7 fl oz",
  strength: "Extrait de parfum",
  concentration: "20%",
};
