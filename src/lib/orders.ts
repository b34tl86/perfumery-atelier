import { z } from "zod";
import type { BottleMove, Customer, Order, OrderItem } from "@/db/schema";
import type { PerfumeKind } from "./bottleLots";

/* What an order is, comes to and earns. Free of database and framework imports, for the screen, the server and the tests. */

export const CHANNELS = { direct: "Direct", instagram: "Instagram", whatsapp: "WhatsApp", market: "Market", wholesale: "Wholesale" } as const satisfies Record<Order["channel"], string>;
export const PAYMENT_METHODS = ["Cash", "Bank transfer", "Card", "Payment link"] as const;
export const REASONS = { order: "Order", gift: "Gift", tester: "Tester", damaged: "Damaged", sold_before: "Sold before Atelier" } as const satisfies Record<BottleMove["reason"], string>;

export type OrderLine = OrderItem & { moves: BottleMove[] };
export type OrderFull = Order & { customer: Customer | null; items: OrderLine[] };

export const orderNumber = (n: number) => `#${String(n).padStart(4, "0")}`;
export const priceId = (kind: PerfumeKind, id: string, volumeMl: number) => `${kind}:${id}:${volumeMl}`;
export const perfumeSize = (i: { label: string; volumeMl: number }) => `${i.label}, ${i.volumeMl} ml`;

/** Trimmed, and null when blank. */
export const words = (max: number) => z.string().trim().max(max).nullable().transform((s) => s || null);
const money = z.number().nonnegative().max(100_000_000);

const ItemInput = z.strictObject({
  id: z.uuid(),
  perfumeKind: z.enum(["formula", "oil"]),
  perfumeId: z.string().min(1).max(100),
  volumeMl: z.number().positive().max(100_000),
  qty: z.number().int().min(1).max(10_000),
  unitPriceAed: money,
});
type Item = z.infer<typeof ItemInput>;
export const subtotalOf = (items: Pick<Item, "qty" | "unitPriceAed">[]) => items.reduce((sum, i) => sum + i.qty * i.unitPriceAed, 0);

export const OrderInput = z
  .strictObject({
    /** Made when the window opens, so the same order sent again is known. */
    id: z.uuid(),
    /** The version being replaced; null for a new order. */
    rev: z.string().max(100).nullable(),
    date: z.iso.date(),
    customerId: z.string().max(100).nullable(),
    channel: z.enum(Object.keys(CHANNELS) as [Order["channel"], ...Order["channel"][]]),
    discountAed: money,
    shippingAed: money,
    notes: words(2000),
    items: z.array(ItemInput).min(1).max(50),
  })
  .refine((o) => new Set(o.items.map((i) => i.id)).size === o.items.length, "The same line is there twice.")
  // A hair over is only what changing currency leaves.
  .refine((o) => o.discountAed <= subtotalOf(o.items) + 0.005, "The discount is more than the perfumes cost.");
export type OrderInput = z.infer<typeof OrderInput>;

/** The day where the house is: the server's clock is four hours behind it. */
export const houseToday = (now = new Date()) => now.toLocaleDateString("en-CA", { timeZone: "Asia/Dubai" });

/** Map.groupBy, which older phones do not have. */
export function groupBy<T, K>(all: readonly T[], keyOf: (item: T) => K): Map<K, T[]> {
  const groups = new Map<K, T[]>();
  for (const item of all) {
    const group = groups.get(keyOf(item));
    if (group) group.push(item);
    else groups.set(keyOf(item), [item]);
  }
  return groups;
}

const sum = (all: number[]) => all.reduce((a, b) => a + b, 0);
export const connectedOf = (i: OrderLine) => sum(i.moves.map((m) => m.units));

