import assert from "node:assert/strict";
import test from "node:test";
import {
  calculateTargetSellPrice,
  isValidTargetGrossMargin,
} from "../src/lib/inspired-oil-costing";

test("target sell price solves for gross margin on the selling price", () => {
  assert.equal(calculateTargetSellPrice(100, 0), 100);
  assert.equal(calculateTargetSellPrice(100, 50), 200);
  assert.ok(Math.abs((calculateTargetSellPrice(100, 70) ?? 0) - 100 / 0.3) < 1e-10);
});

test("gross margin must be finite and between zero and 100 percent", () => {
  assert.equal(isValidTargetGrossMargin(0), true);
  assert.equal(isValidTargetGrossMargin(99.9), true);
  assert.equal(isValidTargetGrossMargin(100), false);
  assert.equal(isValidTargetGrossMargin(120), false);
  assert.equal(isValidTargetGrossMargin(-1), false);
  assert.equal(isValidTargetGrossMargin(Number.NaN), false);
});

test("invalid margin or cost does not produce a sell price", () => {
  assert.equal(calculateTargetSellPrice(100, 100), null);
  assert.equal(calculateTargetSellPrice(100, -1), null);
  assert.equal(calculateTargetSellPrice(-1, 50), null);
  assert.equal(calculateTargetSellPrice(Number.POSITIVE_INFINITY, 50), null);
});
