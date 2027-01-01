import type { SupplierOffer } from "@/db/schema";
import { readyOn } from "./labels";

/** What Shopping remembers of one material, or of one formula or accord in the batch plan. */
export interface ShoppingLine {
  /** Set while it is in the batch plan. A material's grams are grams to buy. */
  planType: "formula" | "accord" | "material" | null;
  planG: number | null;
  ordered: boolean;
  /** The calendar day it was ordered, YYYY-MM-DD. A mark from before these were kept has none of the three. */
  orderedOn: string | null;
  orderedG: number | null;
  orderedFrom: string | null;
  /** The supplier chosen for it here, when it is not the usual one. */
  supplier: string | null;
  skipped: boolean;
  /** Deleted from the order list. */
  removed: boolean;
}
export type ShoppingList = Record<string, ShoppingLine>;
/** Only the fields that change, so two devices do not undo each other's work. */
export type ShoppingChanges = Record<string, Partial<ShoppingLine>>;

const NOTHING: ShoppingLine = {
  planType: null, planG: null, ordered: false, orderedOn: null, orderedG: null, orderedFrom: null, supplier: null, skipped: false, removed: false,
};
export const NOT_ORDERED = { ordered: false, orderedOn: null, orderedG: null, orderedFrom: null } satisfies Partial<ShoppingLine>;
export const NOT_PLANNED = { planType: null, planG: null } satisfies Partial<ShoppingLine>;
/** Tagged to buy in this batch: in the plan with no grams typed, so what the list already says is bought. */
export const IN_BATCH = { planType: "material", planG: null } satisfies Partial<ShoppingLine>;
export const inBatch = (line: ShoppingLine | undefined) => line?.planType === "material";
/** Tags these materials. One already in the batch keeps the grams typed for it. */
export const toBatch = (list: ShoppingList, ids: string[]): ShoppingChanges =>
  Object.fromEntries(ids.filter((id) => !inBatch(list[id])).map((id) => [id, IN_BATCH]));

export const applyChanges = (list: ShoppingList, changes: ShoppingChanges): ShoppingList => ({
  ...list,
  ...Object.fromEntries(Object.entries(changes).map(([id, c]) => [id, { ...(list[id] ?? NOTHING), ...c }])),
});

/** Puts back what these changes replace, and nothing else. */
export const undoOf = (list: ShoppingList, changes: ShoppingChanges): ShoppingChanges =>
  Object.fromEntries(
    Object.entries(changes).map(([id, c]) => {
      const was = list[id] ?? NOTHING;
      return [id, Object.fromEntries(Object.keys(c).map((k) => [k, was[k as keyof ShoppingLine]]))];
    }),
  );

/** Two sets of changes as one; the later wins, field by field. */
export const joinChanges = (first: ShoppingChanges, later: ShoppingChanges): ShoppingChanges => ({
  ...first,
  ...Object.fromEntries(Object.entries(later).map(([id, c]) => [id, { ...first[id], ...c }])),
});

/** The line once a delivery is in: off the order when all of it came, else on order for what is missing. */
export function afterDelivery(line: ShoppingLine | undefined, d: { expectedG: number; grams: number; keepRest: boolean; supplier: string | null }): Partial<ShoppingLine> {
  const { planType, planG, orderedOn, orderedFrom } = line ?? NOTHING;
  const rest = Number((d.expectedG - d.grams).toFixed(3));
  if (!d.keepRest || rest < 0.005) return { ...NOT_ORDERED, ...(planType === "material" ? NOT_PLANNED : {}) };
  return { ordered: true, orderedG: rest, orderedOn, orderedFrom: orderedFrom ?? d.supplier, ...(planType === "material" && planG !== null ? { planG: rest } : {}) };
}

/** The day an order should arrive, or null when its day or the supplier's lead time is not known. */
export function dueOn(line: Pick<ShoppingLine, "orderedOn" | "orderedFrom">, suppliers: SupplierOffer[]): string | null {
  const days = suppliers.find((s) => s.name === line.orderedFrom)?.leadTimeDays;
  return line.orderedOn && days && days > 0 ? readyOn(line.orderedOn, days, 0) : null;
}
