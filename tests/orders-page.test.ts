import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import React from "react";
import { renderToStaticMarkup as drawBare } from "react-dom/server";
import type { Lot } from "../src/lib/bottleLots";
import type { Permissions } from "../src/lib/permissions";
import type { OrderRow } from "../src/lib/orderStore";

/* What the owner sees on Orders, and what somebody with less may do there. */
const stub = (name: string, exports: object) => {
  const file = require.resolve(name);
  require.cache[file] = { id: file, filename: file, loaded: true, exports } as NodeJS.Module;
};
stub("next/navigation", { usePathname: () => "/", useRouter: () => ({ push() {}, refresh() {} }), unstable_rethrow() {} });
stub("../src/app/actions/orders", {});
stub("../src/app/actions/index", {});
/* eslint-disable @typescript-eslint/no-require-imports */
const { OrdersClient } = require("../src/components/OrdersClient") as typeof import("../src/components/OrdersClient");
const { OrderView } = require("../src/components/OrderWindow") as typeof import("../src/components/OrderWindow");
const { BottleStock } = require("../src/components/BottleStock") as typeof import("../src/components/BottleStock");
const { PriceList } = require("../src/components/PriceList") as typeof import("../src/components/PriceList");
const { SalesSummary } = require("../src/components/SalesSummary") as typeof import("../src/components/SalesSummary");
const { CustomersPanel } = require("../src/components/CustomersPanel") as typeof import("../src/components/CustomersPanel");
const { CustomerOrders } = require("../src/components/CustomerOrders") as typeof import("../src/components/CustomerOrders");
const { Sidebar } = require("../src/components/Sidebar") as typeof import("../src/components/Sidebar");
const { BenchPrefsProvider } = require("../src/components/bench-prefs") as typeof import("../src/components/bench-prefs");
const { DEFAULT_BENCH_PREFS } = require("../src/lib/benchPrefs") as typeof import("../src/lib/benchPrefs");
const { ALL_FULL, parsePermissions } = require("../src/lib/permissions") as typeof import("../src/lib/permissions");
const { hasMoney } = require("../src/lib/currency") as typeof import("../src/lib/currency");

