import type { SuggestedMaterial } from "@/app/actions/enrich";
import type { Ingredient } from "@/db/schema";
import { readSpec, writeTags } from "./materialSpec";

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

const asText = (v: unknown) => (Array.isArray(v) ? v.join(", ") : v ? String(v) : "");

/** Every looked-up value that differs from what is saved. */
export function fillsFor(material: Ingredient, found: SuggestedMaterial): Fill[] {
  return FIELDS.flatMap(([key, label]) => {
    const value = key === "impact" && found.impact ? Math.min(10, Math.max(1, Math.round(found.impact))) : found[key];
    const from = asText(material[key]);
    const to = asText(value);
    if (!to || to === from) return [];
    const patch = { [key]: value } as Partial<Ingredient>;
    if (key === "ifraLimit") patch.tags = writeTags(material.tags, { ...readSpec(material.tags), ifraStatus: "restricted" });
    return [{ key, label, from, to, empty: !from && key !== "ifraLimit", patch }];
  });
}
