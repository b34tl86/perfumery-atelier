import assert from "node:assert/strict";
import test, { beforeEach } from "node:test";
import { neonConfig } from "@neondatabase/serverless";
import { getTableColumns } from "drizzle-orm";
import type { PgTable } from "drizzle-orm/pg-core";
import * as schema from "../src/db/schema";
import type { DeliveryRecord } from "../src/lib/delivery";

/*
 * A delivery is counted once however often it is sent, keeps what came with it,
 * and an undo takes back that delivery and nothing somebody did since.
 */

process.env.DATABASE_URL = "postgresql://u:p@db.test/x";
const stub = (name: string, exports: object) => {
  const id = require.resolve(name);
  require.cache[id] = { id, filename: id, loaded: true, exports } as NodeJS.Module;
};
let rights: Record<string, string>;
const allowed = async () => ({ role: "member", permissions: "{}" });
stub("server-only", {});
stub("next/cache", { revalidatePath: () => {}, unstable_cache: (fn: unknown) => fn });
stub("../src/lib/auth", { requireAccess: allowed, requireAny: allowed, requireOwner: allowed, requireSession: allowed, permissionsOf: () => rights, isOwner: () => false });

type Row = Record<string, unknown>;
type Statement = { query: string; params: string[] };
/** Stands in for the database: one material, m, and its stock history. */
let db: { m: Row; history: Row[]; /** The delivery each was logged for. */ expenses: string[] };
/** Runs once, right after the material was read. */
let meanwhile: (() => void) | null;
/** The answer to the next writing request is lost on the way back. */
let loseAnswer: boolean;
const offers = [{ name: "X", pricePerG: 2, preferred: true }, { name: "Y", pricePerG: 3, preferred: false }];
beforeEach(() => {
  db = { m: { id: "m", name: "M", owned: true, stockG: 5, pricePerG: 2, supplier: "X", suppliers: offers, priceCurrency: "AED", priceOriginal: 2, lotNumber: "A", expiryDate: "2027-01-01" }, history: [], expenses: [] };
  [meanwhile, loseAnswer, rights] = [null, false, { materials: "edit", shopping: "edit" }];
});

const encode = (v: unknown) => (v == null ? null : typeof v === "object" ? JSON.stringify(v) : typeof v === "boolean" ? (v ? "t" : "f") : String(v));
const row = (table: PgTable, values: Row) => Object.keys(getTableColumns(table)).map((k) => encode(values[k]));
const propOf = (table: PgTable, column: string) => Object.entries(getTableColumns(table)).find(([, c]) => c.name === column)![0];
/** A value as sent, as its column holds it. */
const stored = (table: PgTable, column: string, v: string | null) => {
  const type = Object.values(getTableColumns(table)).find((c) => c.name === column)!.dataType;
  return v == null ? null : type === "json" ? JSON.parse(v) : type === "number" ? Number(v) : type === "boolean" ? String(v) === "true" : v;
};
const same = (a: unknown, b: unknown) => {
  try {
    assert.deepEqual(a, b);
    return true;
  } catch {
    return false;
  }
};

