import type { SupplierOffer } from "@/db/schema";

/** A price of zero is a price nobody entered, never a free material. */
export const isPriced = (m: { pricePerG?: number | null } | null | undefined) => (m?.pricePerG ?? 0) > 0;

/** The supplier an order goes to unless another is chosen. */
export const preferredOffer = (m: { suppliers: SupplierOffer[] }): SupplierOffer | undefined =>
  m.suppliers.find((o) => o.preferred) ?? m.suppliers[0];

/** Grams still needed after targeting formula demand and the reorder level. */
export function calculateMaterialShortfall({
  requiredG,
  stockG,
  reorderG,
  owned,
}: {
  requiredG: number;
  stockG: number;
  reorderG: number;
  owned: boolean;
}): number {
  const targetG = Math.max(requiredG, reorderG);
  if (!owned) return Math.max(targetG, 1);
  const diff = Number(targetG.toFixed(3)) - Number(stockG.toFixed(3));
  return Math.max(0, diff);
}

/**
 * Grams to order for one material of a shopping plan. Picked grams are bought
 * as typed, on top of whatever a formula, low stock or the wishlist asks for.
 * A material that is only picked gets no top-up: `needsTopUp` is false then.
 */
export function calculatePlannedShortfall(input: {
  requiredG: number;
  pickedG: number;
  needsTopUp: boolean;
  stockG: number;
  reorderG: number;
  owned: boolean;
}): number {
  return (input.needsTopUp ? calculateMaterialShortfall(input) : 0) + input.pickedG;
}

/** Sort order by cost. Unpriced lines come last whichever way it runs: their cost is not known, not low. */
export function compareCost(a: number, b: number, desc: boolean): number {
  if (a <= 0 || b <= 0) return Number(a <= 0) - Number(b <= 0);
  return desc ? b - a : a - b;
}

/** Sort order by CAS number, counting its digits as numbers. Materials without one come last whichever way it runs. */
export function compareCas(a: string | null, b: string | null, desc: boolean): number {
  if (!a || !b) return Number(!a) - Number(!b);
  const cmp = a.localeCompare(b, "en", { numeric: true });
  return desc ? -cmp : cmp;
}

/** Round a shortfall up to full packs, then price the grams actually purchased. */
export function calculateMaterialPurchase(
  shortfallG: number,
  offer?: Pick<SupplierOffer, "packSizeG" | "pricePerG">,
  fallbackPricePerG = 0,
) {
  const packSizeG = offer?.packSizeG;
  const packs = packSizeG && packSizeG > 0 ? Math.ceil(shortfallG / packSizeG) : 0;
  const buyG = packs > 0 && packSizeG ? packs * packSizeG : shortfallG;
  // An offer with no price falls back to the material's own.
  const pricePerG = offer?.pricePerG || fallbackPricePerG;

  return { packs, buyG, cost: buyG * pricePerG };
}

type Need = { needed: number; ingredient: { stockG: number; owned: boolean } };

/** Less on the shelf than the batch takes, to the milligram the page shows. */
export const isShort = (n: Need) => Number(n.needed.toFixed(3)) > Number(n.ingredient.stockG.toFixed(3));

export type ShortfallMark = "available" | "short" | "wishlist" | "order";

/**
 * The shortfall box: "order" lists only what is missing, by whether it was ever
 * bought; "have" lists every material, what is there first.
 */
export function shortfallRows<T extends Need>(needs: T[], view: "have" | "order"): { need: T; mark: ShortfallMark }[] {
  if (view === "order") return needs.filter(isShort).map((need) => ({ need, mark: need.ingredient.owned ? "order" : "wishlist" }));
  return [
    ...needs.filter((n) => !isShort(n)).map((need) => ({ need, mark: "available" as const })),
    ...needs.filter(isShort).map((need) => ({ need, mark: "short" as const })),
  ];
}