export function orderTotals(o: OrderFull) {
  const subtotal = subtotalOf(o.items);
  const total = Math.max(0, subtotal - o.discountAed) + o.shippingAed + o.vatAed;
  const moves = o.items.flatMap((i) => i.moves);
  const bottles = sum(o.items.map((i) => i.qty));
  const connected = sum(moves.map((m) => m.units));
  const whole = o.items.every((i) => connectedOf(i) >= i.qty);
  const cost = whole ? sum(moves.map((m) => m.units * m.unitCostAed)) : null;
  // VAT is not the house's money.
  return { subtotal, discount: o.discountAed, shipping: o.shippingAed, total, cost, unpriced: Math.max(0, ...moves.map((m) => m.unpriced)), profit: cost === null ? null : total - o.vatAed - cost, bottles, connected };
}

export type SalesRow = { key: string; label: string; bottles: number; revenue: number; cost: number; unpriced: number; profit: number };

export const isSale = (o: OrderFull) => o.status === "delivered" && !!o.deliveredOn;
/** What a line brought in after its share of the discount. */
export const lineRevenue = (o: OrderFull, i: Pick<OrderItem, "qty" | "unitPriceAed">) => {
  const subtotal = subtotalOf(o.items);
  const value = i.qty * i.unitPriceAed;
  return subtotal > 0 ? value - (Math.min(o.discountAed, subtotal) * value) / subtotal : 0;
};
const monthName = (key: string) => new Date(`${key}-01T00:00:00Z`).toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });
export { monthName };

/** What delivered orders brought in and cost. A perfume's row leaves out what was charged for delivery, which is no perfume's. */
export function salesBy(orders: OrderFull[], by: "month" | "perfume" | "channel"): SalesRow[] {
  const rows = new Map<string, SalesRow>();
  const add = (key: string, label: string, bottles: number, revenue: number, cost: number, unpriced: number) => {
    const r = rows.get(key) ?? { key, label, bottles: 0, revenue: 0, cost: 0, unpriced: 0, profit: 0 };
    r.bottles += bottles;
    r.revenue += revenue;
    r.cost += cost;
    r.unpriced = Math.max(r.unpriced, unpriced);
    r.profit = r.revenue - r.cost;
    rows.set(key, r);
  };
  for (const o of orders.filter(isSale)) {
    if (by === "perfume") {
      for (const i of o.items) add(priceId(i.perfumeKind, i.perfumeId, i.volumeMl), perfumeSize(i), i.qty, lineRevenue(o, i), sum(i.moves.map((m) => m.units * m.unitCostAed)), Math.max(0, ...i.moves.map((m) => m.unpriced)));
      continue;
    }
    const t = orderTotals(o);
    const key = by === "month" ? o.deliveredOn!.slice(0, 7) : o.channel;
    add(key, by === "month" ? monthName(key) : CHANNELS[o.channel], t.bottles, t.total - o.vatAed, t.cost ?? 0, t.unpriced);
  }
  return [...rows.values()].sort((a, b) => (by === "month" ? b.key.localeCompare(a.key) : b.profit - a.profit));
}

/** "30 Dec", with its year once that is not plain. */
export function dayName(date: string, today = houseToday()) {
  const at = Date.parse(date);
  if (Number.isNaN(at)) return date;
  const far = Math.abs(at - Date.parse(today)) > 300 * 86_400_000;
  return new Date(at).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC", ...(far && { year: "numeric" }) });
}
export const STATUSES = { open: "Open", delivered: "Delivered", cancelled: "Cancelled" } as const satisfies Record<Order["status"], string>;
export const orderedOf = (o: OrderFull) => o.items.map((i) => `${perfumeSize(i)} × ${i.qty}`).join(", ");
/** Delivered or still to be, and not paid. */
export const isUnpaid = (o: OrderFull) => o.status !== "cancelled" && !o.paidOn;
/** Every size a perfume is known in: priced, or made before. */
export function sizesOf(kind: PerfumeKind, id: string, prices: Record<string, number>, lots: { perfumeKind: PerfumeKind; perfumeId: string; volumeMl: number }[]): number[] {
  const start = `${kind}:${id}:`;
  const priced = Object.keys(prices).filter((k) => k.startsWith(start)).map((k) => Number(k.slice(start.length)));
  const made = lots.filter((l) => l.perfumeKind === kind && l.perfumeId === id).map((l) => l.volumeMl);
  return [...new Set([...priced, ...made])].sort((a, b) => a - b);
}
