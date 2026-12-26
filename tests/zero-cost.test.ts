import { it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { costOr } from "../src/lib/inspired-oil-costing";

it("a cost of 0 is kept; only a missing or blank one takes the default", () => {
  assert.equal(costOr("0", 2.5), 0);
  assert.equal(costOr("3.75", 2.5), 3.75);
  for (const none of [null, "", "  ", "NaN"]) assert.equal(costOr(none, 2.5), 2.5);
  const save = readFileSync("src/app/actions/index.ts", "utf8");
  for (const f of ["bottleCost", "boxCost", "laborCost", "overheadPercent"]) assert.ok(save.includes(`${f}: costOr(formData.get("${f}")`), f);
});
