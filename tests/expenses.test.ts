import assert from "node:assert/strict";
import test, { beforeEach } from "node:test";
import { db, id, reset, sent } from "./order-stand-in";
import * as schema from "../src/db/schema";
import { CURRENCIES } from "../src/lib/currency";
import { matches } from "./sql-matches";

/* What the business spends: kept in AED at the rate of the day it was saved. */
const auth = require.resolve("../src/lib/auth");
require.cache[auth] = { id: auth, filename: auth, loaded: true, exports: { requireAccess: async () => ({}) } } as unknown as NodeJS.Module;
/* eslint-disable-next-line @typescript-eslint/no-require-imports */
const { saveExpense, deleteExpense } = require("../src/app/actions/finance") as typeof import("../src/app/actions/finance");

const rates = (usd: number) => { db.fx_rates = CURRENCIES.map((c) => ({ code: c.code, aed_per_unit: c.code === "USD" ? usd : 2, manual: true, updated_at: new Date().toISOString() })); };
beforeEach(() => { reset(); rates(3.6725); });
const expense = (over = {}) => ({ id: id(1), isNew: true, date: "2026-12-31", category: "equipment", vendor: " Scale shop ", amount: 10, currency: "USD", notes: "", ...over });
const kept = (over = {}) => { db.expenses = [{ id: id(1), date: "2026-12-01", category: "equipment", vendor: null, amount: 10, currency: "USD", amount_aed: 36.725, vat_aed: 0, ref_type: null, ref_id: null, notes: null, ...over }]; };
const wrote = (value: unknown) => sent.all.some((s) => s.params.map(String).includes(String(value)));

test("10 USD at 3.6725 is saved as 36.725 AED", async () => {
  assert.deepEqual(await saveExpense({ ...expense() }), { ok: true });
  assert.match(sent.all[0].query, /^insert into "expenses"/);
  assert.ok(wrote(36.725) && wrote("Scale shop"));
});

test("a rate sent by the browser is not taken", async () => {
  assert.equal((await saveExpense({ ...expense(), amountAed: 1 })).ok, false);
  assert.equal(sent.all.length, 0);
});

test("editing only the note keeps the old AED amount, and a new amount takes today's rate", async () => {
  kept();
  rates(5);
  assert.deepEqual(await saveExpense(expense({ isNew: false, notes: "0.001 g" })).then((r) => r.ok), false, "nothing was changed in the stand-in, so it is gone");
  assert.ok(wrote(36.725) && !wrote(50));
  sent.answers = [[/^update "expenses"/, [[id(1)]]]];
  assert.deepEqual(await saveExpense(expense({ isNew: false, amount: 20 })), { ok: true });
  assert.ok(wrote(100));
});

test("the same expense sent twice is one", async () => {
  await saveExpense(expense());
  assert.match(sent.all[0].query, /on conflict \("id"\) do update/);
  assert.doesNotMatch(sent.all[0].query.split("do update")[1], /ref_id|created_at/, "what it came from is kept");
});

test("an expense that is gone is not brought back by an edit", async () => {
  const res = await saveExpense(expense({ isNew: false }));
  assert.ok(!res.ok && /no longer exists/.test(res.error));
  assert.ok(!sent.all.some((s) => /^insert/.test(s.query)));
});

test("one that came with a delivery can be edited, and only a new id can be added", async () => {
  sent.answers = [[/^update "expenses"/, [["x"]]]];
  assert.ok((await saveExpense(expense({ id: `delivery-${id(1)}-shipping`, isNew: false }))).ok);
  assert.ok(!(await saveExpense(expense({ id: `delivery-${id(1)}` }))).ok);
});

test("zero, a negative amount and an unknown currency or category are refused", async () => {
  for (const bad of [{ amount: 0 }, { amount: -5 }, { amount: NaN }, { currency: "XXX" }, { category: "fun" }, { category: "toString" }, { date: "31/12/2026" }]) assert.equal((await saveExpense(expense(bad))).ok, false, JSON.stringify(bad));
  assert.equal(sent.all.length, 0);
});

test("deleting takes that one expense", async () => {
  assert.deepEqual(await deleteExpense(id(1)), { ok: true });
  assert.match(sent.all[0].query, /^delete from "expenses" where "expenses"\."id" = \$1$/);
});

test("the script makes the same table as the schema", () => matches("add-expenses.sql", [schema.expenses]));
