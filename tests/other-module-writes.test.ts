import assert from "node:assert/strict";
import test, { beforeEach } from "node:test";
import { neonConfig } from "@neondatabase/serverless";
import { getTableColumns } from "drizzle-orm";
import type { PgTable } from "drizzle-orm/pg-core";
import * as schema from "../src/db/schema";

/*
 * Rights in one module must not be a way to change another: a photo that
 * belongs to somebody else's record, or stock put up by a negative draw.
 */

process.env.DATABASE_URL = "postgresql://u:p@db.test/x";
const stub = (name: string, exports: object) => {
  const id = require.resolve(name);
  require.cache[id] = { id, filename: id, loaded: true, exports } as NodeJS.Module;
};
const allowed = async () => ({ role: "member", permissions: "{}" });
stub("server-only", {});
stub("next/cache", { revalidatePath: () => {}, unstable_cache: (fn: unknown) => fn });
stub("../src/lib/auth", { requireAccess: allowed, requireAny: allowed, requireOwner: allowed, requireSession: allowed, permissionsOf: () => ({}), isOwner: () => false });

/** Stands in for the database: photos by id with the type they belong to, one formula, one material, one batch. */
let photos: Map<string, string>;
let line: { parts: number | null; dilution: number };
let stock: number;
let ifraLimit: number | null;
let deductions: { ingredientId: string; grams: number; takenG?: number }[];
let writes: string[];
beforeEach(() => {
  photos = new Map();
  [line, stock, ifraLimit, writes] = [{ parts: 10, dilution: 100 }, 100, null, []];
  deductions = [{ ingredientId: "m", grams: 5, takenG: 5 }];
});

const row = (table: PgTable, values: Record<string, unknown>) =>
  Object.keys(getTableColumns(table)).map((k) => {
    const v = values[k];
    return v == null ? null : typeof v === "object" ? JSON.stringify(v) : typeof v === "boolean" ? (v ? "t" : "f") : String(v);
  });

function answer(query: string, params: string[]): unknown[][] {
  const from = /^select [\s\S]* from "(\w+)"/.exec(query)?.[1];
  if (from === "ingredients") return /^select "id" from/.test(query) ? [["x"]] : [row(schema.ingredients, { id: "m", name: "M", owned: true, stockG: stock, pricePerG: 1, dilution: 100, ifraLimit })];
  if (from === "inspired_oils") return [[/"concentrate_only"/.test(query) ? "f" : "x"]];
  // The batch says "f1": a lone "f" reads as false in this stand-in.
  if (from === "formulas") return params.includes("f") || params.includes("f1") ? [row(schema.formulas, { id: "f", name: "F", version: 1, concentration: 20, components: [{ kind: "ingredient", refId: "m", ...line }] })] : [];
  if (from === "batches") return [row(schema.batches, { id: "b", formulaId: "f1", code: "B", date: "2026-01-01", volumeMl: 50, concentration: 20, density: 0.87, packagingCost: 0, units: 1, deductions })];
  if (from) return [];

  writes.push(query);
  if (/^insert into "attachments"/.test(query)) {
    const [id, type] = [params[0], params[1]];
    const there = photos.get(id);
    if (there) {
      if (/do nothing/.test(query)) return [];
      const only = /where "attachments"\."parent_type" = \$(\d+)/.exec(query)?.[1];
      if (only && params[Number(only) - 1] !== there) return [];
    }
    photos.set(id, type);
    return [[id]];
  }
  if (/^delete from "attachments"/.test(query)) {
    if (photos.get(params[0]) === params[1]) photos.delete(params[0]);
    return [];
  }
  if (/UPDATE "ingredients"/.test(query)) {
    const before = stock;
    stock = Math.max(0, stock + Number(params[1]));
    return [["m", stock, stock - before]];
  }
  return [];
}

