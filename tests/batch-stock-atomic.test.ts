import assert from "node:assert/strict";
import test, { beforeEach } from "node:test";
import { neonConfig } from "@neondatabase/serverless";
import { getTableColumns } from "drizzle-orm";
import type { PgTable } from "drizzle-orm/pg-core";
import * as schema from "../src/db/schema";

/*
 * A stored batch never claims stock that was not taken, and a request that
 * failed can be sent again without stock going up.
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

type Row = Record<string, unknown>;
type Move = { ingredientId: string; grams: number; takenG?: number; cost?: number; dilution?: number };
type Statement = { query: string; params: string[] };
/** Stands in for the database. Stock is by material, and by material:strength for a diluted bottle. */
let db: { stock: Record<string, number>; batches: Map<string, Row>; gone: Map<string, Row>; inspired_oils: Map<string, Row>; history: { key: string; type: string; ref: string; note: string; moved: number; request: number }[] };
/** The statement that fails, by its text and values. */
let failAt: RegExp | null;
/** The formula's lines now, as material, strength and parts. */
let lines: [string, number, number][];
let request = 0;
/** Bottles that left whichever batch is asked about, and how many more leave while a request is on its way. */
let left = 0;
let leaving = 0;
const start = { m: 100, s: 3, eth: 500, "m:10": 8 };
beforeEach(() => {
  db = { stock: { ...start }, batches: new Map(), gone: new Map(), inspired_oils: new Map(), history: [] };
  failAt = null;
  [left, leaving] = [0, 0];
  lines = [["m", 10, 10], ["s", 100, 10]];
});
/** What a page was given with the batch, and sends back with its correction. */
const revOf = (id: string) => JSON.stringify({ ...db.batches.get(id), doneOn: null });

const row = (table: PgTable, values: Row) =>
  Object.keys(getTableColumns(table)).map((k) => {
    const v = values[k];
    return v == null ? null : typeof v === "object" ? JSON.stringify(v) : typeof v === "boolean" ? (v ? "t" : "f") : String(v);
  });
const material = (id: string, name: string, type: string) => row(schema.ingredients, { id, name, type, owned: true, stockG: db.stock[id], pricePerG: 2, dilution: 100 });
const keyOf = (m: Move) => (m.dilution ? `${m.ingredientId}:${m.dilution}` : m.ingredientId);
const propOf = (table: PgTable, column: string) => Object.entries(getTableColumns(table)).find(([, c]) => c.name === column)![0];

