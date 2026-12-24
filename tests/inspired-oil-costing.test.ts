import assert from "node:assert/strict";
import test from "node:test";
import {
  calculateTargetSellPrice,
  isValidTargetGrossMargin,
  marginFromProfit,
  profitFromMargin,
} from "../src/lib/inspired-oil-costing";

test("target sell price solves for gross margin on the selling price", () => {
  assert.equal(calculateTargetSellPrice(100, 0), 100);
  assert.equal(calculateTargetSellPrice(100, 50), 200);
  assert.ok(Math.abs((calculateTargetSellPrice(100, 70) ?? 0) - 100 / 0.3) < 1e-10);
});

test("profit on top of cost prices the bottle, 100% and over included", () => {
  const sell = (profit: number) => calculateTargetSellPrice(20, marginFromProfit(profit));
  assert.equal(sell(0), 20);
  assert.equal(sell(100), 40);
  assert.ok(Math.abs((sell(150) ?? 0) - 50) < 1e-9);
  assert.ok(Math.abs((sell(1000) ?? 0) - 220) < 1e-9);
  assert.equal(sell(-1), null);
});

test("a saved margin reads as profit on cost, and what was typed reads back the same", () => {
  assert.equal(profitFromMargin(70), 233.33);
  assert.equal(profitFromMargin(0), 0);
  for (const typed of [50, 100, 150, 233.33, 1000]) assert.equal(profitFromMargin(marginFromProfit(typed)), typed);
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