function answer({ query, params }: Statement): unknown[][] {
  const at = (n: string) => params[Number(n) - 1];
  if (/^select .* for update$/.test(query)) return [["x"]];
  const from = /^select [\s\S]* from "(\w+)"/.exec(query)?.[1];
  if (from === "ingredients") {
    const rows = params.includes("m") && !(/"deleted_at" is null/.test(query) && db.m.deletedAt) ? [row(schema.ingredients, db.m)] : [];
    meanwhile?.();
    meanwhile = null;
    return rows;
  }
  if (from === "stock_transactions") return db.history.filter((h) => params.includes(String(h.id))).map((h) => row(schema.stockTransactions, h));
  if (from) return [];
  if (/1 \/ count\(\*\)/.test(query)) {
    assert.match(query, /->>'undone' IS NULL/);
    if (!db.history.some((h) => params.includes(String(h.id)) && !(h.delivery as DeliveryRecord | null)?.undone)) throw new Error("division by zero");
    return [["1"]];
  }

  const into = /^insert into "stock_transactions" \(([^)]*)\) values \(([\s\S]*)\)$/.exec(query);
  if (into) {
    const columns = [...into[1].matchAll(/"(\w+)"/g)].map((c) => c[1]);
    const stock = Number(db.m.stockG);
    // What stands for a column: a value, a default, or stock read in the same transaction.
    const values = [...into[2].matchAll(/\(SELECT ([\s\S]*?) FROM "ingredients" WHERE [^)]*\)|\$(\d+)|default/g)];
    assert.equal(values.length, columns.length, query);
    const line: Row = {};
    columns.forEach((c, i) => {
      const [text, reads, n] = values[i];
      if (n) line[propOf(schema.stockTransactions, c)] = stored(schema.stockTransactions, c, at(n));
      else if (reads) {
        const less = /GREATEST\(0, [^$]*- \$(\d+)/.exec(reads);
        const after = less ? Math.max(0, stock - Number(at(less[1]))) : stock;
        line[propOf(schema.stockTransactions, c)] = /\) - /.test(reads) ? after - stock : after;
      } else assert.equal(text, "default");
    });
    if (db.history.some((h) => h.id === line.id)) throw new Error("duplicate key value violates unique constraint");
    db.history.push(line);
    return [];
  }

  if (/^delete from "expenses" where \("expenses"\."ref_type" = \$1 and "expenses"\."ref_id" = \$2\)$/.test(query)) {
    assert.equal(params[0], "delivery");
    db.expenses = db.expenses.filter((ref) => ref !== params[1]);
    return [];
  }
  const update = /^update "(ingredients|stock_transactions)" set ([\s\S]*?) where "\w+"\."id" = \$(\d+)(?: returning .*)?$/.exec(query);
  assert.ok(update, `a statement this stand-in does not know: ${query}`);
  if (update[1] === "stock_transactions") {
    db.history.find((h) => h.id === at(update[3]))!.delivery = JSON.parse(at(/"delivery" = \$(\d+)/.exec(update[2])![1]));
    return [];
  }
  const was = structuredClone(db.m);
  const stock = Number(was.stockG);
  for (const [, c, value] of update[2].matchAll(/(?:^|, )"(\w+)" = (CASE [\s\S]*? END|GREATEST\(.*?::double precision\)|"ingredients"\."stock_g" \+ \$\d+(?:::double precision)?|\$\d+)/g)) {
    const prop = propOf(schema.ingredients, c);
    const n = /\$(\d+)/.exec(value)![1];
    if (value.startsWith("$")) db.m[prop] = stored(schema.ingredients, c, at(n));
    else if (value.startsWith("GREATEST")) db.m[prop] = Math.max(0, stock - Number(at(n)));
    else if (value.startsWith("CASE")) {
      const alike = [...value.matchAll(/to_jsonb\("ingredients"\."(\w+)"\) = \$(\d+)::jsonb/g)];
      assert.ok(alike.length);
      const less = /"stock_g" <= \$(\d+)/.exec(value);
      if (alike.every(([, k, v]) => same(was[propOf(schema.ingredients, k)], JSON.parse(at(v)))) && (!less || stock <= Number(at(less[1])))) db.m[prop] = stored(schema.ingredients, c, at(/THEN \$(\d+)/.exec(value)![1]));
    } else db.m[prop] = stock + Number(at(n));
  }
  return [[String(db.m.stockG)]];
}

/** One request. Several statements sent together are one transaction: a refusal puts everything back. */
neonConfig.fetchFunction = async (_url: string, init: { body: string }) => {
  const body = JSON.parse(init.body) as Statement & { queries?: Statement[] };
  const before = structuredClone(db);
  const run = (s: Statement) => {
    const rows = answer(s);
    const fields = (rows[0] ?? []).map((v, i) => ({ name: `c${i}`, dataTypeID: v === "t" || v === "f" ? 16 : 25 }));
    return { fields, rows, command: "SELECT", rowCount: rows.length };
  };
  try {
    const out = body.queries ? { results: body.queries.map(run) } : run(body);
    if (loseAnswer && body.queries) {
      loseAnswer = false;
      throw new TypeError("fetch failed");
    }
    return new Response(JSON.stringify(out));
  } catch (e) {
    if (e instanceof TypeError) throw e;
    db = before;
    return new Response(JSON.stringify({ message: (e as Error).message }), { status: 400 });
  }
};

