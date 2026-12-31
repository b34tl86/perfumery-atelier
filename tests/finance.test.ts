import assert from "node:assert/strict";
import test from "node:test";
import type { Expense, Ingredient, InspiredOil } from "../src/db/schema";
import type { Lot } from "../src/lib/bottleLots";
import { byCategory, lotReturn, moneyBack, monthlyProfit, returnByPerfume, shelfValue } from "../src/lib/finance";
import type { OrderFull } from "../src/lib/orders";
import type { Bottle } from "../src/lib/dilutionBottles";

/* Every figure on Finance, by hand. */
const spent = (category: Expense["category"], amountAed: number, date = "2026-12-10") => ({ category, amountAed, date }) as Expense;
const move = (units: number, over = {}) => ({ id: "m", lotKind: "batch", lotId: "b1", reason: "order", units, orderItemId: "i1", unitCostAed: 60, unpriced: 0, date: "2026-12-10", ...over });
const order = (qty: number, price: number, over: Partial<OrderFull> = {}, moves = [move(qty)]) =>
  ({ id: "o", channel: "direct", status: "delivered", deliveredOn: "2026-12-12", paidOn: "2026-12-12", refundedOn: null, discountAed: 0, shippingAed: 0, vatAed: 0,
    items: [{ id: "i1", perfumeKind: "formula", perfumeId: "f1", label: "Fougère", volumeMl: 50, qty, unitPriceAed: price, moves }], ...over }) as unknown as OrderFull;
const lot = (over: Partial<Lot> = {}) => ({ kind: "batch", id: "b1", perfumeKind: "formula", perfumeId: "f1", name: "Fougère Study", volumeMl: 50, made: 10, left: 6, soldBefore: 0, unitCostAed: 60, unpriced: 0, ...over }) as Lot;
const near = (a: number | null, b: number) => assert.ok(a !== null && Math.abs(a - b) < 1e-9, `${a} is ${b}`);

test("1,000 spent and 400 collected is 40% back with 600 to go", () => {
  assert.deepEqual(moneyBack([spent("materials", 700), spent("equipment", 300)], [order(2, 200)]), { spent: 1000, collected: 400, percent: 40, toGo: 600 });
});
test("nothing spent gives no percentage, and collected above spent gives 0 to go", () => {
  assert.deepEqual(moneyBack([], [order(1, 200)]), { spent: 0, collected: 200, percent: null, toGo: 0 });
  assert.equal(moneyBack([spent("other", 100)], [order(1, 200)]).toGo, 0);
});
test("a paid order that was cancelled and refunded collects nothing, and one not refunded still counts", () => {
  const cancelled = { status: "cancelled", deliveredOn: null } as const;
  assert.equal(moneyBack([], [order(1, 200, { ...cancelled, refundedOn: "2026-12-20" }, [])]).collected, 0);
  assert.equal(moneyBack([], [order(1, 200, cancelled, [])]).collected, 200);
  assert.equal(moneyBack([], [order(1, 200, { paidOn: null })]).collected, 0);
});

test("revenue 470, cost 120 and 50 of marketing is 350 gross and 300 net", () => {
  const [m] = monthlyProfit([spent("marketing", 50)], [order(2, 250, { discountAed: 50, shippingAed: 20 })]);
  assert.deepEqual({ ...m, marginPct: Math.round(m.marginPct! * 10) / 10 }, { month: "2026-12", revenue: 470, cogs: 120, unpriced: 0, gross: 350, marginPct: 74.5, running: 50, net: 300 });
});
test("materials, packaging and equipment are not taken from monthly profit", () => {
  const all = (["materials", "packaging", "equipment"] as const).map((c) => spent(c, 500));
  assert.equal(monthlyProfit(all, [order(1, 200)])[0].net, 140);
  assert.deepEqual(monthlyProfit(all, []), [], "nor do they make a month of their own");
  assert.equal(monthlyProfit((["shipping_customs", "marketing", "payment_fees", "other"] as const).map((c) => spent(c, 10)), [])[0].running, 40);
});
test("a month with only expenses is a loss, newest month first", () => {
  const rows = monthlyProfit([spent("other", 200, "2026-10-03")], [order(1, 200)]);
  assert.deepEqual(rows.map((r) => r.month), ["2026-12", "2026-10"]);
  assert.deepEqual(rows[1], { month: "2026-10", revenue: 0, cogs: 0, unpriced: 0, gross: 0, marginPct: null, running: 200, net: -200 });
});
test("categories are totalled, largest first", () => {
  assert.deepEqual(byCategory([spent("other", 5), spent("materials", 10), spent("other", 20)]), [{ category: "other", total: 25 }, { category: "materials", total: 10 }]);
});

