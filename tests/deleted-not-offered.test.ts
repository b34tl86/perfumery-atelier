import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";

const read = (...p: string[]) => fs.readFileSync(path.join(__dirname, "..", "src", ...p), "utf8");

/* Pages load deleted records so an old formula still resolves. A list to pick from leaves them out. */

test("deleted formulas and accords are not offered to plan, make or compare", () => {
  const shopping = read("components", "ShoppingClient.tsx");
  assert.match(shopping, /const formulaOptions = live\(formulas\)\.filter/);
  assert.match(shopping, /const accordOptions = live\(accords\)\.filter/);
  assert.match(read("components", "ProductionClient.tsx"), /formulas\.filter\(\(f\) => !f\.deletedAt \|\| f\.id === formulaId\)\.map/);
  assert.match(read("app", "formulas", "compare", "page.tsx"), /items=\{formulas\.filter\(\(f\) => !f\.deletedAt\)\}/);
});

test("a plan buys the live copy of a deleted material, and says when there is none", () => {
  const shopping = read("components", "ShoppingClient.tsx");
  assert.match(shopping, /const material = liveCopyOf\(line\.ingredient, ingredients\) \?\? line\.ingredient;\s+const n = touch\(material\);/);
  assert.match(shopping, /if \(material\.deletedAt && !n\.reasons\.includes\("Deleted material"\)\) n\.reasons\.push\("Deleted material"\);/);
});
