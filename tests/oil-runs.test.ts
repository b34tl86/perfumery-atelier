import assert from "node:assert/strict";
import test, { beforeEach } from "node:test";
import { neonConfig } from "@neondatabase/serverless";
import { getTableColumns } from "drizzle-orm";
import type { PgTable } from "drizzle-orm/pg-core";
import { deletedBottles, ingredients, inspiredOilRuns, inspiredOils } from "../src/db/schema";

process.env.DATABASE_URL = "postgresql://u:p@db.test/x";

/** Stands in for the database: one oil, two materials and the runs, moved the way the real statements move them. */
type Oil = { id: string; name: string; quantity: number; usedQuantity: number; concentrateOnly: boolean; deletedAt: string | null };
let oil: Oil;
let stock: Record<string, number>;
let runs: Map<string, Record<string, unknown>>;
let writes: string[];
/** Deleted runs, kept as they were. */
let gone: Map<string, Record<string, unknown>>;
/** A statement matching this is refused, as when the connection drops there. */
let dropAt: RegExp | null;
let batchCodes: string[] = [];
let oilCode = "";
/** Bottles that left the run. */
let left = 0;

beforeEach(() => {
  oil = { id: "oil1", name: "Elysium", quantity: 100, usedQuantity: 80, concentrateOnly: false, deletedAt: null };
  stock = { fix: 10, eth: 500 };
  runs = new Map();
  gone = new Map();
  writes = [];
  dropAt = null;
  left = 0;
  batchCodes = [];
  oilCode = "OIL-YYYYMMDD-####";
});

/** A row as the driver sends it: values in column order, everything as text. */
const row = (table: PgTable, values: Record<string, unknown>) =>
  Object.keys(getTableColumns(table)).map((k) => {
    const v = values[k];
    return v == null ? null : typeof v === "object" ? JSON.stringify(v) : typeof v === "boolean" ? (v ? "t" : "f") : String(v);
  });
const material = (id: string, name: string, type: string) => row(ingredients, { id, name, type, owned: true, stockG: stock[id], pricePerG: 1 });
let lastMoved: Record<string, number> = {};
const byColumn = Object.fromEntries(Object.entries(getTableColumns(inspiredOilRuns)).map(([key, c]) => [c.name, key]));

type Statement = { query: string; params: string[] };

/** One request. Several statements sent together are one transaction: a refusal puts everything back. */
neonConfig.fetchFunction = async (_url: string, init: { body: string }) => {
  const body = JSON.parse(init.body) as Statement & { queries?: Statement[] };
  const before = structuredClone({ oil, stock, runs, gone });
  try {
    return new Response(JSON.stringify(body.queries ? { results: body.queries.map(answer) } : answer(body)));
  } catch (e) {
    ({ oil, stock, runs, gone } = before);
    return new Response(JSON.stringify({ message: (e as Error).message }), { status: 400 });
  }
};