function answer({ query, params }: Statement): { rows: unknown[][]; names?: string[] } {
  if (failAt?.test(`${query} ${params.join(" ")}`)) throw new Error("connection lost");
  if (params.some((p) => typeof p === "string" && p.includes("\0"))) throw new Error('invalid byte sequence for encoding "UTF8": 0x00');
  if (/"deleted_bottles"/.test(query)) {
    const id = params.find((p) => db.batches.has(p) || db.gone.has(p)) ?? "";
    if (/^SELECT 1 \//.test(query) && !db.gone.has(id)) throw new Error("division by zero");
    if (/^\s*INSERT INTO "deleted_bottles"/.test(query)) db.gone.set(id, { ...db.batches.get(id)! });
    if (/^\s*INSERT INTO "batches"/.test(query)) db.batches.set(id, { ...db.gone.get(id)! });
    if (/^delete/.test(query)) db.gone.delete(id);
    return { rows: /^select .*"record"/.test(query) && db.gone.has(id) ? [row(schema.deletedBottles, { id, kind: "batch", record: db.gone.get(id), deletedAt: "2026-12-31 00:00:00+00" })] : [] };
  }
  if (/^SELECT 1 \/ \(CASE WHEN/.test(query)) {
    // Either nothing may have left the batch, or no more than it now holds.
    left += leaving;
    leaving = 0;
    const holds = /= 0 THEN/.test(query) ? left === 0 : Number(db.batches.get(params[0])?.units) >= left;
    if (!holds) throw new Error("division by zero");
    return { rows: [["1"]] };
  }
  const from = /^select [\s\S]* from "(\w+)"/.exec(query)?.[1];
  if (from === "bottle_moves") return { rows: left ? [[String(left)]] : [] };
  if (from === "ingredients") return { rows: [material("m", "M", "aroma-chemical"), material("s", "S", "aroma-chemical"), material("eth", "Ethanol 96", "solvent")] };
  if (from === "dilution_bottles") return { rows: [row(schema.dilutionBottles, { id: "m:10", ingredientId: "m", percent: 10, stockG: db.stock["m:10"] })] };
  if (from === "formulas") return { rows: [row(schema.formulas, { id: "f", name: "F", version: 1, concentration: 20, components: lines.map(([refId, dilution, parts]) => ({ kind: "ingredient", refId, parts, dilution })) })] };
  if (from === "batches") {
    const b = db.batches.get(params[0]);
    return { rows: b ? [/for update$/.test(query) ? [String(b.id)] : row(schema.batches, b)] : [] };
  }
  if (from === "inspired_oils") {
    const oil = db.inspired_oils.get(params[0]);
    return { rows: oil ? [[String(oil.concentrateOnly) === "true" ? "t" : "f"]] : [] };
  }
  if (/count\(\*\)/.test(query)) {
    if (!db.batches.has(params[0]) || revOf(params[0]) !== params[1]) throw new Error("division by zero");
    return { rows: [["1"]] };
  }
  if (from) return { rows: [] };

  const into = /^insert into "(batches|inspired_oils)" \(([^)]*)\) values \((.*?)\)(?: on conflict .* do update set (.*))?$/.exec(query);
  if (into) {
    const [table, book] = into[1] === "batches" ? [schema.batches, db.batches] : [schema.inspiredOils, db.inspired_oils];
    const value = (column: string, n: string) => {
      const v = params[Number(n) - 1];
      return column === "deductions" ? JSON.parse(v) : v;
    };
    const columns = [...into[2].matchAll(/"(\w+)"/g)].map((c) => c[1]);
    const values = into[3].split(", ");
    const fresh = Object.fromEntries(columns.flatMap((c, i) => (values[i].startsWith("$") ? [[propOf(table, c), value(c, values[i].slice(1))]] : [])));
    const there = book.get(String(fresh.id));
    if (there && !into[4]) throw new Error("duplicate key value");
    if (there) for (const [, c, n] of into[4].matchAll(/"(\w+)" = \$(\d+)/g)) there[propOf(table, c)] = value(c, n);
    else book.set(String(fresh.id), fresh);
    return { rows: [] };
  }
  if (/^delete from "batches"/.test(query)) return { rows: db.batches.delete(params[0]) ? [[params[0]]] : [] };
  if (/^update "batches"/.test(query)) {
    const b = db.batches.get(params.at(-1)!)!;
    for (const [, c, n] of query.matchAll(/"(\w+)" = \$(\d+)(?!.*where.*\$\2$)/g)) b[propOf(schema.batches, c)] = c === "deductions" ? JSON.parse(params[Number(n) - 1]) : params[Number(n) - 1];
    return { rows: [] };
  }
  if (/jsonb_array_elements/.test(query)) {
    // What was planned, with what this same request's draw moved.
    const batch = [...db.batches.values()].find((b) => params.includes(String(b.id)))!;
    const planned = JSON.parse(params.find((p) => p.startsWith("["))!) as Move[];
    batch.deductions = planned.map((m) => {
      const h = db.history.find((x) => x.request === request && x.type === "batch_draw" && x.ref === batch.id && x.key === keyOf(m));
      return { ...m, takenG: h ? (Math.abs(h.moved) * (m.dilution ?? 100)) / 100 : 0 };
    });
    return { rows: [] };
  }
  assert.match(query, /UPDATE "(ingredients|dilution_bottles)"/, "a statement this stand-in does not know");
  // A move that depends on the batch does nothing once the batch is gone.
  if (/EXISTS/.test(query) && !params.some((p) => db.batches.has(p))) return { rows: [] };
  const [type, , ref, note] = params.slice(-4);
  const rows: unknown[][] = [];
  for (let i = 0; i < query.match(/::double precision\)/g)!.length * 2; i += 2) {
    const [key, delta] = [params[i], Number(params[i + 1])];
    const had = db.stock[key];
    if (had === undefined) continue;
    db.stock[key] = Math.max(0, had + delta);
    rows.push([key, db.stock[key], db.stock[key] - had]);
    db.history.push({ key, type, ref, note, moved: db.stock[key] - had, request });
  }
  return { rows, names: ["id", "stock_g", "moved"] };
}

