import assert from "node:assert/strict";
import test, { beforeEach } from "node:test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { db, id, reset, sent } from "./order-stand-in";
import type { Ingredient } from "../src/db/schema";

/* A delivery can be logged as what was spent, once, and goes from the log when it is undone. */
const stub = (name: string, exports: object) => {
  const file = require.resolve(name);
  require.cache[file] = { id: file, filename: file, loaded: true, exports } as NodeJS.Module;
};
stub("../src/lib/auth", { requireAccess: async () => ({}) });
stub("../src/app/actions/index", {});
stub("../src/components/Modal", { Modal: ({ children }: { children: React.ReactNode }) => children });
/* eslint-disable @typescript-eslint/no-require-imports */
const { logDelivery } = require("../src/app/actions/finance") as typeof import("../src/app/actions/finance");
const { ReceiveWindow, ExpenseChoice } = require("../src/components/ReceiveWindow") as typeof import("../src/components/ReceiveWindow");
const { BenchPrefsProvider } = require("../src/components/bench-prefs") as typeof import("../src/components/bench-prefs");
const { DEFAULT_BENCH_PREFS } = require("../src/lib/benchPrefs") as typeof import("../src/lib/benchPrefs");
const { parsePermissions } = require("../src/lib/permissions") as typeof import("../src/lib/permissions");

const T = id(3);
beforeEach(() => {
  reset();
  arrived();
});
const arrived = (over = {}, delivery = {}) => {
  db.stock_transactions = [{ id: T, ingredient_id: "m", type: "delivery", delta_g: 40, balance_after_g: 40, delivery: { paid: 120, supplier: "Pell Wall", lot: null, expiry: null, ...delivery }, created_at: "2026-12-31 10:00:00+00", ...over }];
  db.ingredients = [{ id: "m", name: "Iso E Super" }];
};
const refused = async (input: Parameters<typeof logDelivery>[0], words: RegExp) => {
  const res = await logDelivery(input);
  assert.ok(!res.ok && words.test(res.error), JSON.stringify(res));
  assert.equal(sent.batches.length, 0);
};

test("a delivery of 120 with 30 shipping makes two expenses", async () => {
  assert.deepEqual(await logDelivery({ transactionId: T, shippingAed: 30 }), { ok: true });
  const [hold, check, add] = sent.batches[0];
  assert.match(hold.query, /"stock_transactions"[\s\S]*for update$/, "an undo at the same moment waits");
  assert.match(check.query, /1 \/ [\s\S]*undone/);
  assert.match(add.query, /^insert into "expenses"[\s\S]*on conflict do nothing$/);
  const values = add.params.map(String);
  for (const v of [`delivery-${T}`, "materials", "120", `delivery-${T}-shipping`, "shipping_customs", "30", "delivery", T, "Pell Wall", "Iso E Super"]) assert.ok(values.includes(v), v);
});

test("without shipping it is one", async () => {
  for (const shippingAed of [null, 0]) {
    reset();
    arrived();
    await logDelivery({ transactionId: T, shippingAed });
    assert.ok(!sent.batches[0][2].params.map(String).includes("shipping_customs"));
  }
});

test("a delivery with no price, one that was undone and one that is not there cannot be logged", async () => {
  for (const paid of [null, 0]) {
    arrived({}, { paid });
    await refused({ transactionId: T, shippingAed: null }, /no price/);
  }
  arrived({}, { undone: true });
  await refused({ transactionId: T, shippingAed: null }, /undone/);
  arrived({ type: "correction" });
  await refused({ transactionId: T, shippingAed: null }, /no longer/);
  await refused({ transactionId: id(8), shippingAed: null }, /no longer/);
});

test("undone at the same moment, nothing is logged", async () => {
  sent.failures = ["division by zero"];
  const res = await logDelivery({ transactionId: T, shippingAed: null });
  assert.ok(!res.ok && /undone/.test(res.error));
});

test("a shipping amount that is no amount is refused", async () => {
  for (const shippingAed of [-1, NaN, "5"]) await refused({ transactionId: T, shippingAed: shippingAed as number }, /shipping/i);
});

const h = React.createElement;
const shown = (finance: string, paid: number | "") =>
  renderToStaticMarkup(h(BenchPrefsProvider, { value: DEFAULT_BENCH_PREFS, permissions: parsePermissions({ finance }), children: h(ExpenseChoice, { id: "x", paid, log: true, shipping: "", onChange() {} }) }));
test("only somebody who may add expenses sees anything about them, once there is a price", () => {
  assert.match(shown("edit", 120), /Also log as expense[\s\S]*Shipping and customs/);
  assert.equal(shown("edit", ""), "");
  assert.equal(shown("view", 120), "");
  const material = { id: "m", name: "M", stockG: 0, pricePerG: 0, lotNumber: null, expiryDate: null, suppliers: [] } as unknown as Ingredient;
  assert.ok(renderToStaticMarkup(h(ReceiveWindow, { items: [{ material, expectedG: 5, supplier: null, keepsRest: false }], onReceived() {}, onClose() {} })).includes("Grams received"));
});