// eslint-disable-next-line @typescript-eslint/no-require-imports
const actions = require("../src/app/actions/index") as typeof import("../src/app/actions/index");

const T = "7b0f0f0e-6c1c-4a52-9d5e-0a4b6f1f2c3d";
const delivery = (over: Row = {}) => ({ transactionId: T, ingredientId: "m", grams: 40, paid: 60, supplier: "X", lot: "B7", expiry: "2027-06-01", updatePrice: false, ...over });
const ALREADY = { ok: false, error: "This delivery was already undone." };

test("the amount that arrived is added, with its price, supplier and lot kept", async () => {
  Object.assign(db.m, { lotNumber: null, expiryDate: null });
  assert.deepEqual(await actions.receiveOrder(delivery()), { ok: true, newStock: 45 });
  assert.deepEqual([db.m.stockG, db.m.lotNumber, db.m.expiryDate, db.m.pricePerG], [45, "B7", "2027-06-01", 2]);
  const [line] = db.history;
  assert.deepEqual([line.id, line.type, line.refType, line.deltaG, line.balanceAfterG, line.note], [T, "delivery", "order", 40, 45, "Supplier order received"]);
  assert.deepEqual(line.delivery, { paid: 60, supplier: "X", lot: "B7", expiry: "2027-06-01", changed: { lotNumber: { was: null, now: "B7" }, expiryDate: { was: null, now: "2027-06-01" } } });
});

test("a bottle with some left keeps its own lot, and the price moves only when asked", async () => {
  await actions.receiveOrder(delivery());
  assert.deepEqual([db.m.lotNumber, db.m.expiryDate, db.m.supplier], ["A", "2027-01-01", "X"]);
  assert.deepEqual((db.history[0].delivery as DeliveryRecord).changed, {});
  await actions.receiveOrder(delivery({ transactionId: crypto.randomUUID(), supplier: "Y", updatePrice: true }));
  assert.deepEqual([db.m.supplier, db.m.pricePerG, db.m.priceOriginal], ["Y", 1.5, 1.5]);
});

test("the same delivery sent twice counts once", async () => {
  loseAnswer = true;
  assert.deepEqual(await actions.receiveOrder(delivery()), { ok: true, newStock: 45 }, "it was written, though the answer was lost");
  assert.deepEqual(await actions.receiveOrder(delivery()), { ok: true, newStock: 45 });
  assert.deepEqual([db.m.stockG, db.history.length], [45, 1]);
  const both = delivery({ transactionId: crypto.randomUUID() });
  assert.deepEqual((await Promise.all([actions.receiveOrder(both), actions.receiveOrder(both)])).map((r) => r.ok), [true, true]);
  assert.deepEqual([db.m.stockG, db.history.length], [85, 2]);
});

test("stock taken meanwhile is still taken", async () => {
  meanwhile = () => (db.m.stockG = 2);
  assert.deepEqual(await actions.receiveOrder(delivery()), { ok: true, newStock: 42 });
  assert.equal(db.history[0].balanceAfterG, 42);
});

test("undo puts back stock, lot, price and the wishlist mark", async () => {
  Object.assign(db.m, { owned: false, stockG: 0 });
  const before = structuredClone(db.m);
  await actions.receiveOrder(delivery({ supplier: "Y", updatePrice: true }));
  assert.deepEqual([db.m.owned, db.m.stockG, db.m.lotNumber, db.m.supplier], [true, 40, "B7", "Y"]);
  assert.deepEqual(await actions.undoDelivery(T), { ok: true });
  assert.deepEqual({ ...db.m, updatedAt: undefined }, { ...before, updatedAt: undefined });
  const undone = db.history[1];
  assert.deepEqual([undone.type, undone.note, undone.deltaG, undone.balanceAfterG], ["correction", "Delivery undone", -40, 0]);

  db.m.stockG = 50;
  assert.deepEqual(await actions.undoDelivery(T), ALREADY);
  assert.deepEqual([db.m.stockG, db.history.length], [50, 2]);
});

