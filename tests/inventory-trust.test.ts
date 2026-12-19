import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { isRetestDue } from "../src/lib/benchCounts";

const read = (...p: string[]) => fs.readFileSync(path.join(__dirname, "..", "src", ...p), "utf8").replace(/\r\n/g, "\n");

test("a retest is due inside the window or once passed, never for a missing or unreadable date", () => {
  const now = Date.parse("2026-12-19T00:00:00Z");
  assert.equal(isRetestDue({ expiryDate: "2026-12-01" }, 30, now), true, "already passed");
  assert.equal(isRetestDue({ expiryDate: "2027-01-10" }, 30, now), true, "inside the window");
  assert.equal(isRetestDue({ expiryDate: "2027-03-01" }, 30, now), false, "outside the window");
  assert.equal(isRetestDue({ expiryDate: null }, 30, now), false);
  assert.equal(isRetestDue({ expiryDate: "soon" }, 30, now), false);
});

test("drawing stock for a batch stamps when the material was last used", () => {
  const stock = read("lib", "stock.ts");
  assert.ok(/last_used_at\s*=\s*CASE WHEN/.test(stock), "the stock update sets last_used_at on a draw");
});

test("the Bench lists materials due a retest, using the Settings window", () => {
  const bench = read("components", "BenchDashboard.tsx");
  assert.ok(bench.includes("isRetestDue(") && bench.includes("retestWindowDays"));
  assert.ok(read("app", "page.tsx").includes("retestWindowDays={retestWindowDays}"));
  assert.ok(read("components", "IngredientsClient.tsx").includes("isRetestDue("), "Materials and the Bench share one rule");
});
