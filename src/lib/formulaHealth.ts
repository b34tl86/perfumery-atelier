/**
 * What the formula page says about a formula's safety, cost and stock. Each
 * says only what is known: a check that covered two materials out of thirty
 * is not a clean bill of health, and a cost that left materials out is not
 * the cost.
 */

import { isPriced } from "./material-costing";

type Line = { ingredient: { id: string; ifraLimit: number | null; pricePerG: number; type?: string } };

/** A material reached twice, directly and through an accord, is one material. */
function materials(lines: Line[]) {
  return [...new Map(lines.map((l) => [l.ingredient.id, l.ingredient])).values()];
}

/** How many materials there are, and how many of them are out of stock or no longer in the library. */
export function materialCount({ lines, unresolved }: { lines: { ingredient: { id: string; stockG: number } }[]; unresolved: { refId: string }[] }) {
  const stock = new Map(lines.map((l) => [l.ingredient.id, l.ingredient.stockG]));
  const gone = new Set(unresolved.map((c) => c.refId)).size;
  return { all: stock.size + gone, missing: [...stock.values()].filter((g) => g <= 0).length + gone };
}

/** Whether a formula belongs under a choice of the Availability filter; an empty one is only under All. */
export function isAvailable({ all, missing }: { all: number; missing: number }, filter: string) {
  if (filter === "ready") return all > 0 && missing === 0;
  if (filter === "missing") return missing > 0;
  if (filter === "partial") return missing > 0 && missing < all;
  return true;
}

export function ifraStatus(
  lines: Line[],
  breaches: number,
  nearLimit: number,
): { headline: string; tone: "ok" | "warn" | "danger" | "default"; detail: string } {
  // A carrier such as DPG or ethanol has no IFRA limit to record, so it is not
  // counted as a material left unchecked.
  const all = materials(lines).filter((m) => m.type !== "solvent");
  const limited = all.filter((m) => (m.ifraLimit ?? 0) > 0).length;
  const detail =
    all.length === 0
      ? "no materials yet"
      : limited === 0
        ? "no material has a limit"
        : limited === all.length
          ? `all ${all.length} materials have a limit`
          : `${limited} of ${all.length} materials have a limit`;

  if (breaches > 0) return { headline: `${breaches} over`, tone: "danger", detail };
  if (nearLimit > 0) return { headline: `${nearLimit} near`, tone: "warn", detail };
  if (all.length === 0) return { headline: "—", tone: "default", detail };
  if (limited === 0) return { headline: "Not checked", tone: "warn", detail };
  // Nothing exceeded among those that could be checked. Only full coverage is "Clear".
  if (limited < all.length) return { headline: "None over", tone: "default", detail };
  return { headline: "Clear", tone: "ok", detail };
}

/** How many different materials have no price, so a cost leaves them out. */
export const unpricedCount = (lines: Line[]) => materials(lines).filter((m) => !isPriced(m)).length;

/** Null when every material has a price; otherwise how many the cost leaves out. */
export function costNote(lines: Line[]): string | null {
  const unpriced = unpricedCount(lines);
  if (unpriced === 0) return null;
  return `${unpriced} ${unpriced === 1 ? "material" : "materials"} unpriced`;
}

export type LineFlag = "deleted" | "out" | "wishlist";

/** What is wrong with the material on a line, most serious first. Deleted says it all. */
export function lineFlags(m: { deletedAt?: Date | null; owned: boolean; stockG: number }): LineFlag[] {
  if (m.deletedAt) return ["deleted"];
  if (!m.owned) return ["wishlist"];
  return m.stockG <= 0 ? ["out"] : [];
}

export const LINE_FLAG_LABEL: Record<LineFlag, string> = {
  deleted: "not in your library",
  out: "out of stock",
  wishlist: "not owned",
};

const nameKey = (name: string) => name.toLowerCase().replace(/[^a-z0-9]/g, "");

/**
 * The live material a deleted one was replaced by, if the library has one by
 * the same name: spelled with other capitals, spaces or punctuation still
 * counts ("ALDEHYDE C-10" and "Aldehyde C10"). An owned copy with stock wins.
 * A formula line pointing at the deleted record should use this instead of
 * putting the old record back, which would make a duplicate.
 */
export function liveCopyOf<T extends { id: string; name: string; deletedAt?: Date | null; owned: boolean; stockG: number }>(
  material: T,
  library: T[],
): T | null {
  if (!material.deletedAt) return null;
  const key = nameKey(material.name);
  if (!key) return null;
  const copies = library.filter((m) => m.id !== material.id && !m.deletedAt && nameKey(m.name) === key);
  const rank = (m: T) => (m.owned ? 2 : 0) + (m.stockG > 0 ? 1 : 0);
  return copies.sort((a, b) => rank(b) - rank(a))[0] ?? null;
}