const material = (over = {}) => ({ id: "m1", stockG: 0, pricePerG: 2, deletedAt: null, ...over }) as Ingredient;
const oil = (over = {}) => ({ id: "o1", price: 100, quantity: 100, usedQuantity: 40, concentrateOnly: false, deletedAt: null, ...over }) as InspiredOil;
const shelf = (over: Partial<Parameters<typeof shelfValue>[0]> = {}) => shelfValue({ ingredients: [], bottles: [], oils: [], lots: [], ...over });

test("10 g at 10% counts 1 g of material", () => {
  const bottles = [{ ingredientId: "m1", percent: 10, stockG: 10 }] as Bottle[];
  near(shelf({ ingredients: [material({ stockG: 5 })], bottles }).materials, 12);
  assert.equal(shelf({ ingredients: [material({ stockG: 5, deletedAt: new Date() })], bottles }).materials, 0, "deleted ones are not on the shelf");
});
test("an oil already in batch bottles is not on the shelf twice", () => {
  assert.equal(shelf({ oils: [oil()] }).oils, 60);
  assert.equal(shelf({ oils: [oil({ id: "batch-b1" })] }).oils, 0);
  assert.equal(shelf({ oils: [oil({ id: "batch-b1", concentrateOnly: true })] }).oils, 60);
  assert.equal(shelf({ oils: [oil({ quantity: 0 }), oil({ deletedAt: new Date() })] }).oils, 0);
});
test("the shelf adds up, and an unpriced material marks its value", () => {
  const all = shelf({ ingredients: [material({ stockG: 5 }), material({ id: "m2", stockG: 1, pricePerG: 0 }), material({ id: "m3", stockG: 0, pricePerG: 0 })], oils: [oil()], lots: [lot(), lot({ left: 0, unpriced: 2 })] });
  assert.equal(all.finished, 360);
  assert.equal(all.total, 10 + 60 + 360);
  assert.deepEqual(all.unpriced, { materials: 1, oils: 0, finished: 0 });
});

test("a batch of 10 costing 60 each with 4 sold at 230 has 1.53× return", () => {
  const back = lotReturn(lot(), [order(4, 230)]);
  assert.equal(back.sold, 4);
  near(back.revenue, 920);
  near(back.roi, 920 / 600);
});
test("only delivered bottles of that batch bring something back, less their share of the discount", () => {
  const mixed = order(4, 100, { discountAed: 40 }, [move(1), move(3, { lotId: "b2" })]);
  near(lotReturn(lot(), [mixed]).revenue, 90);
  assert.deepEqual(lotReturn(lot(), [order(4, 100, { status: "open", deliveredOn: null })]), { sold: 0, revenue: 0, roi: null });
  assert.equal(lotReturn(lot({ unitCostAed: 0 }), [order(4, 100)]).roi, null);
  assert.equal(lotReturn(lot({ kind: "oil_run" }), [order(4, 100)]).sold, 0, "a run with the same id is another lot");
});
test("bottles sold before Atelier count as sold, but not as a cost that brought nothing back", () => {
  const old = lot({ soldBefore: 6, left: 2 });
  assert.equal(lotReturn(old, [order(2, 230)]).sold, 8);
  near(lotReturn(old, [order(2, 230)]).roi, 460 / 240);
  assert.deepEqual(lotReturn(old, []), { sold: 6, revenue: 0, roi: null });
  const [row] = returnByPerfume([order(2, 230)], [old]);
  assert.deepEqual([row.made, row.sold], [10, 8]);
  near(row.roi, 460 / 240);
});
test("an order filled from another perfume's batch counts for the batch it came from", () => {
  const rows = returnByPerfume([order(2, 230)], [lot({ perfumeId: "f2", name: "Other" })]);
  const [ordered, filled] = [rows.find((r) => r.key.includes("f1"))!, rows.find((r) => r.key.includes("f2"))!];
  assert.equal(ordered.roi, null);
  near(filled.roi, 460 / 600);
});
test("a perfume's return is on everything made of it, and one not sold yet is listed too", () => {
  const rows = returnByPerfume([order(4, 230)], [lot(), lot({ id: "b2", made: 5, left: 5 }), lot({ id: "r1", kind: "oil_run", perfumeKind: "oil", perfumeId: "x", name: "Elysium", made: 3, left: 3 })]);
  assert.deepEqual(rows.map((r) => [r.label, r.source, r.made, r.bottles, r.left, r.profit]), [["Fougère, 50 ml", "formula", 15, 4, 11, 680], ["Elysium, 50 ml", "oil", 3, 0, 3, 0]]);
  near(rows[0].roi, 920 / 900);
  assert.equal(rows[1].roi, null);
});
