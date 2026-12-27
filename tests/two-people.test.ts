import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test, { beforeEach } from "node:test";
import { neonConfig } from "@neondatabase/serverless";
import type { Ingredient } from "../src/db/schema";
import { toDraft, toFormData } from "../src/lib/materialDraft";

/*
 * Two people at the same record: a save never puts back an old stock figure,
 * and one made on an older copy is refused in the write itself.
 */

process.env.DATABASE_URL = "postgresql://u:p@db.test/x";
const stub = (name: string, exports: object) => {
  const id = require.resolve(name);
  require.cache[id] = { id, filename: id, loaded: true, exports } as NodeJS.Module;
};
const allowed = async () => ({ role: "member", permissions: "{}" });
stub("server-only", {});
stub("next/cache", { revalidatePath: () => {}, unstable_cache: (fn: unknown) => fn });
stub("next/navigation", {
  redirect: (to: string) => {
    throw new Error(`redirect ${to}`);
  },
});
stub("../src/lib/auth", { requireAccess: allowed, requireAny: allowed, requireOwner: allowed, requireSession: allowed, permissionsOf: () => ({}), isOwner: () => true });
stub("../src/lib/fx", { getRates: async () => ({}) });

type Statement = { query: string; params: string[] };
/** Everything sent that writes. No row is ever found, as when somebody else saved first. */
let writes: Statement[];
beforeEach(() => {
  writes = [];
});
neonConfig.fetchFunction = async (_url: string, init: { body: string }) => {
  const body = JSON.parse(init.body) as Statement & { queries?: Statement[] };
  const run = (s: Statement) => {
    if (!/^\s*select/i.test(s.query)) writes.push(s);
    // The library's marks: one row, as the database always gives.
    if (/xmin/.test(s.query)) return { fields: [{ name: "ingredients", dataTypeID: 25 }], rows: [["m"]], command: "SELECT", rowCount: 1 };
    return { fields: [], rows: [], command: "SELECT", rowCount: 0 };
  };
  return new Response(JSON.stringify(body.queries ? { results: body.queries.map(run) } : run(body)));
};

/* eslint-disable @typescript-eslint/no-require-imports */
const actions = require("../src/app/actions/index") as typeof import("../src/app/actions/index");
/* eslint-enable @typescript-eslint/no-require-imports */

const material = { id: "m", rev: "v1", name: "M", owned: true, stockG: 100, dilutions: [10], suppliers: [], tags: [], descriptors: [], lotNumber: "L", notes: "" } as unknown as Ingredient;
const opened = { draft: toDraft(material), rev: "v1" };
const edited = (over: object) => toFormData({ ...opened.draft, ...over }, "m", opened);
const form = (fields: Record<string, string>) => {
  const fd = new FormData();
  for (const [k, v] of Object.entries(fields)) fd.set(k, v);
  return fd;
};
/** What an UPDATE sets, without what it looks for or gives back. */
const setOf = (query: string) => /\bset\b([\s\S]*?)\bwhere\b/i.exec(query)![1];

test("a note corrected on a material sends no stock, status or strengths, and writes none", async () => {
  const fd = edited({ notes: "corrected" });
  for (const key of ["stockG", "stockWas", "owned", "dilutions", "dilutionsWas"]) assert.ok(!fd.has(key), key);
  await actions.saveIngredient(fd);
  assert.equal(writes.length, 1);
  assert.match(writes[0].query, /^update "ingredients"/);
  assert.doesNotMatch(setOf(writes[0].query), /stock_g|owned|dilutions|last_used_at/);
});

test("a stock figure that was changed is a correction to the stock there now, with its history", async () => {
  await actions.saveIngredient(edited({ stockG: "120" }));
  assert.equal(writes.length, 2);
  assert.match(writes[0].query, /UPDATE "ingredients"[\s\S]*b\.stock_g \+ [\s\S]*FOR UPDATE[\s\S]*INSERT INTO "stock_transactions"/);
  assert.ok(writes[0].params.includes("v1"), "only on the version that was open");
  assert.doesNotMatch(setOf(writes[1].query), /stock_g|owned/);
  // Status alone goes with the figure: a wishlist material holds none.
  assert.deepEqual(["owned", "stockG", "stockWas"].map((k) => edited({ owned: false }).get(k)), ["0", "100", "100"]);
});

