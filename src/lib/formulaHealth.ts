/**
 * What the formula page says about a formula's safety, cost and stock. Each
 * says only what is known: a check that covered two materials out of thirty
 * is not a clean bill of health, and a cost that left materials out is not
 * the cost.
 */

type Line = { ingredient: { id: string; ifraLimit: number | null; pricePerG: number; type?: string } };

/** A material reached twice, directly and through an accord, is one material. */
function materials(lines: Line[]) {
  return [...new Map(lines.map((l) => [l.ingredient.id, l.ingredient])).values()];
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

/** Null when every material has a price; otherwise how many the cost leaves out. */
export function costNote(lines: Line[]): string | null {
  const unpriced = materials(lines).filter((m) => !(m.pricePerG > 0)).length;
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
