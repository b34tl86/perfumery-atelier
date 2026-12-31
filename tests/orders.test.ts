import assert from "node:assert/strict";
import test from "node:test";
import { OrderInput, orderNumber, orderTotals, priceId, salesBy, type OrderFull } from "../src/lib/orders";

const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const item = (over: object = {}) => ({ id: "i1", orderId: "o", position: 0, perfumeKind: "formula", perfumeId: "f1", label: "Fougère", volumeMl: 50, qty: 2, unitPriceAed: 250, moves: [{ units: 2, unitCostAed: 60, unpriced: 0 }], ...over });
const order = (over: object = {}) =>
  ({ id: "o", number: 7, date: "2026-12-20", status: "delivered", deliveredOn: "2026-12-30", paidOn: null, refundedOn: null, channel: "instagram", discountAed: 50, shippingAed: 20, vatAed: 0, customer: null, items: [item()], ...over }) as unknown as OrderFull;

test("an order of 2 × 250 with 50 off and 20 delivery totals 470, and earns 350 at 60 each", () => {
  const t = orderTotals(order());
  assert.deepEqual([t.subtotal, t.discount, t.shipping, t.total, t.cost, t.profit, t.bottles, t.connected], [500, 50, 20, 470, 120, 350, 2, 2]);
});

test("profit is unknown until every bottle is connected", () => {
  const t = orderTotals(order({ items: [item({ moves: [{ units: 1, unitCostAed: 60, unpriced: 0 }] })] }));
  assert.deepEqual([t.cost, t.profit, t.connected, t.total], [null, null, 1, 470]);
});

test("a cost with something unpriced says so", () => {
  assert.equal(orderTotals(order({ items: [item({ moves: [{ units: 2, unitCostAed: 60, unpriced: 3 }] })] })).unpriced, 3);
});

const input = (over: object = {}) => ({
  id: uuid(1), rev: null, date: "2026-12-30", customerId: null, channel: "direct", discountAed: 0, shippingAed: 0, notes: " ",
  items: [{ id: uuid(2), perfumeKind: "formula", perfumeId: "f1", volumeMl: 50, qty: 2, unitPriceAed: 250 }], ...over,
});
const line = (over: object) => input({ items: [{ ...input().items[0], ...over }] });

test("an order that makes no sense is refused", () => {
  const read = OrderInput.safeParse(input());
  assert.ok(read.success && read.data.notes === null, "a blank note is none");
  assert.ok(OrderInput.safeParse(input({ discountAed: 500 })).success, "free is allowed");
  for (const [why, bad] of Object.entries({
    "a discount above the subtotal": input({ discountAed: 500.5 }), "no items": input({ items: [] }), "qty 0": line({ qty: 0 }), "half a bottle": line({ qty: 1.5 }),
    "a price below 0": line({ unitPriceAed: -1 }), "no size": line({ volumeMl: 0 }), "no date": input({ date: "soon" }), "an unknown channel": input({ channel: "shop" }), "delivery below 0": input({ shippingAed: -1 }),
    "the same line twice": input({ items: [input().items[0], input().items[0]] }), NaN: line({ unitPriceAed: Number.NaN }),
  })) assert.equal(OrderInput.safeParse(bad).success, false, why);
});

test("an open, cancelled or undelivered order is not a sale", () => {
  assert.deepEqual(salesBy([order({ status: "open", deliveredOn: null }), order({ status: "cancelled" })], "month"), []);
});

test("sales by month count delivery, newest first, in the month they were delivered", () => {
  const rows = salesBy([order(), order({ deliveredOn: "2026-11-02", discountAed: 0, shippingAed: 0 }), order({ deliveredOn: "2026-12-01" })], "month");
  assert.deepEqual(rows.map((r) => [r.key, r.label, r.bottles, r.revenue, r.cost, r.profit]), [["2026-12", "December 2026", 4, 940, 240, 700], ["2026-11", "November 2026", 2, 500, 120, 380]]);
});

test("perfume rows share the discount by value, and leave the delivery charge out", () => {
  const two = order({ discountAed: 40, items: [item({ qty: 1, unitPriceAed: 300, moves: [{ units: 1, unitCostAed: 60, unpriced: 0 }] }), item({ id: "i2", perfumeId: "f2", label: "Rose", qty: 1, unitPriceAed: 100, moves: [{ units: 1, unitCostAed: 10, unpriced: 1 }] })] });
  assert.deepEqual(salesBy([two], "perfume").map((r) => [r.label, r.revenue, r.cost, r.profit, r.unpriced]), [["Fougère, 50 ml", 270, 60, 210, 0], ["Rose, 50 ml", 90, 10, 80, 1]]);
});

test("a free order divides nothing by zero", () => {
  const free = order({ discountAed: 0, shippingAed: 0, items: [item({ unitPriceAed: 0 })] });
  assert.deepEqual(salesBy([free], "perfume").map((r) => [r.revenue, r.profit]), [[0, -120]]);
});

test("channels are named, the most profitable first", () => {
  assert.deepEqual(salesBy([order({ channel: "direct", discountAed: 400 }), order()], "channel").map((r) => r.label), ["Instagram", "Direct"]);
});

test("numbers and prices have one way to be written", () => {
  assert.deepEqual([orderNumber(7), orderNumber(12345)], ["#0007", "#12345"]);
  assert.equal(priceId("oil", "o1", 50), "oil:o1:50");
});