test("an oil's bought amount and price are written only when they were sent", async () => {
  await actions.saveInspiredOil(form({ id: "o", name: "Oil" }));
  assert.doesNotMatch(/do update set([\s\S]*)/.exec(writes[0].query)![1], /"quantity"|"price"/);
  await actions.saveInspiredOil(form({ id: "o", name: "Oil", quantity: "50", price: "9" }));
  assert.match(/do update set([\s\S]*)/.exec(writes[1].query)![1], /"quantity"[\s\S]*"price"/);
});

test("a save on an older copy is refused by the write itself, and never adds a row", async () => {
  const saves: [string, () => Promise<unknown>][] = [
    ["material", () => actions.saveIngredient(edited({ notes: "x", stockG: "1", dilutions: [20, 10] }))],
    ["accord", () => actions.saveAccord(form({ id: "a", name: "A", components: "[]", rev: "v1" }))],
    ["formula", () => actions.saveFormula(form({ id: "f", name: "F", components: "[]", rev: "v1" }))],
    ["formula", () => actions.saveFormulaMeta(form({ id: "f", brief: "B", rev: "v1" }))],
  ];
  for (const [what, save] of saves) {
    writes = [];
    assert.deepEqual(await save(), { ok: false, error: `Somebody changed this ${what} while you had it open. Copy what you need, then reload to see their version.` });
    assert.ok(writes.length > 0);
    for (const { query, params } of writes) {
      assert.match(query, /updated_at|to_jsonb/, `${what} checks its version`);
      assert.ok(params.includes("v1"));
      assert.doesNotMatch(query, new RegExp(`^insert into "${what}s?"`));
    }
  }
});

test("an update leaves alone what its form does not have", async () => {
  await actions.saveAccord(form({ id: "a", name: "A", components: "[]", rev: "v1" }));
  await actions.saveFormula(form({ id: "f", name: "F", components: "[]", rev: "v1" }));
  for (const { query } of writes) assert.deepEqual([...setOf(query).matchAll(/"(\w+)" =/g)].map((m) => m[1]).sort(), ["components", "name", "updated_at"]);
});

test("a new record is added without a version", async () => {
  await assert.rejects(actions.saveFormula(form({ name: "F", components: "[]" })), /redirect \/formulas\//);
  await actions.saveAccord(form({ name: "A", components: "[]" }));
  await actions.saveIngredient(toFormData(toDraft(null), null));
  assert.deepEqual(writes.map((w) => /^\s*(insert into|update) "(\w+)"/i.exec(w.query)!.slice(1).join(" ").toLowerCase()), ["insert into formulas", "insert into accords", "insert into ingredients", "update settings"]);
});

test("a form that was refused is not emptied", () => {
  for (const file of ["FormulaMeta.tsx", "AccordMeta.tsx", "LibraryClient.tsx", "ProductionClient.tsx"]) {
    assert.match(fs.readFileSync(path.join(__dirname, "..", "src", "components", file), "utf8"), /onReset=\{\(e\) => e\.preventDefault\(\)\}/, file);
  }
});

test("a line changed while a save is running is still unsaved when it finishes", () => {
  for (const file of ["FormulaBench.tsx", "AccordBench.tsx"]) {
    const source = fs.readFileSync(path.join(__dirname, "..", "src", "components", file), "utf8");
    const clears = source.split("\n").filter((line) => line.includes("setDirty(false)"));
    assert.equal(clears.length, 1, file);
    assert.match(clears[0], /if \(latest\.current(\.components)? === components\b.*\) setDirty\(false\);/, file);
  }
});
