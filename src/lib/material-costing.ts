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
  return owned ? Math.max(0, targetG - stockG) : Math.max(targetG, 1);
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
