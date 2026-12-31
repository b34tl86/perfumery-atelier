import { z } from "zod";
import type { Expense, Ingredient, InspiredOil } from "@/db/schema";
import type { Lot } from "./bottleLots";
import type { Bottle } from "./dilutionBottles";
import { CURRENCIES } from "./currency";
import { canBottle, remainingOilMl } from "./inspiredOilStock";
import { groupBy, isSale, lineRevenue, orderTotals, perfumeSize, priceId, salesBy, words, type OrderFull, type SalesRow } from "./orders";

/* What was spent, what came back and what is still on the shelf. Free of database and framework imports, for the screen, the server and the tests. */

export type Category = Expense["category"];
export const CATEGORIES = {
  materials: "Materials", packaging: "Packaging", shipping_customs: "Shipping and customs", marketing: "Marketing",
  equipment: "Equipment", payment_fees: "Payment fees", other: "Other",
} as const satisfies Record<Category, string>;

export const ExpenseInput = z
  .strictObject({
    id: z.string().max(100),
    isNew: z.boolean(),
    date: z.iso.date(),
    category: z.enum(Object.keys(CATEGORIES) as [Category, ...Category[]]),
    vendor: words(200),
    amount: z.number().positive().max(100_000_000),
    currency: z.enum(CURRENCIES.map((c) => c.code)),
    notes: words(2000),
  })
  // Made when the window opens, so the same expense sent again is known. Others are only the app's own, from a delivery.
  .refine((e) => !e.isNew || z.uuid().safeParse(e.id).success);

const sum = (all: number[]) => all.reduce((a, b) => a + b, 0);

/** Cash: everything spent against everything customers paid and were not given back. */
export function moneyBack(expenses: Expense[], orders: OrderFull[]): { spent: number; collected: number; /** Null when nothing was spent. */ percent: number | null; toGo: number } {
  const spent = sum(expenses.map((e) => e.amountAed));
  const collected = sum(orders.filter((o) => o.paidOn && !o.refundedOn).map((o) => orderTotals(o).total));
  return { spent, collected, percent: spent > 0 ? (collected / spent) * 100 : null, toGo: Math.max(0, spent - collected) };
}

/** Costs of the month. Materials and packaging are in the cost of each bottle already, and equipment is an investment. */
const RUNNING: ReadonlySet<Category> = new Set(["shipping_customs", "marketing", "payment_fees", "other"]);
export type MonthRow = { month: string; revenue: number; cogs: number; unpriced: number; gross: number; marginPct: number | null; running: number; net: number };

/** What delivered orders earned after the month's costs, newest first. */
export function monthlyProfit(expenses: Expense[], orders: OrderFull[]): MonthRow[] {
  const sales = new Map(salesBy(orders, "month").map((r) => [r.key, r]));
  const costs = groupBy(expenses.filter((e) => RUNNING.has(e.category)), (e) => e.date.slice(0, 7));
  return [...new Set([...sales.keys(), ...costs.keys()])].sort().reverse().map((month) => {
    const { revenue, cost: cogs, unpriced } = sales.get(month) ?? { revenue: 0, cost: 0, unpriced: 0 };
    const gross = revenue - cogs;
    const running = sum((costs.get(month) ?? []).map((e) => e.amountAed));
    return { month, revenue, cogs, unpriced, gross, marginPct: revenue > 0 ? (gross / revenue) * 100 : null, running, net: gross - running };
  });
}

export function byCategory(expenses: Expense[]): { category: Category; total: number }[] {
  return [...groupBy(expenses, (e) => e.category)].map(([category, all]) => ({ category, total: sum(all.map((e) => e.amountAed)) })).sort((a, b) => b.total - a.total);
}

