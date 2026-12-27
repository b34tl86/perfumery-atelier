import type { Ingredient } from "@/db/schema";
import { labelize } from "./format";
import { sameName } from "./materialLists";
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

/** The boxes of the Identity section a supplier's page can fill. */
export const IDENTITY_KEYS = ["cas", "synonym", "maker", "origin", "type", "fema"];

const specText = (key: string, v: unknown) => (v == null ? "" : key === "form" ? labelize(String(v)) : String(v));

/** What is saved now in the box a fill is for, as the fill shows it. */
function savedText(material: Ingredient, key: string): string {
  if (key === "allergens") return allergenNames(readSpec(material.tags).allergens);
  return SPEC_FIELDS.some(([k]) => k === key) ? specText(key, readSpec(material.tags)[key as keyof MaterialSpec]) : asText(material[key as keyof Ingredient]);
}

const KEYS = [...FIELDS.map(([k]) => k), ...SPEC_FIELDS.map(([k]) => k), "allergens"] as string[];

/** The accepted fills that still fit: the box holds what it held when the owner looked. One changed since keeps what is there now. */
export const stillFitting = (material: Ingredient, fills: Fill[]) => fills.filter((f) => KEYS.includes(f.key) && savedText(material, f.key) === f.from);

/** Every looked-up value that differs from what is saved. */
export function fillsFor(material: Ingredient, found: SuggestedMaterial): Fill[] {
  const spec = readSpec(material.tags);
  const fills = FIELDS.flatMap(([key, label]): Fill[] => {
    const value = key === "impact" && found.impact ? Math.min(10, Math.max(1, Math.round(found.impact))) : found[key];
    const from = asText(material[key]);
    const to = asText(value);
    // The same name with another hyphen or capital is nothing new.
    if (!to || to === from || (key === "synonym" && from && sameName(from, to))) return [];
    const patch = { [key]: value } as Partial<Ingredient>;
    if (key === "ifraLimit") return [{ key, label, from, to, empty: false, patch, spec: { ifraStatus: "restricted" } }];
    return [{ key, label, from, to, empty: !from, patch }];
  });
  for (const [key, label] of SPEC_FIELDS) {
    const from = specText(key, spec[key]);
    const to = specText(key, found[key]);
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