/** One request. Several statements sent together are one transaction: a refusal puts everything back. */
neonConfig.fetchFunction = async (_url: string, init: { body: string }) => {
  const body = JSON.parse(init.body) as Statement & { queries?: Statement[] };
  const before = structuredClone(db);
  request++;
  const run = (s: Statement) => {
    const { rows, names } = answer(s);
    const fields = (rows[0] ?? []).map((v, i) => ({ name: names?.[i] ?? `c${i}`, dataTypeID: names && i ? 701 : v === "t" || v === "f" ? 16 : 25 }));
    return { fields, rows, command: "SELECT", rowCount: rows.length };
  };
  try {
    return new Response(JSON.stringify(body.queries ? { results: body.queries.map(run) } : run(body)));
  } catch (e) {
    db = before;
    return new Response(JSON.stringify({ message: (e as Error).message }), { status: 400 });
  }
};

// eslint-disable-next-line @typescript-eslint/no-require-imports
const actions = require("../src/app/actions/index") as typeof import("../src/app/actions/index");

const form = (over: Record<string, string> = {}) => {
  const fd = new FormData();
  for (const [k, v] of Object.entries({ formulaId: "f", code: "B", volumeMl: "50", concentration: "20", density: "1", units: "1", ...over })) fd.set(k, v);
  return fd;
};
/** A correction to a recorded batch, sent from a page that has it as it is now. */
const change = (id: string, over: Record<string, string> = {}) => actions.updateBatch(form({ id, rev: revOf(id), date: "2026-01-02", ...over }));
const weigh = () => actions.recordWeighBatch({ formulaId: "f", batchCode: "W", targetG: 4, actualG: 4 });
const restored = { id: "r", formulaId: "f", code: "R", date: "2026-01-01", volumeMl: 50, concentration: 20, notes: null, deductions: [{ ingredientId: "s", grams: 5, takenG: 5 }, { ingredientId: "m", grams: 0.5, takenG: 0.5, dilution: 10 }, { ingredientId: "gone", grams: 1, takenG: 1 }] };
/** One recorded batch, by its id. */
const recorded = async (over = {}) => {
  await actions.saveBatch(form(over));
  return String([...db.batches.keys()].at(-1));
};
const round = (n: number) => Number(n.toFixed(9));
const taken = (id: string) => (db.batches.get(id)!.deductions as Move[]).map((d) => [keyOf(d), round(d.grams), round(d.takenG!)]);
const stock = () => Object.fromEntries(Object.entries(db.stock).map(([k, v]) => [k, round(v)]));
/** What is in stock plus what the stored batches say they took is what there was at the start. */
const agrees = (what: string) => {
  const total: Record<string, number> = { ...db.stock };
  for (const b of db.batches.values()) for (const d of b.deductions as Move[]) if (keyOf(d) in total) total[keyOf(d)] += ((d.takenG ?? d.grams) * 100) / (d.dilution ?? 100);
  assert.deepEqual(Object.fromEntries(Object.entries(total).map(([k, v]) => [k, round(v)])), start, what);
};
/** Sends it three times while it fails: nothing may have changed. Then lets it through. */
async function failsThenWorks(what: string, at: RegExp, send: () => Promise<unknown>) {
  const before = structuredClone(db);
  failAt = at;
  for (let i = 0; i < 3; i++) {
    await assert.rejects(send(), what);
    agrees(`${what}, try ${i + 1}`);
    assert.deepEqual(db, before, `${what}: nothing is left half done`);
  }
  failAt = null;
  await send();
  agrees(`${what}, once it works`);
}

