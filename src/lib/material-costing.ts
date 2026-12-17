import type { SupplierOffer } from "@/db/schema";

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

/** Round a shortfall up to full packs, then price the grams actually purchased. */
export function calculateMaterialPurchase(
  shortfallG: number,
  offer?: Pick<SupplierOffer, "packSizeG" | "pricePerG">,
  fallbackPricePerG = 0,
) {
  const packSizeG = offer?.packSizeG;
  const packs = packSizeG && packSizeG > 0 ? Math.ceil(shortfallG / packSizeG) : 0;
  const buyG = packs > 0 && packSizeG ? packs * packSizeG : shortfallG;
  const pricePerG = offer?.pricePerG ?? fallbackPricePerG;

  return { packs, buyG, cost: buyG * pricePerG };
}
