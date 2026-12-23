/**
 * What counts as what on the bench. The dashboard and the sidebar both read
 * these, so "materials", "to buy" and "low" mean the same thing wherever they
 * are shown.
 *
 * Deleted records are kept in the database and still loaded: a formula goes on
 * resolving a material that was later deleted. They are never counted or
 * listed — that is what live() is for.
 */

import type { SupplierOffer } from "@/db/schema";
import { calculateMaterialPurchase, calculateMaterialShortfall, preferredOffer } from "./material-costing";

type Deletable = { deletedAt?: Date | null };
type Stocked = Deletable & { owned: boolean; stockG: number; reorderG: number };

export const live = <T extends Deletable>(rows: T[]): T[] => rows.filter((r) => !r.deletedAt);

export const isOnHand = (i: Stocked) => i.owned && i.stockG > 0;
export const isOutOfStock = (i: Stocked) => i.owned && i.stockG <= 0;
/**
 * The level a material is held against: its own reorder level, or, when it has
 * none, the bench-wide low-stock floor from Settings. A floor of 0 means none.
 */
export const levelOf = (i: { reorderG: number }, floorG = 0) => (i.reorderG > 0 ? i.reorderG : floorG);

/**
 * Nothing left, or less than its level. A material sitting exactly at its
 * level is not below it: Shopping tops up to the level, so there would be
 * nothing to order, and "low" must not flag what cannot be acted on.
 */
export const isBelowLevel = (i: { stockG: number; reorderG: number }, floorG = 0) =>
  i.stockG <= 0 || i.stockG < levelOf(i, floorG);

/**
 * Worth smelling again: its retest date has passed or falls within
 * `windowDays`. A missing or unreadable date is never due.
 */
export const isRetestDue = (i: { expiryDate?: string | null }, windowDays: number, now = Date.now()) => {
  if (!i.expiryDate) return false;
  const due = new Date(i.expiryDate).getTime();
  return !Number.isNaN(due) && due <= now + windowDays * 86_400_000;
};

/** Owned and below its level. A wishlist material has no stock to run low on. */
export const isLowStock = (i: Stocked, floorG = 0) => i.owned && isBelowLevel(i, floorG);

/**
 * To buy: owned, and under its level, so there is a quantity to order.
 *
 * The one meaning of "to buy". The sidebar badge, the Bench's restock figure
 * and the list Shopping opens on all use it. A wishlist material was never on
 * the shelf, so it is not a restock: Shopping lists and counts it apart.
 */
export const needsBuying = (i: Stocked, floorG = 0) => i.owned && restockG(i, floorG) > 0;

/** Grams that bring an owned material back up to its level. */
const restockG = (i: Stocked, floorG = 0) =>
  calculateMaterialShortfall({ requiredG: 0, stockG: i.stockG, reorderG: levelOf(i, floorG), owned: i.owned });

/** What Shopping opens on, before any batch is planned. Deleted materials are never bought. */
export const toBuyList = <T extends Stocked>(ingredients: T[], floorG = 0): T[] =>
  live(ingredients).filter((i) => needsBuying(i, floorG));

/**
 * What buying that list costs, in full packs from each preferred supplier: the
 * same sum Shopping shows. `unpriced` lines have no price and add nothing.
 */
export function restockCost(
  ingredients: (Stocked & { pricePerG: number; suppliers: SupplierOffer[] })[],
  floorG = 0,
): { cost: number; unpriced: number } {
  const costs = toBuyList(ingredients, floorG).map(
    (i) => calculateMaterialPurchase(restockG(i, floorG), preferredOffer(i), i.pricePerG).cost,
  );
  return { cost: costs.reduce((s, c) => s + c, 0), unpriced: costs.filter((c) => c <= 0).length };
}

export function benchCounts(
  ingredients: (Stocked & { pricePerG: number; note: string })[],
  accords: Deletable[],
  formulas: Deletable[],
  floorG = 0,
) {
  const materials = live(ingredients);
  const owned = materials.filter((i) => i.owned);
  const notes = { top: 0, heart: 0, base: 0 };
  for (const i of owned) if (i.note in notes) notes[i.note as keyof typeof notes]++;
  return {
    owned: owned.length,
    onHand: materials.filter(isOnHand).length,
    wishlist: materials.length - owned.length,
    low: materials.filter((i) => isLowStock(i, floorG)).length,
    toBuy: toBuyList(ingredients, floorG).length,
    formulas: live(formulas).length,
    accords: live(accords).length,
    /** Owned materials by note position. */
    notes,
    /** What the stock on the shelf cost. */
    stockValue: owned.reduce((sum, i) => sum + i.stockG * i.pricePerG, 0),
  };
}

/**
 * Owned materials that need reordering, most urgent first: nothing left, then
 * the least stock against its threshold. Wishlist items belong to Shopping.
 */
export function reorderList<T extends Stocked & { name: string }>(ingredients: T[], floorG = 0): T[] {
  const urgency = (i: T) => (i.stockG <= 0 ? -1 : i.stockG / Math.max(levelOf(i, floorG), 1));
  return live(ingredients)
    .filter((i) => isLowStock(i, floorG))
    .sort((a, b) => urgency(a) - urgency(b) || a.name.localeCompare(b.name));
}