const steps = {
  "the batch row": /^insert into "batches"/,
  "the oil row": /^insert into "inspired_oils"/,
  "the draw from bottles": /UPDATE "dilution_bottles"[\s\S]* batch_draw /,
  "the draw from stock": /UPDATE "ingredients"[\s\S]* batch_draw /,
  "keeping what was taken": /jsonb_array_elements|^update "batches"[^[]*\[\{/,
};
const giving = { "the return to bottles": /UPDATE "dilution_bottles"[\s\S]* reversal /, "the return to stock": /UPDATE "ingredients"[\s\S]* reversal / };

for (const [step, at] of Object.entries(steps)) {
  test(`a new batch that fails at ${step}`, () => failsThenWorks("create", at, () => actions.saveBatch(form())));
  test(`a weighed batch that fails at ${step}`, () => failsThenWorks("weigh", at, weigh));
  if (step !== "the oil row") test(`putting a batch back that fails at ${step}`, () => failsThenWorks("put back", at, () => actions.restoreBatch(restored)));
}
for (const [step, at] of Object.entries({ ...steps, "the batch row": /^update "batches"/, ...giving })) {
  test(`a change to a batch that fails at ${step}`, async () => {
    const id = await recorded();
    await failsThenWorks("edit", at, () => change(id, { volumeMl: "30" }));
  });
}
for (const [step, at] of Object.entries({ ...giving, "the delete": /^delete from "batches"/ })) {
  test(`deleting a batch that fails at ${step}`, async () => {
    for (const remove of [actions.deleteBatchDirect, (id: string) => actions.deleteBatch(form({ id }))]) {
      const id = await recorded();
      await failsThenWorks("delete", at, () => remove(id));
      assert.deepEqual(stock(), start);
    }
  });
}

test("a deleted batch is kept in Deleted items, and restored from there or by Undo with its stock", async () => {
  const id = await recorded();
  const [was, drawn] = [taken(id), stock()];
  for (const back of [() => actions.restoreItems("batches", [id]), () => actions.restoreBatch({ ...restored, id, deductions: [...db.gone.get(id)!.deductions as Move[]] })]) {
    await actions.deleteBatchDirect(id);
    assert.deepEqual([db.batches.size, [...db.gone.keys()], stock()], [0, [id], start]);
    await back();
    assert.deepEqual([[...db.batches.keys()], db.gone.size, taken(id), stock()], [[id], 0, was, drawn]);
  }
  await assert.rejects(actions.restoreItems("batches", [id]), /no longer in Deleted items/);
  assert.deepEqual(stock(), drawn);
});

const USED = /already recorded as used/;
test("a batch whose bottles left it cannot be deleted, and its materials stay taken", async () => {
  const id = await recorded({ units: "3" });
  const before = structuredClone(db);
  left = 1;
  const res = await actions.deleteBatchDirect(id);
  assert.ok(!res.ok && USED.test(res.error));
  await assert.rejects(actions.deleteBatch(form({ id })), USED);
  assert.deepEqual(db, before);
  left = 0;
  assert.deepEqual(await actions.deleteBatchDirect(id), { ok: true });
});

test("a batch cannot be made smaller than what left it, even by a bottle that leaves meanwhile", async () => {
  const id = await recorded({ units: "3" });
  left = 2;
  const before = structuredClone(db);
  const small = await change(id, { units: "1" });
  assert.ok(!small.ok && /^2 bottles from this batch are already recorded as used, so it cannot have fewer\.$/.test(small.error));
  leaving = 1;
  const late = await change(id, { units: "2" });
  assert.ok(!late.ok && /^3 bottles/.test(late.error), "found out inside the request");
  assert.deepEqual(db, before);
  assert.deepEqual(await change(id, { units: "3", code: "C" }), { ok: true }, "as many as left it is enough");
});

test("a name the database refuses leaves the batch and stock as they were, however often it is sent", async () => {
  const id = await recorded();
  const before = structuredClone(db);
  for (let i = 0; i < 4; i++) await assert.rejects(change(id, { volumeMl: "30", notes: "a\0b" }));
  assert.deepEqual(db, before);
  await assert.rejects(actions.saveBatch(form({ internalName: "a\0b" })));
  assert.deepEqual(db, before);
});

test("two deletes of one batch at once give its stock back once", async () => {
  const id = await recorded();
  await Promise.all([actions.deleteBatchDirect(id), actions.deleteBatchDirect(id)]);
  assert.deepEqual(stock(), start);
});

test("create, edit, delete, weigh and put back move what they always did", async () => {
  const notes = () => db.history.map((h) => [h.key, h.type, round(h.moved), h.note]);
  const id = await recorded({ internalName: "Mine" });
  assert.deepEqual(stock(), { m: 100, s: 0, eth: 460, "m:10": 3 });
  assert.deepEqual(taken(id), [["s", 5, 3], ["eth", 40, 40], ["m:10", 0.5, 0.5]], "used, beside what stock gave");
  assert.deepEqual((db.batches.get(id)!.deductions as Move[]).map((d) => d.cost), [10, undefined, 1]);

  // The bottle holds 3 g now and 8 g once the first draw is back, so 10 g needs only 2 g made from neat.
  assert.deepEqual(await change(id, { volumeMl: "100" }), { ok: true });
  assert.deepEqual(stock(), { m: 99.8, s: 0, eth: 420, "m:10": 0 });
  assert.deepEqual(taken(id), [["s", 10, 3], ["m", 0.2, 0.2], ["eth", 80, 80], ["m:10", 0.8, 0.8]]);
  assert.equal(db.inspired_oils.get(`batch-${id}`)!.internalName, "Mine", "its own name stays");

  assert.deepEqual(await change(id), { ok: true });
  assert.deepEqual(await actions.deleteBatchDirect(id), { ok: true });
  assert.deepEqual([stock(), db.batches.size], [start, 0]);
  assert.deepEqual(notes(), [
    ["m:10", "batch_draw", -5, "Production draw for batch B"],
    ["s", "batch_draw", -3, "Production draw for batch B"],
    ["eth", "batch_draw", -40, "Production draw for batch B"],
    ["m:10", "reversal", 5, "Reversal for updated batch B"],
    ["s", "reversal", 3, "Reversal for updated batch B"],
    ["eth", "reversal", 40, "Reversal for updated batch B"],
    ["m:10", "batch_draw", -8, "Production draw for batch B"],
    ["s", "batch_draw", -3, "Production draw for batch B"],
    ["m", "batch_draw", -0.2, "Production draw for batch B"],
    ["eth", "batch_draw", -80, "Production draw for batch B"],
    ["m:10", "reversal", 8, "Reversal for updated batch B"],
    ["s", "reversal", 3, "Reversal for updated batch B"],
    ["m", "reversal", 0.2, "Reversal for updated batch B"],
    ["eth", "reversal", 80, "Reversal for updated batch B"],
    // Half of what the larger size took: some of the m stays neat, and the same grams of it leave in all.
    ["m:10", "batch_draw", -4, "Production draw for batch B"],
    ["s", "batch_draw", -3, "Production draw for batch B"],
    ["m", "batch_draw", -0.1, "Production draw for batch B"],
    ["eth", "batch_draw", -40, "Production draw for batch B"],
    ["m:10", "reversal", 4, "Reversal on deleted batch B"],
    ["s", "reversal", 3, "Reversal on deleted batch B"],
    ["m", "reversal", 0.1, "Reversal on deleted batch B"],
    ["eth", "reversal", 40, "Reversal on deleted batch B"],
  ]);

  db.history = [];
  const w = await weigh();
  assert.ok(w.ok);
  assert.deepEqual([w.batchCode, w.deductionsCount], ["W", 2]);
  assert.deepEqual([stock(), taken(w.batchId!)], [{ m: 100, s: 1, eth: 500, "m:10": 6 }, [["s", 2, 2], ["m:10", 0.2, 0.2]]]);
  assert.ok(db.inspired_oils.get(`batch-${w.batchId}`)!.concentrateOnly);
  assert.deepEqual(await actions.restoreBatch(restored), { ok: true });
  assert.deepEqual([stock(), taken("r")], [{ m: 100, s: 0, eth: 500, "m:10": 1 }, [["s", 5, 1], ["gone", 1, 0], ["m:10", 0.5, 0.5]]]);
  assert.deepEqual(notes().map((n) => n[3]), [...Array(2).fill("Weigh bench batch W"), ...Array(2).fill("Production draw for restored batch R")]);
});

test("a batch from before takenG and bottles gives back its grams", async () => {
  await actions.restoreBatch({ ...restored, deductions: [] });
  db.batches.get("r")!.deductions = [{ ingredientId: "m", grams: 4 }];
  await actions.deleteBatchDirect("r");
  assert.equal(db.stock.m, 104);
});

test("a weighed batch is all concentrate: its weight is what was weighed, with no alcohol in it", async () => {
  for (const actualG of [24.01, 4, 0.35]) {
    await actions.recordWeighBatch({ formulaId: "f", batchCode: "W2", targetG: actualG, actualG, skipStock: true });
    const b = [...db.batches.values()].at(-1)!;
    assert.equal(Number(b.concentration), 100);
    assert.ok(Math.abs(Number(b.volumeMl) * Number(b.density) * Number(b.units) - actualG) < 0.0005, `${actualG} g`);
  }
});

/** What a correction that moves no stock must leave as it was. */
const still = (id: string) => structuredClone([db.stock, db.history, db.batches.get(id)!.deductions, db.batches.get(id)!.made]);

test("correcting the code, date, notes or packaging sends no stock movement", async () => {
  for (const noRecord of [false, true]) {
    const id = await recorded();
    const b = db.batches.get(id)!;
    if (noRecord) b.made = undefined;
    b.doneOn = "2026-01-09";
    const oil = db.inspired_oils.get(`batch-${id}`)!;
    Object.assign(oil, { price: "77", quantity: "9" });
    const before = still(id);
    assert.deepEqual(await change(id, { code: "B2", date: "2026-02-03", notes: "Fixed", packagingCost: "4" }), { ok: true });
    assert.deepEqual(still(id), before);
    assert.deepEqual([b.code, b.date, b.notes, Number(b.packagingCost), b.doneOn, b.formulaId], ["B2", "2026-02-03", "Fixed", 4, "2026-01-09", "f"]);
    assert.deepEqual([oil.price, oil.quantity], ["77", "9"], "the oil keeps its figures");
    assert.match(String(oil.name), /Batch B2$/);
    await actions.deleteBatchDirect(id);
  }
});

test("a formula changed since does not change the batch", async () => {
  const id = await recorded();
  lines = [["s", 100, 90]];
  assert.deepEqual(await change(id, { volumeMl: "100" }), { ok: true });
  assert.deepEqual(stock(), { m: 99.8, s: 0, eth: 420, "m:10": 0 });
  assert.deepEqual((db.batches.get(id)!.deductions as Move[]).map((d) => d.cost && round(d.cost)), [20, 0.4, undefined, 1.6]);
});

test("a batch recorded without touching stock stays that way at any size", async () => {
  const id = await recorded({ skipStock: "1" });
  const oil = db.inspired_oils.get(`batch-${id}`)!;
  oil.price = "30";
  assert.deepEqual(await change(id, { units: "3" }), { ok: true });
  assert.deepEqual([stock(), taken(id), db.history], [start, [], []]);
  assert.deepEqual([Number(oil.quantity), oil.price], [30, "30"], "a price typed on the oil is not wiped");
});

test("a weighed batch split into 10 units keeps its grams and its oil's strength", async () => {
  const w = await weigh();
  assert.ok(w.ok);
  const id = w.batchId!;
  const b = db.batches.get(id)!;
  const oil = db.inspired_oils.get(`batch-${id}`)!;
  for (const marked of [true, false]) {
    // One weighed before the mark existed is known by its notes, and gets the mark.
    if (!marked) oil.concentrateOnly = "false";
    const total = Number(b.volumeMl) * Number(b.units);
    const [before, was] = [still(id), [oil.concentratePercent, oil.quantity]];
    assert.deepEqual(await change(id, { units: marked ? "10" : "7", volumeMl: "500", concentration: "20", packagingCost: "3", notes: marked ? String(b.notes) : "Bottled" }), { ok: true });
    assert.deepEqual(still(id), before);
    assert.equal(round(Number(b.volumeMl) * Number(b.units)), round(total));
    assert.deepEqual([Number(b.units), Number(b.concentration)], [marked ? 10 : 7, 100]);
    assert.deepEqual([oil.concentratePercent, oil.quantity], was);
    assert.equal(String(oil.concentrateOnly), "true");
  }
});

test("the same save sent twice moves stock once", async () => {
  const id = await recorded();
  const fd = () => form({ id, rev, volumeMl: "100" });
  const rev = revOf(id);
  assert.deepEqual(await actions.updateBatch(fd()), { ok: true });
  const before = structuredClone(db);
  assert.deepEqual(await actions.updateBatch(fd()), { ok: false, error: "Somebody changed this batch while you had it open. Copy what you need, then reload to see their version." });
  assert.deepEqual(db, before);
  assert.deepEqual(await actions.updateBatch(form({ id: "gone", rev })), { ok: false, error: "This batch no longer exists." });
});

test("a blank or zero size is refused in words", async () => {
  const id = await recorded();
  const before = structuredClone(db);
  const bad = ["volumeMl", "concentration", "density", "units"].flatMap((k) => ["", "0", "-1"].map((v) => ({ [k]: v })));
  assert.deepEqual(await change(id, { concentration: "200" }), { ok: false, error: "The strength cannot be above 100%." });
  for (const over of [...bad, { units: "1.5" }] as Record<string, string>[]) {
    assert.deepEqual(await change(id, over), { ok: false, error: "Volume, concentration and density must be above 0, and units a whole number of 1 or more." }, JSON.stringify(over));
  }
  assert.deepEqual(await change(id, { code: " " }), { ok: false, error: "Enter a batch code." });
  assert.deepEqual(db, before);
});