neonConfig.fetchFunction = async (_url: string, init: { body: string }) => {
  try {
    type Statement = { query: string; params: string[] };
    const body = JSON.parse(init.body) as Statement & { queries?: Statement[] };
    const run = ({ query, params }: Statement) => {
      const rows = answer(query, params);
      const names = /UPDATE "ingredients"/.test(query) ? ["id", "stock_g", "moved"] : [];
      const fields = (rows[0] ?? []).map((_, i) => ({ name: names[i] ?? `c${i}`, dataTypeID: i && names[i] ? 701 : /^[tf]$/.test(String(rows[0][i])) ? 16 : 25 }));
      return { fields, rows, command: "SELECT", rowCount: rows.length };
    };
    return new Response(JSON.stringify(body.queries ? { results: body.queries.map(run) } : run(body)));
  } catch (e) {
    return new Response(JSON.stringify({ message: (e as Error).message }), { status: 400 });
  }
};

/* eslint-disable @typescript-eslint/no-require-imports */
const photo = require("../src/app/actions/photo") as typeof import("../src/app/actions/photo");
const actions = require("../src/app/actions/index") as typeof import("../src/app/actions/index");
/* eslint-enable @typescript-eslint/no-require-imports */

const dataUrl = `data:image/png;base64,${Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]).toString("base64")}`;
const page = "https://fraterworks.com/products/x";

test("an oil cannot take over a material's photo that has its id, nor then delete it", async () => {
  photos.set("photo-x", "ingredient");
  const res = await photo.saveOilPhoto("x", dataUrl);
  assert.equal(res.ok, false);
  await photo.saveOilPhoto("x", null);
  assert.deepEqual([...photos], [["photo-x", "ingredient"]]);
});

test("a material cannot take over an oil's photo, one at a time or in bulk", async () => {
  photos.set("photo-x", "inspiredOil");
  await assert.rejects(photo.saveMaterialPhoto("x", { dataUrl, page }), /could not be saved/);
  await photo.saveMaterialPhoto("x", null);
  assert.equal(await photo.saveFoundPhotos([{ id: "x", dataUrl, page }]), 0);
  assert.deepEqual([...photos], [["photo-x", "inspiredOil"]]);
});

test("a record's own photo is still added and replaced", async () => {
  for (let i = 0; i < 2; i++) assert.equal((await photo.saveOilPhoto("x", dataUrl)).ok, true);
  assert.equal(photos.get("photo-x"), "inspiredOil");
  photos.clear();
  for (let i = 0; i < 2; i++) assert.equal((await photo.saveMaterialPhoto("x", { dataUrl, page }))?.shop, "Fraterworks");
  assert.equal(photos.get("photo-x"), "ingredient");
});

const restored = (grams: number) => ({ id: "n", formulaId: "f", code: "B", date: "2026-01-01", volumeMl: 50, concentration: 20, deductions: [{ ingredientId: "m", grams: 1 }, { ingredientId: "m2", grams }] });

test("putting a batch back cannot add stock", async () => {
  for (const grams of [-5, Number.NaN, Number.POSITIVE_INFINITY]) await assert.rejects(actions.restoreBatch(restored(grams)), String(grams));
  assert.deepEqual([writes, stock], [[], 100]);
  await actions.restoreBatch({ ...restored(0), notes: null });
  assert.equal(stock, 99, "a batch with a line of 0 g is put back");
});

const weigh = (over: object, reading: object = {}) =>
  actions.recordWeighBatch({ formulaId: "f", targetG: 2, actualG: 2, readings: [{ refId: "m", kind: "ingredient", dilution: 100, targetG: 2, actualG: 2, ...reading }], ...over });

test("a weighed batch cannot add stock", async () => {
  const bad = [
    weigh({ actualG: -2 }),
    weigh({ actualG: -2, readings: undefined }),
    weigh({ targetG: Number.NaN }),
    weigh({ actualG: Number.POSITIVE_INFINITY }),
    weigh({}, { actualG: -2 }),
    weigh({}, { actualG: Number.NaN }),
    weigh({}, { dilution: -100 }),
  ];
  for (const res of await Promise.all(bad)) assert.equal(res.ok, false);
  assert.deepEqual([writes, stock], [[], 100]);
  assert.equal((await weigh({}, { dilution: null })).ok, true);
  assert.equal(stock, 98);
  assert.equal((await weigh({}, { actualG: 0 })).ok, true, "a line left at 0 g is fine");
});