type Shelf = { materials: number; oils: number; finished: number };
/** What the stock cost. `unpriced` counts what has no price, so that figure is at least what it says. */
export function shelfValue({ ingredients, bottles, oils, lots }: { ingredients: Ingredient[]; bottles: Bottle[]; oils: InspiredOil[]; lots: Lot[] }): Shelf & { total: number; unpriced: Shelf } {
  const diluted = groupBy(bottles, (b) => b.ingredientId);
  const materials = ingredients.filter((i) => !i.deletedAt).map((i) => ({ grams: i.stockG + sum((diluted.get(i.id) ?? []).map((b) => (b.stockG * b.percent) / 100)), price: i.pricePerG })).filter((m) => m.grams > 0);
  // A Production batch's oil is in its bottles already.
  const held = oils.filter((o) => !o.deletedAt && canBottle(o) && remainingOilMl(o) > 0);
  const finished = lots.filter((l) => l.left > 0);
  const value = {
    materials: sum(materials.map((m) => m.grams * m.price)),
    oils: sum(held.map((o) => (remainingOilMl(o) * o.price) / o.quantity)),
    finished: sum(finished.map((l) => l.left * l.unitCostAed)),
  };
  return {
    ...value,
    total: value.materials + value.oils + value.finished,
    unpriced: { materials: materials.filter((m) => !(m.price > 0)).length, oils: held.filter((o) => !(o.price > 0)).length, finished: finished.filter((l) => l.unpriced > 0).length },
  };
}

/**
 * What these batches sold. `roi` is what their delivered bottles brought in against what all their bottles cost:
 * 1 when that is earned back, null when nothing was delivered or there is no cost. Bottles sold before Atelier are
 * left out of it, because nobody knows what they brought in.
 */
function returnOf(lots: Lot[], orders: OrderFull[]): { sold: number; revenue: number; roi: number | null } {
  const ours = new Set(lots.map((l) => `${l.kind}:${l.id}`));
  let delivered = 0;
  let revenue = 0;
  for (const o of orders.filter(isSale))
    for (const i of o.items)
      for (const m of i.moves.filter((m) => ours.has(`${m.lotKind}:${m.lotId}`))) {
        delivered += m.units;
        revenue += (lineRevenue(o, i) * m.units) / i.qty;
      }
  const cost = sum(lots.map((l) => (l.made - l.soldBefore) * l.unitCostAed));
  return { sold: delivered + sum(lots.map((l) => l.soldBefore)), revenue, roi: delivered > 0 && cost > 0 ? revenue / cost : null };
}

export type ReturnRow = SalesRow & { source: Lot["perfumeKind"]; made: number; /** Those sold before Atelier too, which are not in `bottles`. */ sold: number; left: number; roi: number | null };
/** Every perfume and size that was made or sold, best earner first. The return is that of the batches it was made in. */
export function returnByPerfume(orders: OrderFull[], lots: Lot[]): ReturnRow[] {
  const made = groupBy(lots, (l) => priceId(l.perfumeKind, l.perfumeId, l.volumeMl));
  const sold = new Map(salesBy(orders, "perfume").map((r) => [r.key, r]));
  return [...new Set([...sold.keys(), ...made.keys()])]
    .map((key) => {
      const of = made.get(key) ?? [];
      const row = sold.get(key) ?? { key, label: perfumeSize({ label: of[0].name, volumeMl: of[0].volumeMl }), bottles: 0, revenue: 0, cost: 0, unpriced: 0, profit: 0 };
      return {
        ...row,
        unpriced: Math.max(row.unpriced, ...of.map((l) => l.unpriced)),
        source: key.startsWith("oil:") ? ("oil" as const) : ("formula" as const),
        made: sum(of.map((l) => l.made)),
        left: sum(of.map((l) => l.left)),
        sold: row.bottles + sum(of.map((l) => l.soldBefore)),
        roi: returnOf(of, orders).roi,
      };
    })
    .sort((a, b) => b.profit - a.profit);
}

/** What was sold of one batch or bottling run, and what it brought in against what it cost. */
export const lotReturn = (lot: Lot, orders: OrderFull[]) => returnOf([lot], orders);

export type LotReturns = Record<string, Pick<Lot, "made" | "left" | "unpriced"> & { sold: number; roi: number | null }>;
/** Every batch's and run's own return, by its id. */
export const lotReturns = (lots: Lot[], orders: OrderFull[]): LotReturns =>
  Object.fromEntries(lots.map((l) => { const { sold, roi } = lotReturn(l, orders); return [l.id, { made: l.made, left: l.left, unpriced: l.unpriced, sold, roi }]; }));
