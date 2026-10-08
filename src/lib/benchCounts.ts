/**
 * What counts as what on the bench. The dashboard and the sidebar both read
 * these, so "materials", "to buy" and "low" mean the same thing wherever they
 * are shown.
 *
 * Deleted records are kept in the database and still loaded: a formula goes on
 * resolving a material that was later deleted. They are never counted or
 * listed — that is what live() is for.
 */

import { calculateMaterialShortfall } from "./material-costing";

type Deletable = { deletedAt?: Date | null };
type Stocked = Deletable & { owned: boolean; stockG: number; reorderG: number };

export const live = <T extends Deletable>(rows: T[]): T[] => rows.filter((r) => !r.deletedAt);

export const isOnHand = (i: Stocked) => i.owned && i.stockG > 0;
export const isOutOfStock = (i: Stocked) => i.owned && i.stockG <= 0;
/**
 * Nothing left, or less than the reorder level. A material sitting exactly at
 * its level is not below it: Shopping tops up to the level, so there would be
 * nothing to order, and "low" must not flag what cannot be acted on.
 */
export const isBelowLevel = (i: { stockG: number; reorderG: number }) =>
  i.stockG <= 0 || i.stockG < i.reorderG;

/** Owned and below its level. A wishlist material has no stock to run low on. */
export const isLowStock = (i: Stocked) => i.owned && isBelowLevel(i);
/**
 * There is a quantity to order: never bought, or under its reorder level.
 *
 * This is the Shopping page's own rule (a shortfall above zero), so the badge
 * that leads there counts the lines it lists. A material sitting exactly at
 * its level is low, but topping it up to that level would order nothing.
 */
export const needsBuying = (i: Stocked) =>
  calculateMaterialShortfall({ requiredG: 0, stockG: i.stockG, reorderG: i.reorderG, owned: i.owned }) > 0;

/** What Shopping lists before any batch is planned. Deleted materials are never bought. */
export const toBuyList = <T extends Stocked>(ingredients: T[]): T[] => live(ingredients).filter(needsBuying);

export function benchCounts(
  ingredients: (Stocked & { pricePerG: number; note: string })[],
  accords: Deletable[],
  formulas: Deletable[],
) {
  const materials = live(ingredients);
  const owned = materials.filter((i) => i.owned);
  const notes = { top: 0, heart: 0, base: 0 };
  for (const i of owned) if (i.note in notes) notes[i.note as keyof typeof notes]++;
  return {
    owned: owned.length,
    onHand: materials.filter(isOnHand).length,
    wishlist: materials.length - owned.length,
    low: materials.filter(isLowStock).length,
    toBuy: toBuyList(ingredients).length,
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
export function reorderList<T extends Stocked & { name: string }>(ingredients: T[]): T[] {
  const urgency = (i: T) => (i.stockG <= 0 ? -1 : i.stockG / Math.max(i.reorderG, 1));
  return live(ingredients)
    .filter(isLowStock)
    .sort((a, b) => urgency(a) - urgency(b) || a.name.localeCompare(b.name));
}