const h = React.createElement;
/** Drawn for somebody with these permissions; everything, unless said otherwise. */
const as = (permissions: Permissions, node: React.ReactNode) => drawBare(h(BenchPrefsProvider, { value: DEFAULT_BENCH_PREFS, permissions, children: node }));
const renderToStaticMarkup = (node: React.ReactNode) => as(ALL_FULL, node);
const at = new Date("2026-12-30T00:00:00Z");
const person = { id: "c", name: "Noura", phone: "050 111", email: null, address: null, notes: null, createdAt: at };
const move = (units: number, over = {}) => ({ id: `m${units}`, lotKind: "batch" as const, lotId: "b1", reason: "order" as const, units, orderItemId: "i1", unitCostAed: 60, unpriced: 0, date: "2026-12-30", note: null, createdAt: at, ...over });
const order = (over: Partial<OrderRow> = {}, moves = [] as ReturnType<typeof move>[]): OrderRow => ({
  id: "o1", number: 7, date: "2026-12-30", customerId: "c", channel: "instagram", status: "open", deliveredOn: null, paidOn: null, paymentMethod: null, refundedOn: null, discountAed: 50, shippingAed: 20, vatAed: 0,
  notes: null, createdAt: at, updatedAt: at, rev: "1", customer: person,
  items: [{ id: "i1", orderId: "o1", position: 0, perfumeKind: "formula", perfumeId: "f1", label: "Fougère Study", volumeMl: 50, qty: 2, unitPriceAed: 250, moves }],
  ...over,
});
const lot = (over: Partial<Lot> = {}): Lot => ({ kind: "batch", id: "b1", code: "LOT-1001", date: "2026-12-01", perfumeKind: "formula", perfumeId: "f1", name: "Fougère Study", volumeMl: 50, made: 12, left: 4, soldBefore: 0, readyOn: null, unitCostAed: 60, unpriced: 0, ...over });
const words = (html: string) => html.replace(/<!-- -->/g, "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
const page = (orders: OrderRow[]) => words(renderToStaticMarkup(h(OrdersClient, { orders, lots: [lot()], perfumes: [], customers: [person], otherMoves: [], prices: {} })));
const view = (o: OrderRow, lots = [lot()]) => words(renderToStaticMarkup(h(OrderView, { order: o, lots, today: "2026-12-31", onEdit() {}, onClose() {} })));

test("the list has its four filters and opens on what is still open", () => {
  const text = page([order(), order({ id: "o2", number: 6, status: "delivered", deliveredOn: "2026-12-29", customer: null, customerId: null })]);
  for (const filter of [/Open 1/, /Delivered 1/, /Cancelled 0/, /All 2/]) assert.match(text, filter);
  assert.match(text, /#0007/);
  assert.doesNotMatch(text, /#0006/);
  assert.match(text, /0 of 2 connected/);
  assert.match(text, /Unpaid/);
  assert.ok(hasMoney("AED 470.00") && text.includes("AED 470.00"));
});

test("an order that misses bottles shows no profit and cannot be delivered", () => {
  const o = order({}, [move(1)]);
  assert.match(view(o), /1 of 2 bottles connected/);
  assert.match(view(o), /Connect all bottles first/);
  const html = renderToStaticMarkup(h(OrderView, { order: o, lots: [lot()], today: "2026-12-31", onEdit() {}, onClose() {} }));
  assert.match(html, /<button[^>]*disabled=""[^>]*>(?:<[^>]+>)*Mark delivered/);
});

test("profit is what is left after the bottles, and says when a price is missing", () => {
  assert.match(view(order({}, [move(2)])), /Profit AED 350\.00/);
  assert.match(view(order({}, [move(2, { unpriced: 1 })])), /Profit ≤ AED 350\.00/);
});

test("a lot that is still macerating shows its ready date, and another size says so", () => {
  const text = view(order(), [lot(), lot({ id: "b2", code: "LOT-1003", volumeMl: 30, left: 6, readyOn: "2027-01-14" }), lot({ id: "b3", code: "LOT-0", left: 0 })]);
  assert.match(text, /LOT-1001, 50 ml 4 left, ready/);
  assert.match(text, /LOT-1003, 30 ml 6 left, another size, ready 14 Jan/);
  assert.doesNotMatch(text, /LOT-0,/);
  const young = lot({ id: "b4", code: "YOUNG", readyOn: "2027-02-10" });
  assert.match(view(order(), [young, lot()]), /LOT-1001[\s\S]*YOUNG/, "what is ready comes first");
});

test("a cancelled order offers nothing but its receipt, and a refund when it was paid", () => {
  const paid = view(order({ status: "cancelled", paidOn: "2026-12-30", paymentMethod: "Cash" }));
  assert.match(paid, /Record refund/);
  assert.doesNotMatch(paid, /Mark delivered|Mark unpaid|Cancel order|Connect \d/);
  assert.doesNotMatch(view(order({ status: "cancelled" })), /Record refund/);
});

test("bottles are listed by batch: sold, on orders, other and left", () => {
  const sold = order({ id: "o2", status: "delivered", deliveredOn: "2026-12-29" }, [move(6)]);
  const gift = { ...move(1), id: "g", reason: "gift" as const, orderItemId: null, note: "For a friend" };
  const text = words(renderToStaticMarkup(h(BottleStock, { lots: [lot(), lot({ id: "b9", code: "GONE-1", left: 0 })], orders: [order({}, [move(1)]), sold], otherMoves: [gift], today: "2026-12-31" })));
  assert.match(text, /Fougère Study LOT-1001 · 50 ml 12 6 1 1 4 Ready AED 240\.00/);
  assert.match(text, /18 Dec|30 Dec/);
  assert.match(text, /LOT-1001 · 50 ml 30 Dec Gift For a friend 1/);
  assert.doesNotMatch(text, /GONE-1/, "used-up batches wait behind All");
});

test("sales are by month and by perfume, from delivered orders only", () => {
  const text = words(renderToStaticMarkup(h(SalesSummary, { orders: [order(), order({ id: "o2", status: "delivered", deliveredOn: "2026-12-29" }, [move(2)])] })));
  assert.match(text, /December 2026 2 AED 470\.00 AED 120\.00 AED 350\.00/);
  assert.match(text, /Fougère Study, 50 ml 2 AED 450\.00 AED 120\.00 AED 330\.00/);
});

test("customers show how often they ordered, and a customer's page everything they bought", () => {
  const theirs = [order({ id: "o3", number: 9, status: "cancelled" }), order({ id: "o2", number: 8, status: "delivered", deliveredOn: "2026-12-29" }, [move(2)]), order()];
  const list = words(renderToStaticMarkup(h(CustomersPanel, { customers: [person, { ...person, id: "d", name: "Omar" }], orders: theirs, adding: false, onAdded() {} })));
  assert.match(list, /N Noura 050 111 2 30 Dec/, "a cancelled order is not counted");
  assert.match(list, /Omar/);
  const all = words(renderToStaticMarkup(h(CustomerOrders, { orders: theirs })));
  assert.match(all, /Cancelled/);
  assert.match(all, /#0009[\s\S]*#0008[\s\S]*#0007/);
  assert.match(all, /AED 470\.00 spent/i, "delivered orders only");
});

test("a customer's name is never in the tab's title", () => {
  const src = readFileSync("src/app/orders/customers/[id]/page.tsx", "utf8");
  assert.match(src, /title: "Customer — Atelier"/);
  assert.doesNotMatch(src, /generateMetadata/);
});

const menu = (saved: object) => as(parsePermissions(saved), h(Sidebar, { counts: { materials: 0, accords: 0, formulas: 0, inspiredOils: 0, toBuy: 0 }, user: "A", note: null }));
test("Orders is in the menu and the search only for somebody who may open it", () => {
  assert.match(menu({ orders: "view" }), /href="\/orders"/);
  assert.match(words(menu({ orders: "view" })), /Sell Orders System/);
  assert.doesNotMatch(menu({ finance: "full" }), /href="\/orders"/);
  assert.doesNotMatch(menu({}), /Sell/);
  assert.match(readFileSync("src/components/PaletteProvider.tsx", "utf8"), /label: "Orders"[^}]*module: "orders"/);
});

test("somebody who may only look at Orders is offered nothing that changes it", () => {
  const see = parsePermissions({ orders: "view" }), work = parsePermissions({ orders: "edit" });
  const list = (p: Permissions, startOpen?: string) => words(as(p, h(OrdersClient, { orders: [order()], lots: [lot()], perfumes: [], customers: [person], otherMoves: [], prices: {}, startOpen })));
  assert.doesNotMatch(list(see), /New order/);
  assert.doesNotMatch(list(see, "new"), /Save order/);
  assert.match(list(work), /New order/);
  const one = (p: Permissions, o = order({}, [move(1)])) => as(p, h(OrderView, { order: o, lots: [lot()], today: "2026-12-31", onEdit() {}, onClose() {} }));
  const buttons = (html: string) => [...html.matchAll(/<button[^>]*>([\s\S]*?)<\/button>/g)].map((m) => words(m[1]).trim());
  assert.deepEqual(buttons(one(see)), ["Print receipt", "Close"]);
  assert.deepEqual(buttons(one(work)), ["Take back", "Connect 1", "Mark delivered", "Mark paid", "Print receipt", "Edit", "Close"]);
  assert.ok(buttons(one(ALL_FULL)).includes("Cancel order"));
  const customers = (p: Permissions) => words(as(p, h(CustomersPanel, { customers: [person], orders: [], adding: false, onAdded() {} })));
  assert.doesNotMatch(customers(see), /Edit|Delete customer/);
  assert.match(customers(work), /Edit/);
  assert.doesNotMatch(customers(work), /Delete customer/);
  const prices = (p: Permissions) => as(p, h(PriceList, { perfumes: [{ kind: "formula" as const, id: "f1", name: "F", title: "F" }], lots: [lot()], prices: { "formula:f1:50": 250 }, adding: false, onAdded() {} }));
  assert.doesNotMatch(prices(see), /aria-label="Price of/);
  assert.match(prices(work), /aria-label="Price of/);
});

test("bottles are corrected by who may do so in Production or Inspired Oils", () => {
  const list = (saved: object) => words(as(parsePermissions({ orders: "full", ...saved }), h(BottleStock, { lots: [lot(), lot({ kind: "oil_run", id: "r1", code: "OIL-1" })], orders: [], otherMoves: [{ ...move(1), reason: "gift" as const }], today: "2026-12-31" })));
  const count = (saved: object, what: RegExp) => list(saved).match(what)?.length ?? 0;
  assert.deepEqual([count({}, / Edit /g), count({}, /Delete bottles/g), count({}, / Undo /g)], [0, 0, 2]);
  assert.deepEqual([count({ production: "edit" }, / Edit /g), count({ production: "edit" }, /Delete bottles/g)], [1, 0]);
  assert.deepEqual([count({ production: "full", oils: "full" }, / Edit /g), count({ oils: "full" }, /Delete bottles/g)], [2, 1]);
  assert.equal(count({ orders: "view" }, / Undo /g), 1, "the heading only");
});

test("every batch and bottling run can be corrected or deleted from the bottles list", () => {
  const html = renderToStaticMarkup(h(BottleStock, { lots: [lot(), lot({ kind: "oil_run", id: "r1", code: "OIL-1" })], orders: [], otherMoves: [], today: "2026-12-31" }));
  assert.match(html, /href="\/production\?edit=b1"/);
  assert.match(html, /<button[^>]*aria-label="Edit Fougère Study, OIL-1, \d+ ml"/);
  assert.equal(html.match(/>Delete bottles</g)?.length, 2);
});

test("the tables of Orders are made like the other lists: sorted by their headings, a name over a small line", () => {
  const customers = [person, { ...person, id: "d", name: "Omar" }];
  const sold = [order({ id: "o2", status: "delivered", deliveredOn: "2026-12-29" }, [move(2)])];
  const tables = {
    orders: h(CustomerOrders, { orders: sold }),
    bottles: h(BottleStock, { lots: [lot()], orders: [], otherMoves: [{ ...move(1), reason: "gift" as const }], today: "2026-12-31" }),
    customers: h(CustomersPanel, { customers, orders: sold, adding: false, onAdded() {} }),
    prices: h(PriceList, { perfumes: [{ kind: "formula" as const, id: "f1", name: "Fougère Study", title: "Fougère Study" }], lots: [lot()], prices: {}, adding: false, onAdded() {} }),
    sales: h(SalesSummary, { orders: sold }),
  };
  for (const [name, table] of Object.entries(tables)) {
    const html = renderToStaticMarkup(table);
    for (const [head] of html.matchAll(/<thead>.*?<\/thead>/g)) assert.match(head, /aria-sort="(ascending|descending)"/, name);
    for (const [body] of html.matchAll(/<tbody>.*?<\/tbody>/g)) assert.match(body, /text-\[14\.5px\]/, name);
  }
});
