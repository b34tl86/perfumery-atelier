import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import React from "react";
import { renderToStaticMarkup as drawBare } from "react-dom/server";
import type { Expense } from "../src/db/schema";
import type { Lot } from "../src/lib/bottleLots";
import type { Permissions } from "../src/lib/permissions";
import type { OrderFull } from "../src/lib/orders";

/* What the owner sees on Finance, and what somebody with less may do there. */
const stub = (name: string, exports: object) => {
  const file = require.resolve(name);
  require.cache[file] = { id: file, filename: file, loaded: true, exports } as NodeJS.Module;
};
stub("next/navigation", { usePathname: () => "/", useRouter: () => ({ push() {}, refresh() {} }), unstable_rethrow() {} });
stub("../src/app/actions/finance", {});
/* eslint-disable @typescript-eslint/no-require-imports */
const { FinanceClient, EXPENSE_COLUMNS, datesOf } = require("../src/components/FinanceClient") as typeof import("../src/components/FinanceClient");
const { Sidebar } = require("../src/components/Sidebar") as typeof import("../src/components/Sidebar");
const { BenchPrefsProvider } = require("../src/components/bench-prefs") as typeof import("../src/components/bench-prefs");
const { DEFAULT_BENCH_PREFS } = require("../src/lib/benchPrefs") as typeof import("../src/lib/benchPrefs");
const { ALL_FULL, parsePermissions } = require("../src/lib/permissions") as typeof import("../src/lib/permissions");
const { hasMoney } = require("../src/lib/currency") as typeof import("../src/lib/currency");
const { toCsv } = require("../src/lib/export") as typeof import("../src/lib/export");

const h = React.createElement;
/** Drawn for somebody with these permissions; everything, unless said otherwise. */
const as = (permissions: Permissions, node: React.ReactNode) => drawBare(h(BenchPrefsProvider, { value: DEFAULT_BENCH_PREFS, permissions, children: node }));
const renderToStaticMarkup = (node: React.ReactNode) => as(ALL_FULL, node);
const at = new Date("2026-12-30T00:00:00Z");
const spent = (over: Partial<Expense> = {}): Expense => ({ id: "e1", date: "2026-12-29", category: "marketing", vendor: "Instagram", amount: 200, currency: "AED", amountAed: 200, vatAed: 0, refType: null, refId: null, notes: "Holiday advert", createdAt: at, updatedAt: at, ...over });
const sale = { id: "o1", number: 7, date: "2026-12-20", customerId: null, channel: "instagram", status: "delivered", deliveredOn: "2026-12-21", paidOn: "2026-12-21", paymentMethod: "Cash", refundedOn: null, discountAed: 0, shippingAed: 0, vatAed: 0, notes: null, createdAt: at, updatedAt: at, customer: null,
  items: [{ id: "i1", orderId: "o1", position: 0, perfumeKind: "formula", perfumeId: "f1", label: "Fougère Study", volumeMl: 50, qty: 4, unitPriceAed: 230, moves: [{ id: "m", lotKind: "batch", lotId: "b1", reason: "order", units: 4, orderItemId: "i1", unitCostAed: 60, unpriced: 0, date: "2026-12-20", note: null, createdAt: at }] }] } as OrderFull;