const batch = (over: Record<string, string> = {}) => {
  const fd = new FormData();
  for (const [k, v] of Object.entries({ formulaId: "f", code: "B", volumeMl: "50", concentration: "20", density: "1", units: "1", ...over })) fd.set(k, v);
  return fd;
};

test("a batch cannot add stock, and a refused change to one gives nothing back", async () => {
  for (const send of [actions.saveBatch, actions.updateBatch]) {
    for (const over of <Record<string, string>[]>[{ volumeMl: "-50" }, { concentration: "-20" }, { density: "-1" }, { units: "-1" }, { volumeMl: "-50", units: "-1" }, { units: "1.5" }]) {
      assert.equal((await send(batch({ id: "b", ...over }))).ok, false, JSON.stringify(over));
    }
  }
  assert.equal((await actions.saveBatch(batch({ formulaId: "gone" }))).ok, false);
  assert.deepEqual([writes, stock], [[], 100]);
  assert.deepEqual(await actions.saveBatch(batch()), { ok: true });
  assert.equal(stock, 90);
});

test("a formula's own lines cannot add stock", async () => {
  line = { parts: 10, dilution: -100 };
  // Said in the form: thrown, the words would be lost and the form with them.
  assert.match(((await actions.saveBatch(batch())) as { error: string }).error, /below 0/);
  await assert.rejects(actions.recordWeighBatch({ formulaId: "f", targetG: 2, actualG: 2 }), /below 0/);
  assert.deepEqual([writes, stock], [[], 100]);
  // A line of no parts, or fewer, is left out of every calculation, here too.
  for (const parts of [-10, null]) {
    line = { parts, dilution: 100 };
    await actions.saveBatch(batch());
  }
  assert.equal(stock, 100);
});

test("receiving an order needs a real amount", async () => {
  for (const grams of [Number.NaN, Number.POSITIVE_INFINITY, -1, 0]) {
    const res = await actions.receiveOrder({ transactionId: "7b0f0f0e-6c1c-4a52-9d5e-0a4b6f1f2c3d", ingredientId: "m", grams, paid: null, supplier: null, lot: null, expiry: null, updatePrice: false });
    assert.equal(res.ok, false);
  }
  assert.deepEqual(writes, []);
});

test("a batch over an IFRA limit is written only once somebody confirmed it", async () => {
  ifraLimit = 25;
  const form = (over: Record<string, string>) => {
    const fd = new FormData();
    for (const [k, v] of Object.entries({ formulaId: "f", code: "L", volumeMl: "50", concentration: "20", density: "1", units: "1", ...over })) fd.set(k, v);
    return fd;
  };
  const weighed = (overLimitOk?: boolean) => actions.recordWeighBatch({ formulaId: "f", targetG: 2, actualG: 2, overLimitOk });
  assert.deepEqual(await actions.saveBatch(form({})), { ok: true }, "20% of the product is under 25");
  writes = [];
  const refused = await actions.saveBatch(form({ concentration: "30" }));
  assert.ok(!refused.ok && refused.overLimit && /M\. Nothing was recorded/.test(refused.error));
  ifraLimit = 10;
  assert.ok("overLimit" in (await weighed()));
  assert.deepEqual(writes, []);
  assert.deepEqual(await actions.saveBatch(form({ concentration: "30", overLimitOk: "1" })), { ok: true });
  assert.ok((await weighed(true)).ok);
  assert.ok((writes as string[]).some((q) => q.startsWith('insert into "batches"')));
});

test("the limit is asked only when the strength changes", async () => {
  ifraLimit = 10;
  const change = (over: Record<string, string> = {}) => actions.updateBatch(batch({ id: "b", rev: "r", density: "0.87", ...over }));
  assert.deepEqual(await change({ notes: "Fixed" }), { ok: true }, "20% as it was, over the limit or not");
  writes = [];
  const refused = await change({ concentration: "30" });
  assert.ok(!refused.ok && refused.overLimit);
  assert.deepEqual(writes, []);
  assert.deepEqual(await change({ concentration: "30", overLimitOk: "1" }), { ok: true });
});