function answer({ query, params }: Statement) {
  if (dropAt?.test(query)) throw new Error("connection lost");
  if (/^SELECT 1 \/ \(CASE WHEN [\s\S]*= 0 THEN/.test(query)) {
    if (left) throw new Error("division by zero");
    return { fields: [], rows: [], command: "SELECT", rowCount: 0 };
  }
  if (/"deleted_bottles"/.test(query)) {
    const id = params.find((p) => runs.has(p) || gone.has(p)) ?? "";
    if (/^SELECT 1 \//.test(query) && !gone.has(id)) throw new Error("division by zero");
    if (/^\s*INSERT INTO "deleted_bottles"/.test(query)) gone.set(id, { ...runs.get(id)! });
    if (/^\s*INSERT INTO "inspired_oil_runs"/.test(query)) runs.set(id, { ...gone.get(id)! });
    if (/^delete/.test(query)) gone.delete(id);
    const kept = gone.get(id);
    const record = kept && Object.fromEntries(Object.entries(getTableColumns(inspiredOilRuns)).map(([k, c]) => [c.name, /units|Ml$/.test(k) ? Number(kept[k]) : k === "deductions" && typeof kept[k] === "string" ? JSON.parse(kept[k]) : kept[k]]));
    const rows = /^select .*"record"/.test(query) && kept ? [row(deletedBottles, { id, kind: "oil_run", record, deletedAt: "2026-12-31 00:00:00+00" })] : /^select "record"->>'code'/.test(query) ? [...gone.values()].map((g) => [String(g.code)]).filter(([c]) => c.startsWith(params[0])) : [];
    return { fields: (rows[0] ?? []).map((_, i) => ({ name: `c${i}`, dataTypeID: 25 })), rows, command: "SELECT", rowCount: rows.length };
  }
  // The run is there, as it was read, or with at least the bottles that left it.
  if (/^SELECT 1 \/ \(CASE WHEN EXISTS/.test(query)) {
    const run = runs.get(params[0]);
    if (!run || (/l\.units >=/.test(query) ? Number(run.units) < left : Number(run.units) !== Number(params[1]))) throw new Error("division by zero");
    return { fields: [], rows: [], command: "SELECT", rowCount: 0 };
  }
  // A statement that depends on the run does nothing once the run is gone.
  if (/EXISTS/.test(query) && !params.some((p) => runs.has(p))) return { fields: [], rows: [], command: "SELECT", rowCount: 0 };
  if (!/^\s*select/i.test(query)) writes.push(query);
  let rows: unknown[][] = [];
  let names: string[] = [];
  if (/^select .* from "inspired_oils"/.test(query)) rows = params[0] === oil.id ? [row(inspiredOils, oil)] : [];
  else if (/^select "code" from "(batches|inspired_oil_runs)"/.test(query)) {
    const codes = /"batches"/.test(query) ? batchCodes : [...runs.values()].map((r) => String(r.code));
    rows = codes.filter((c) => c.startsWith(params[0])).map((c) => [c]);
  } else if (/^select "oil_code" from "settings"/.test(query)) {
    rows = [[oilCode]];
  } else if (/^select .* from "bottle_moves"/.test(query)) rows = left ? [[String(left)]] : [];
  else if (/^select .* from "ingredients"/.test(query)) rows = [material("fix", "Fixateur 505", "aroma-chemical"), material("eth", "Ethanol 96°", "solvent")];
  else if (/^select .* from "inspired_oil_runs"/.test(query)) rows = runs.has(params[0]) ? [row(inspiredOilRuns, runs.get(params[0])!)] : [];
  else if (/^insert into "inspired_oil_runs"/.test(query)) {
    const columns = [...query.match(/\(([^)]*)\) values/)![1].matchAll(/"(\w+)"/g)].map((m) => m[1]);
    for (const each of query.match(/values \((.*)\)$/)![1].split("), (")) {
      const values = each.split(", ");
      const run = Object.fromEntries(columns.map((c, i) => [byColumn[c], values[i].startsWith("$") ? params[Number(values[i].slice(1)) - 1] : null]));
      runs.set(String(run.id), { ...run, createdAt: "2026-12-24 00:00:00+00" });
    }
  } else if (/^update "inspired_oil_runs"/.test(query)) {
    const run = runs.get(params[params.length - 1])!;
    for (const m of query.matchAll(/"(\w+)" = \$(\d+)/g)) if (byColumn[m[1]] !== "id") run[byColumn[m[1]]] = params[Number(m[2]) - 1];
  } else if (/^delete from "inspired_oil_runs"/.test(query)) {
    const run = runs.get(params[0]);
    runs.delete(params[0]);
    rows = run ? [row(inspiredOilRuns, run)] : [];
  } else if (/taken/.test(query) && /UPDATE "inspired_oils"/.test(query)) {
    const before = oil.usedQuantity;
    oil.usedQuantity = Math.max(before, Math.min(oil.quantity, before + Number(params[0])));
    [names, rows] = [["taken"], [[oil.usedQuantity - before]]];
    const run = runs.get(params[params.length - 1]);
    if (run) run.takenOilMl = oil.usedQuantity - before;
  } else if (/jsonb_array_elements/.test(query)) {
    const planned = JSON.parse(params.find((p) => p.startsWith("["))!) as { ingredientId: string }[];
    runs.get(params[params.length - 1])!.deductions = planned.map((m) => ({ ...m, takenG: lastMoved[m.ingredientId] ?? 0 }));
  } else if (/UPDATE "inspired_oils"/.test(query)) oil.usedQuantity = Math.max(0, oil.usedQuantity - Number(params[0]));
  else if (/^update "inspired_oils"/.test(query)) oil.usedQuantity = oil.quantity - Number(params[0]);
  else if (/UPDATE "ingredients"/.test(query)) {
    names = ["id", "stock_g", "moved"];
    lastMoved = {};
    for (let i = 0; i + 1 < params.length && params[i] in stock; i += 2) {
      const before = stock[params[i]];
      stock[params[i]] = Math.max(0, before + Number(params[i + 1]));
      lastMoved[params[i]] = before - stock[params[i]];
      rows.push([params[i], stock[params[i]], stock[params[i]] - before]);
    }
  }
  const width = rows[0]?.length ?? 0;
  const fields = Array.from({ length: width }, (_, i) => ({ name: names[i] ?? `c${i}`, dataTypeID: names[i] && names[i] !== "id" ? 701 : /^[tf]$/.test(String(rows[0][i])) ? 16 : 25 }));
  return { fields, rows, command: "SELECT", rowCount: rows.length };
}

const lib = () => import("../src/lib/oilRuns");
const near = (a: number, b: number, message?: string) => assert.ok(Math.abs(a - b) < 1e-9, message ?? `${a} is not ${b}`);
const input = ({ units = 1, volumeMl = 50, ...over }: { units?: number; volumeMl?: number; [key: string]: unknown } = {}) => ({
  inspiredOilId: "oil1",
  sizes: [{ units, volumeMl }],
  concentratePercent: 30,
  additives: [{ ingredientId: "fix", percentage: 2 }],
  ...over,
});
/** Records a run that has to succeed. */
const record = async (over = {}) => {
  const res = await (await lib()).recordOilRun(input(over));
  assert.ok(res.ok, res.ok ? "" : res.error);
  return { ...res, id: res.ids[0] };
};

test("a run takes oil, additives and alcohol, and undo gives the same back", async () => {
  const { undoOilRun } = await lib();
  const res = await record();
  near(oil.usedQuantity, 95);
  near(stock.fix, 9);
  near(stock.eth, 500 - 34 * 0.81);
  assert.equal(Number(runs.get(res.id)!.takenOilMl), 15, "the run keeps what the oil gave");
  assert.deepEqual(await undoOilRun(res.id), { ok: true });
  near(oil.usedQuantity, 80);
  near(stock.fix, 10);
  near(stock.eth, 500);
  assert.equal(runs.size, 0);
});

const SIZES = [{ units: 1, volumeMl: 10 }, { units: 2, volumeMl: 20 }];

test("a production in two sizes is one code and two runs, each with what it took", async () => {
  const { undoOilRun } = await lib();
  const res = await record({ sizes: SIZES, date: "2026-12-31" });
  assert.equal(res.ids.length, 2);
  assert.deepEqual([...runs.values()].map((r) => [r.code, Number(r.units), Number(r.volumeMl), Number(r.takenOilMl)]), [["OIL-20261231-0001", 1, 10, 3], ["OIL-20261231-0001", 2, 20, 12]]);
  near(res.takenOilMl, 15);
  near(oil.usedQuantity, 95);
  near(stock.fix, 9);
  near(stock.eth, 500 - 34 * 0.81);
  assert.equal((await record({ date: "2026-12-31", volumeMl: 1 })).code, "OIL-20261231-0002", "the next production is the next number");
  await undoOilRun(res.ids[1]);
  near(oil.usedQuantity, 83.3);
  assert.ok(runs.has(res.ids[0]), "the other size stays");
});

test("when the oil runs out between two sizes, each keeps only what it got", async () => {
  await record({ sizes: [{ units: 1, volumeMl: 50 }, { units: 1, volumeMl: 30 }] });
  assert.deepEqual([...runs.values()].map((r) => Number(r.takenOilMl)), [15, 5]);
  assert.equal(oil.usedQuantity, 100);
});

test("a deleted run is kept, and restoring it takes its oil and materials again", async () => {
  const { restoreOilRun, undoOilRun } = await lib();
  const res = await record({ date: "2026-12-31" });
  const was = { ...runs.get(res.id)! };
  await undoOilRun(res.id);
  assert.deepEqual([runs.size, [...gone.keys()]], [0, [res.id]]);
  assert.equal((await record({ date: "2026-12-31", skipStock: true })).code, "OIL-20261231-0002", "its code stays its own");
  const both = await Promise.all([restoreOilRun(res.id), restoreOilRun(res.id)]);
  assert.deepEqual(both.filter((r) => !r.ok), [{ ok: false, error: "These bottles are no longer in Deleted items." }], "restored once");
  near(oil.usedQuantity, 95);
  near(stock.fix, 9);
  near(stock.eth, 500 - 34 * 0.81);
  assert.equal(gone.size, 0);
  const is = runs.get(res.id)!;
  assert.deepEqual([is.code, is.date, Number(is.units), Number(is.volumeMl), Number(is.takenOilMl)], [was.code, was.date, 1, 50, 15]);
});

test("a run recorded without stock is restored without stock", async () => {
  const { restoreOilRun, undoOilRun } = await lib();
  const res = await record({ skipStock: true });
  await undoOilRun(res.id);
  assert.deepEqual(await restoreOilRun(res.id), { ok: true });
  assert.deepEqual([oil.usedQuantity, stock, runs.size], [80, { fix: 10, eth: 500 }, 1]);
});

test("a run that empties the oil gives back only what it took", async () => {
  const { undoOilRun } = await lib();
  const res = await record({ units: 2 });
  assert.equal(res.takenOilMl, 20, "30 ml needed, 20 ml left");
  assert.equal(oil.usedQuantity, 100);
  await undoOilRun(res.id);
  assert.equal(oil.usedQuantity, 80);
});

test("a run whose bottles left it cannot be undone, and gives nothing back", async () => {
  const { undoOilRun } = await lib();
  const res = await record();
  left = 1;
  const undone = await undoOilRun(res.id);
  assert.ok(!undone.ok && /already recorded as used/.test(undone.error));
  near(oil.usedQuantity, 95);
  near(stock.fix, 9);
  assert.equal(runs.size, 1);
});

test("bottles without a typed code get the form in Settings, once a day each", async () => {
  assert.equal((await record({ date: "2026-12-31" })).code, "OIL-20261231-0001");
  assert.equal((await record({ date: "2026-12-31" })).code, "OIL-20261231-0002");
  assert.equal((await record({ code: " My code " })).code, "My code");
  oilCode = "MR-YYYY";
  batchCodes = ["MR-2026"];
  assert.equal((await record({ date: "2026-12-31" })).code, "MR-2026-2", "a batch has that code already");
});

const correction = (over = {}) => ({ code: "OIL-1", date: "2026-12-30", units: 1, volumeMl: 50, ...over });

test("correcting a run moves only the difference, and undo still gives all of it back", async () => {
  const { editOilRun, undoOilRun } = await lib();
  const res = await record();
  assert.deepEqual(await editOilRun(res.id, correction({ volumeMl: 60 })), { ok: true });
  near(oil.usedQuantity, 98);
  near(stock.fix, 8.8);
  near(stock.eth, 500 - 34 * 0.81 * 1.2);
  const run = runs.get(res.id)!;
  assert.deepEqual([run.code, run.date, Number(run.volumeMl)], ["OIL-1", "2026-12-30", 60]);
  near(Number(run.oilUsedMl), 18);
  await undoOilRun(res.id);
  near(oil.usedQuantity, 80);
  near(stock.fix, 10);
  near(stock.eth, 500);
});

test("a run that ran the oil dry gives back what it took when it gets smaller", async () => {
  const { editOilRun } = await lib();
  const res = await record({ units: 2 });
  assert.equal(oil.usedQuantity, 100);
  await editOilRun(res.id, correction({ units: 1 }));
  near(oil.usedQuantity, 95);
  near(Number(runs.get(res.id)!.takenOilMl), 15);
});

test("a new code or date alone, or a run recorded without stock, moves nothing", async () => {
  const { editOilRun } = await lib();
  const res = await record();
  const apart = await record({ skipStock: true });
  writes = [];
  assert.deepEqual(await editOilRun(res.id, correction()), { ok: true });
  assert.deepEqual(await editOilRun(apart.id, correction({ units: 3 })), { ok: true });
  assert.ok(!writes.some((q) => /UPDATE "(ingredients|inspired_oils)"/.test(q)));
  near(Number(runs.get(apart.id)!.oilUsedMl), 45);
});

test("a correction that cannot stand changes nothing", async () => {
  const { editOilRun, undoOilRun } = await lib();
  const res = await record({ units: 2, volumeMl: 10 });
  left = 2;
  const refused = async (over: object, error: RegExp) => {
    const r = await editOilRun(res.id, correction({ units: 2, volumeMl: 10, ...over }));
    assert.ok(!r.ok && error.test(r.error), JSON.stringify(r));
  };
  await refused({ units: 1 }, /2 bottles from this batch are already recorded as used/);
  await refused({ units: 0 }, /whole number/);
  await refused({ volumeMl: 0 }, /more than 0 ml/);
  await refused({ code: " " }, /Enter a code/);
  await refused({ date: "soon" }, /Enter a date/);
  near(oil.usedQuantity, 86);
  assert.equal(Number(runs.get(res.id)!.units), 2);
  left = 0;
  await undoOilRun(res.id);
  await refused({}, /no longer exists/);
});

test("undone while it is being corrected, a run gives back what it took once", async () => {
  const { editOilRun, undoOilRun } = await lib();
  const res = await record();
  await Promise.all([undoOilRun(res.id), editOilRun(res.id, correction({ volumeMl: 60 }))]);
  if (runs.size) await undoOilRun(res.id);
  near(oil.usedQuantity, 80);
  near(stock.fix, 10);
  near(stock.eth, 500);
});

test("undoing twice returns stock once", async () => {
  const { undoOilRun } = await lib();
  const res = await record();
  const both = await Promise.all([undoOilRun(res.id), undoOilRun(res.id)]);
  assert.deepEqual(both.filter((r) => !r.ok), [{ ok: false, error: "This run was already undone." }]);
  near(oil.usedQuantity, 80);
  near(stock.fix, 10);
  near(stock.eth, 500);
});

for (const [where, at] of [
  ["the oil", /UPDATE "inspired_oils"/],
  ["the materials", /UPDATE "ingredients"/],
  ["the stock history", /insert into "?stock_transactions/i],
] as const) {
  test(`a connection lost at ${where} leaves a run all done or not done at all`, async () => {
    const { editOilRun, recordOilRun, restoreOilRun, undoOilRun } = await lib();
    dropAt = at;
    await assert.rejects(recordOilRun(input()));
    await assert.rejects(recordOilRun(input({ sizes: SIZES })));
    assert.deepEqual([oil.usedQuantity, stock, runs.size], [80, { fix: 10, eth: 500 }, 0], "a failed run took nothing");

    dropAt = null;
    const res = await record();
    dropAt = at;
    await assert.rejects(editOilRun(res.id, correction({ volumeMl: 60 })));
    assert.equal(Number(runs.get(res.id)!.volumeMl), 50, "a failed correction changed nothing");
    await assert.rejects(undoOilRun(res.id));
    assert.equal(runs.size, 1, "a failed undo keeps the run, so it can be tried again");
    near(oil.usedQuantity, 95);
    assert.equal(gone.size, 0, "and is not in Deleted items");
    dropAt = null;
    assert.deepEqual(await undoOilRun(res.id), { ok: true });
    near(oil.usedQuantity, 80);
    near(stock.fix, 10);
    near(stock.eth, 500);
    dropAt = at;
    await assert.rejects(restoreOilRun(res.id));
    assert.deepEqual([runs.size, gone.size], [0, 1], "a failed restore leaves it in Deleted items");
    near(oil.usedQuantity, 80);
  });
}

test("an oil edited below what was used takes nothing and loses nothing", async () => {
  oil.quantity = 50;
  const res = await record();
  assert.equal(res.takenOilMl, 0);
  assert.equal(oil.usedQuantity, 80);
  assert.ok(writes.some((q) => /GREATEST\(o\.used_quantity, LEAST\(o\.quantity, o\.used_quantity \+ \$1/.test(q)), "the statement itself holds the floor");
});

test("skipping stock records the run and moves nothing", async () => {
  const res = await record({ skipStock: true });
  assert.deepEqual([res.takenOilMl, runs.size, oil.usedQuantity], [0, 1, 80]);
  assert.ok(!writes.some((q) => /UPDATE "ingredients"/.test(q)));
});

test("setting what is left changes only what was used", async () => {
  const { setOilLeft } = await lib();
  assert.deepEqual(await setOilLeft("oil1", 35), { ok: true });
  assert.deepEqual([oil.usedQuantity, oil.quantity], [65, 100]);
  writes = [];
  for (const bad of [-1, 101, NaN]) assert.deepEqual(await setOilLeft("oil1", bad), { ok: false, error: "Enter an amount from 0 to 100 ml." });
  assert.deepEqual(writes, []);
});

test("a weighed batch's oil can be bottled", async () => {
  Object.assign(oil, { id: "batch-1", concentrateOnly: true });
  await record({ inspiredOilId: "batch-1" });
});

test("a refused run writes nothing", async () => {
  const { recordOilRun } = await lib();
  const refused = async (over: Record<string, unknown>, error: string) => assert.deepEqual(await recordOilRun(input(over)), { ok: false, error });
  await refused({ concentratePercent: 99 }, "Oil and additives come to more than 100%.");
  await refused({ sizes: [SIZES[0], { units: 0, volumeMl: 50 }] }, "Units must be a whole number from 1 to 10,000.");
  await refused({ inspiredOilId: "nope" }, "Inspired oil not found.");
  oil.deletedAt = "2026-12-01 00:00:00+00";
  await refused({}, "Inspired oil not found.");
  Object.assign(oil, { id: "batch-1", deletedAt: null });
  await refused({ inspiredOilId: "batch-1" }, "A batch's bottles are recorded in Production.");
  assert.deepEqual(writes, []);
});
