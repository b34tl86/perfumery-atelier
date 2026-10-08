import { grams } from "./format";

/**
 * Deleting on the bench hides a record; it does not erase it. This turns the
 * four kinds of deleted record into one list for the Deleted items page.
 *
 * `kind` is spelled the way the restore action takes it, so a row can be
 * handed straight back.
 */
export type DeletedKind = "ingredients" | "formulas" | "accords" | "inspiredOils";

export interface DeletedRow {
  kind: DeletedKind;
  id: string;
  name: string;
  /** "Material", "Formula", … for the reader. */
  label: string;
  /** Enough to tell this one from another with the same name. */
  detail: string;
  deletedAt: Date | null;
}

export const KIND_LABEL: Record<DeletedKind, string> = {
  ingredients: "Material",
  formulas: "Formula",
  accords: "Accord",
  inspiredOils: "Inspired oil",
};

const lines = (n: number) => `${n} ${n === 1 ? "line" : "lines"}`;

export function toDeletedRows(input: {
  materials: { id: string; name: string; deletedAt: Date | null; owned: boolean; stockG: number }[];
  formulas: { id: string; name: string; deletedAt: Date | null; version: number; components: unknown[] }[];
  accords: { id: string; name: string; deletedAt: Date | null; components: unknown[] }[];
  inspiredOils: { id: string; name: string; deletedAt: Date | null; supplier: string | null }[];
}): DeletedRow[] {
  const row = (kind: DeletedKind, r: { id: string; name: string; deletedAt: Date | null }, detail: string): DeletedRow => ({
    kind,
    id: r.id,
    name: r.name,
    label: KIND_LABEL[kind],
    detail,
    deletedAt: r.deletedAt,
  });

  return [
    ...input.materials.map((m) => row("ingredients", m, m.owned ? `Owned, ${grams(m.stockG)} in stock` : "Wishlist")),
    ...input.formulas.map((f) => row("formulas", f, `v${f.version}, ${lines(f.components.length)}`)),
    ...input.accords.map((a) => row("accords", a, lines(a.components.length))),
    ...input.inspiredOils.map((o) => row("inspiredOils", o, o.supplier ?? "")),
  ].sort((a, b) => (b.deletedAt?.getTime() ?? 0) - (a.deletedAt?.getTime() ?? 0));
}
