import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { PgDialect } from "drizzle-orm/pg-core";
import { isRetestDue } from "../src/lib/benchCounts";
import { lastUsedSql } from "../src/lib/lastUsed";

const read = (...p: string[]) => fs.readFileSync(path.join(__dirname, "..", "src", ...p), "utf8").replace(/\r\n/g, "\n");

test("a retest is due inside the window or once passed, never for a missing or unreadable date", () => {
  const now = Date.parse("2026-12-19T00:00:00Z");
  assert.equal(isRetestDue({ expiryDate: "2026-12-01" }, 30, now), true, "already passed");
  assert.equal(isRetestDue({ expiryDate: "2027-01-10" }, 30, now), true, "inside the window");
  assert.equal(isRetestDue({ expiryDate: "2027-03-01" }, 30, now), false, "outside the window");
  assert.equal(isRetestDue({ expiryDate: null }, 30, now), false);
  assert.equal(isRetestDue({ expiryDate: "soon" }, 30, now), false);
});

test("when a material was last used is read from its records, never stored", () => {
  assert.doesNotMatch(read("lib", "stock.ts"), /last_used_at/, "a stored date stays wrong once a batch is deleted or backdated");
  assert.doesNotMatch(read("components", "MaterialModal.tsx"), /lastUsedAt/);
  const { sql: query, params } = new PgDialect().sqlToQuery(lastUsedSql("m1"));
  for (const from of ["batches", "inspired_oil_runs", "stock_transactions"]) assert.ok(query.includes(`FROM "${from}"`), from);
  assert.deepEqual([...new Set(params)], ["m1"]);
});

test("the Bench lists materials due a retest, using the Settings window", () => {
  const bench = read("components", "BenchDashboard.tsx");
  assert.ok(bench.includes("isRetestDue(") && bench.includes("retestWindowDays"));
  assert.ok(read("app", "page.tsx").includes("retestWindowDays={retestWindowDays}"));
  assert.ok(read("components", "IngredientsClient.tsx").includes("isRetestDue("), "Materials and the Bench share one rule");
});
