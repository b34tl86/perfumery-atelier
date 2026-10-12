import type { Formula } from "@/db/schema";

type MetaPatch = Partial<Pick<Formula, "name" | "code" | "classification" | "status" | "brief" | "sourceName" | "sourceUrl" | "notes" | "imageUrl">>;

const text = (v: FormDataEntryValue | null) => (v == null ? "" : String(v).trim());

/**
 * What a details form changes about a formula: only the fields the form has.
 *
 * Two forms save a formula's details. The formula page shows every field; the
 * library's side panel shows four. A field a form does not have is left out of
 * the update, so saving from the short form cannot blank the code, source,
 * notes or picture it never showed. A field that is present and empty is
 * cleared, as before — except the name and the status, which are never blank.
 */
export function formulaMetaPatch(formData: FormData): MetaPatch {
  const patch: MetaPatch = {};
  const name = text(formData.get("name"));
  if (name) patch.name = name;
  const status = text(formData.get("status"));
  if (status) patch.status = status;
  if (formData.has("classification")) patch.classification = text(formData.get("classification")) || "Original";
  for (const key of ["code", "brief", "sourceName", "sourceUrl", "notes", "imageUrl"] as const) {
    if (formData.has(key)) patch[key] = text(formData.get(key)) || null;
  }
  return patch;
}
