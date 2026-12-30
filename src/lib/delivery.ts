import { z } from "zod";
import type { Ingredient, SupplierOffer } from "@/db/schema";
import { money } from "./currency";

/*
 * What arrives with an order, beyond its grams. Kept on the delivery's own line
 * in the stock history; the material takes from it only what is still true of
 * the bottle on the shelf.
 */

/** Trimmed, and null when blank. */
const words = (max: number) => z.string().trim().max(max).nullable().transform((s) => s || null);

export const DeliveryInput = z.object({
  /** Made when the window opens, so the same delivery sent again is known. */
  transactionId: z.uuid(),
  ingredientId: z.string().min(1),
  grams: z.number().positive().max(1_000_000),
  /** AED for the whole delivery. */
  paid: z.number().nonnegative().nullable(),
  supplier: words(120),
  lot: words(80),
  expiry: z.union([z.iso.date(), z.literal("").transform(() => null), z.null()]),
  /** Make the price paid the material's price. */
  updatePrice: z.boolean(),
});
export type DeliveryInput = z.infer<typeof DeliveryInput>;

export type DeliveryRecord = {
  paid: number | null;
  supplier: string | null;
  lot: string | null;
  expiry: string | null;
  /** What it changed on the material besides the stock, for an undo. */
  changed?: { [field: string]: { was: unknown; now: unknown } };
  undone?: true;
};

/** What is known of a delivery, in one line of the stock history. */
export const deliveryWords = (d: DeliveryRecord | null) =>
  d ? [d.supplier, d.lot && `lot ${d.lot}`, d.expiry && `expires ${d.expiry}`, d.paid != null && `${money(d.paid)} paid`, d.undone && "undone"].filter(Boolean).join(" · ") : "";

/** A material holds one lot, with its own expiry: it takes the delivery's when its bottle was empty, or it had neither. */
export function lotAfter(m: { stockG: number; lotNumber: string | null; expiryDate: string | null }, d: { lot: string | null; expiry: string | null }) {
  const own = { lotNumber: m.lotNumber, expiryDate: m.expiryDate };
  if (m.stockG > 0 && (m.lotNumber || m.expiryDate)) return own;
  if (d.lot) return { lotNumber: d.lot, expiryDate: d.expiry };
  return d.expiry ? { ...own, expiryDate: d.expiry } : own;
}

/** The price paid as the material's own: its supplier becomes the preferred one, at that price. */
export function priceAfter(m: Pick<Ingredient, "suppliers" | "supplier" | "pricePerG" | "priceCurrency" | "priceOriginal">, d: { supplier: string | null; pricePerG: number }) {
  const { pricePerG } = d;
  const name = d.supplier?.toLowerCase();
  // One supplier can be listed twice, for two pack sizes: the preferred one is meant.
  const named = name ? m.suppliers.filter((o) => o.name.trim().toLowerCase() === name) : m.suppliers;
  const from = named.find((o) => o.preferred) ?? named[0];
  if (!from && !d.supplier) return { suppliers: m.suppliers, supplier: m.supplier, pricePerG, priceCurrency: "AED", priceOriginal: pricePerG };
  // A supplier's amount is for its pack; without a pack size it is for one gram.
  const offer: SupplierOffer = { ...(from ?? { name: d.supplier! }), pricePerG, sourceCurrency: "AED", sourceAmount: pricePerG * (from?.packSizeG || 1), preferred: true };
  const suppliers = [...m.suppliers.map((o) => (o === from ? offer : { ...o, preferred: false })), ...(from ? [] : [offer])];
  return { suppliers, supplier: offer.name, pricePerG, priceCurrency: "AED", priceOriginal: offer.sourceAmount! };
}