test("undoing the delivery takes its expenses out, and no others", async () => {
  await actions.receiveOrder(delivery());
  db.expenses = [T, T, "another"];
  assert.deepEqual(await actions.undoDelivery(T), { ok: true });
  assert.deepEqual(db.expenses, ["another"]);
});

test("two undos at once take it off once", async () => {
  await actions.receiveOrder(delivery());
  const both = await Promise.all([actions.undoDelivery(T), actions.undoDelivery(T)]);
  assert.deepEqual(both.map((r) => r.ok).sort(), [false, true]);
  assert.deepEqual([db.m.stockG, db.history.length], [5, 2]);
});

test("undo leaves alone what was changed since", async () => {
  await actions.receiveOrder(delivery({ supplier: "Y", updatePrice: true }));
  const edited = { pricePerG: 9, priceOriginal: 9, suppliers: [offers[0], { name: "Y", pricePerG: 9, preferred: true }] };
  Object.assign(db.m, edited);
  await actions.undoDelivery(T);
  assert.equal(db.m.stockG, 5);
  // The supplier named and its price go together, or the price would be shown under another name.
  assert.deepEqual([db.m.supplier, db.m.pricePerG, db.m.suppliers], ["Y", 9, edited.suppliers]);
});

test("undo keeps a lot and its expiry together", async () => {
  db.m.stockG = 0;
  await actions.receiveOrder(delivery());
  db.m.expiryDate = "2027-07-01";
  await actions.undoDelivery(T);
  assert.deepEqual([db.m.lotNumber, db.m.expiryDate], ["B7", "2027-07-01"]);
});

test("a wishlist material with other stock since stays owned", async () => {
  Object.assign(db.m, { owned: false, stockG: 0 });
  await actions.receiveOrder(delivery());
  db.m.stockG = 60;
  await actions.undoDelivery(T);
  assert.deepEqual([db.m.owned, db.m.stockG], [true, 20]);
});

test("undo stops at zero", async () => {
  await actions.receiveOrder(delivery());
  db.m.stockG = 15;
  await actions.undoDelivery(T);
  assert.deepEqual([db.m.stockG, db.history[1].deltaG, db.history[1].balanceAfterG], [0, -15, 0]);
});

test("someone without materials edit cannot change the price", async () => {
  rights = { materials: "view", shopping: "edit" };
  assert.deepEqual(await actions.receiveOrder(delivery({ updatePrice: true })), { ok: false, error: "You can receive this, but not change its price." });
  assert.deepEqual([db.m.stockG, db.history], [5, []]);
  assert.equal((await actions.receiveOrder(delivery())).ok, true);
});

test("what cannot be received is said in words", async () => {
  const said = async (over: Row) => ((await actions.receiveOrder(delivery(over))) as { error?: string }).error;
  assert.equal(await said({ grams: 0 }), "Enter the grams that arrived, and check the price and date.");
  for (const paid of [null, 0]) assert.equal(await said({ paid, updatePrice: true }), "Enter the price paid to use it as the material's price.");
  assert.equal(await said({ ingredientId: "gone" }), "This material no longer exists.");
  db.m.deletedAt = "2026-12-01T00:00:00Z";
  assert.equal(await said({}), "This material no longer exists.");
  assert.deepEqual([db.m.stockG, db.history], [5, []]);
});

test("only a delivery can be undone", async () => {
  db.history.push({ id: "c1", ingredientId: "m", type: "correction", deltaG: 3, balanceAfterG: 5 }, { id: "old", ingredientId: "m", type: "delivery", deltaG: 3, balanceAfterG: 5 });
  for (const id of ["c1", "old", "none"]) assert.deepEqual(await actions.undoDelivery(id), ALREADY, id);
  assert.equal(db.m.stockG, 5);
});