const lot = { kind: "batch", id: "b1", code: "LOT-1", perfumeKind: "formula", perfumeId: "f1", name: "Fougère Study", volumeMl: 50, made: 10, left: 6, soldBefore: 0, readyOn: null, unitCostAed: 60, unpriced: 0 } as Lot;
const NONE = { materials: 0, oils: 0, finished: 0 };
const page = (over: Partial<Parameters<typeof FinanceClient>[0]> = {}) => renderToStaticMarkup(h(FinanceClient, { expenses: [], orders: [], lots: [], shelf: { ...NONE, total: 0, unpriced: NONE }, ...over }));
const words = (html: string) => html.replace(/<!-- -->/g, "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
const full = () => page({ expenses: [spent(), spent({ id: "e2", date: "2026-12-12", category: "equipment", vendor: "Scale shop", notes: null, amount: 500, currency: "USD", amountAed: 1836.25 })], orders: [sale], lots: [lot], shelf: { materials: 2140, oils: 380, finished: 360, total: 2880, unpriced: { ...NONE, materials: 2 } } });

test("with nothing yet the page says so, and never shows a figure that is none", () => {
  const text = words(page());
  assert.match(text, /Add what you already spent/);
  assert.doesNotMatch(text, /NaN|Infinity|undefined|%/);
  assert.match(text, /No delivered orders or running costs yet\./);
  assert.match(text, /No expenses yet\./);
  assert.doesNotMatch(words(full()), /Add what you already spent/);
});

test("money back, the shelf and the months say what was spent, came back and is left", () => {
  const text = words(full());
  assert.match(text, /Spent AED 2,036\.25 Collected AED 920\.00 Still to go AED 1,116\.25 45\.2%/);
  assert.match(text, /≥ AED 2,140\.00/, "materials without a price");
  assert.match(text, /December 2026 AED 920\.00 AED 240\.00 AED 680\.00 73\.9% AED 200\.00 AED 480\.00/);
  assert.match(text, /Fougère Study, 50 ml In-house formula 10 4 AED 680\.00 1\.53×/);
  assert.match(text, /Instagram 4 AED 920\.00 AED 680\.00/);
  assert.match(text, /Scale shop 12 Dec Equipment USD 500\.00 AED 1,836\.25/);
  assert.match(text, /2 expenses, AED 2,036\.25/);
});

test("the tables of Finance are made like the other lists: sorted by their headings, a name over a small line", () => {
  const html = full();
  const heads = [...html.matchAll(/<thead>.*?<\/thead>/g)];
  assert.equal(heads.length, 4);
  for (const [head] of heads) assert.match(head, /aria-sort="(ascending|descending)"/);
  for (const [body] of html.matchAll(/<tbody>.*?<\/tbody>/g)) assert.match(body, /text-\[14\.5px\]/);
});

test("more collected than spent is said as such", () => {
  const text = words(page({ expenses: [spent()], orders: [sale] }));
  assert.match(text, /Ahead by AED 720\.00 460\.0%/);
});

test("every figure can be hidden in privacy mode", () => {
  const html = full();
  const loose = [...html.replace(/<!-- -->/g, "").matchAll(/<([a-z]+)([^>]*)>([^<]*(?:\d%|\d×)[^<]*)</g)].filter((m) => !m[2].includes("data-money"));
  assert.deepEqual(loose.map((m) => m[3]), []);
  assert.ok(hasMoney("USD 500.00"));
  assert.match(html, /\[\.privacy-mode_&amp;\]:invisible/, "the bar gives the share away too");
});

test("the expenses file has the typed amount and the AED one", () => {
  assert.deepEqual(EXPENSE_COLUMNS.map((c) => c.header), ["Date", "Category", "Vendor", "Amount", "Currency", "Amount (AED)", "Notes"]);
  assert.match(toCsv([spent({ amount: 10, currency: "USD", amountAed: 36.725 })], EXPENSE_COLUMNS), /2026-12-29,Marketing,Instagram,10,USD,36\.725,Holiday advert/);
});

test("dates can be this month, last month, this year or any two days", () => {
  assert.deepEqual(datesOf("month", "2027-01-15"), ["2027-01-01", "2027-01-31"]);
  assert.deepEqual(datesOf("last", "2027-01-15"), ["2026-12-01", "2026-12-31"]);
  assert.deepEqual(datesOf("year", "2027-01-15"), ["2027-01-01", "2027-12-31"]);
  assert.deepEqual(datesOf("all", "2027-01-15"), ["", ""]);
});

test("Finance is offered to who may open it, and changed by who may do so", () => {
  const menu = (saved: object) => as(parsePermissions(saved), h(Sidebar, { counts: { materials: 0, accords: 0, formulas: 0, inspiredOils: 0, toBuy: 0 }, user: "A", note: null }));
  assert.match(words(menu({ orders: "view", finance: "view" })), /Sell Orders Finance/);
  assert.doesNotMatch(menu({ orders: "full" }), /finance/i);
  assert.match(readFileSync("src/components/PaletteProvider.tsx", "utf8"), /label: "Finance"[^}]*module: "finance"/);
  const seen = (level: string, expenses = [spent()]) => words(as(parsePermissions({ finance: level }), h(FinanceClient, { expenses, orders: [], lots: [], shelf: { ...NONE, total: 0, unpriced: NONE } })));
  assert.doesNotMatch(seen("view"), /Add expense| Edit |Delete expense/);
  assert.doesNotMatch(seen("view", []), /Add what you already spent|Press Add expense/);
  assert.match(seen("edit"), /Add expense[\s\S]* Edit /);
  assert.doesNotMatch(seen("edit"), /Delete expense/);
  assert.match(seen("full"), /Delete expense/);
});
