import type { Ingredient } from "@/db/schema";
import { labelize } from "./format";
import type { SuggestedMaterial } from "./materialLookup";
import { EU_ALLERGENS, readSpec, writeTags, type MaterialSpec } from "./materialSpec";

/** One looked-up value the owner may accept for a saved material. */
export interface Fill {
  key: string;
  label: string;
  /** What is saved now, as text. Blank when nothing is. */
  from: string;
  to: string;
  /** Accepting it replaces nothing. Never true for an IFRA limit, which always needs its own look. */
  empty: boolean;
  patch: Partial<Ingredient>;
  /** Properties kept inside the tags. Apart from `patch`, so two of them never overwrite each other. */
  spec?: Partial<MaterialSpec>;
}

const FIELDS = [
  ["synonym", "Synonym"],
  ["cas", "CAS"],
  ["type", "Type"],
  ["family", "Family"],
  ["note", "Note"],
  ["maker", "Maker"],
  ["origin", "Origin"],
  ["colour", "Appearance"],
  ["solubility", "Solubility"],
  ["description", "Description"],
  ["descriptors", "Descriptors"],
  ["usageNotes", "Usage notes"],
  ["safetyNotes", "Safety notes"],
  ["ifraLimit", "IFRA limit, %"],
  ["tenacity", "Tenacity, hours"],
  ["impact", "Impact"],
] as const;

const SPEC_FIELDS = [
  ["subFamily", "Sub-family"],
  ["form", "Form"],
  ["fema", "FEMA number"],
  ["sg", "Specific gravity"],
  ["ri", "Refractive index"],
  ["flashC", "Flash point, °C"],
] as const;

export const allergenNames = (keys: readonly string[]) => keys.map((k) => EU_ALLERGENS.find((a) => a.key === k)?.name ?? k).join(", ");

/** Looked-up allergens join the recorded ones: a lookup may miss some, so it never removes any. */
export const withAllergens = (recorded: readonly string[], found: readonly string[] = []) => [...new Set([...recorded, ...found])];

const asText = (v: unknown) => (Array.isArray(v) ? v.join(", ") : v ? String(v) : "");

/** Every looked-up value that differs from what is saved. */
export function fillsFor(material: Ingredient, found: SuggestedMaterial): Fill[] {
  const spec = readSpec(material.tags);
  const fills = FIELDS.flatMap(([key, label]): Fill[] => {
    const value = key === "impact" && found.impact ? Math.min(10, Math.max(1, Math.round(found.impact))) : found[key];
    const from = asText(material[key]);
    const to = asText(value);
    if (!to || to === from) return [];
    const patch = { [key]: value } as Partial<Ingredient>;
    if (key === "ifraLimit") return [{ key, label, from, to, empty: false, patch, spec: { ifraStatus: "restricted" } }];
    return [{ key, label, from, to, empty: !from, patch }];
  });
  for (const [key, label] of SPEC_FIELDS) {
    const show = (v: unknown) => (v == null ? "" : key === "form" ? labelize(String(v)) : String(v));
    const from = show(spec[key]);
    const to = show(found[key]);
    if (to && to !== from) fills.push({ key, label, from, to, empty: !from, patch: {}, spec: { [key]: found[key] } });
  }
  const allergens = withAllergens(spec.allergens, found.allergens);
  if (allergens.length > spec.allergens.length) {
    const from = allergenNames(spec.allergens);
    fills.push({ key: "allergens", label: "Allergens", from, to: allergenNames(allergens), empty: !from, patch: {}, spec: { allergens } });
  }
  return fills;
}

/** The accepted values as one change to the saved material. */
export function mergeFills(tags: string[], fills: Fill[]): Partial<Ingredient> {
  const spec: Partial<MaterialSpec> = Object.assign({}, ...fills.map((f) => f.spec));
  return {
    ...Object.assign({}, ...fills.map((f) => f.patch)),
    ...(Object.keys(spec).length ? { tags: writeTags(tags, { ...readSpec(tags), ...spec }) } : {}),
  };
}
