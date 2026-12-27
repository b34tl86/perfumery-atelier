import assert from "node:assert/strict";
import test from "node:test";
import { shoppingTone, toneUrgency, TONE_COLOUR } from "../src/lib/tone";

const row = (over: Partial<Parameters<typeof shoppingTone>[0]> = {}) => ({
  owned: true,
  stockG: 3,
  skipped: false,
  ordered: false,
  ...over,
});

test("red is for what is owned and has run out", () => {
  assert.equal(shoppingTone(row({ stockG: 0 })), "danger");
});

test("amber is for what is owned and running low", () => {
  assert.equal(shoppingTone(row({ stockG: 3 })), "warn");
});

test("a wishlist item is not an alarm: nothing has run out", () => {
  assert.equal(shoppingTone(row({ owned: false, stockG: 0 })), "neutral");
});

test("ordered and skipped rows are settled, whatever their stock", () => {
  assert.equal(shoppingTone(row({ stockG: 0, ordered: true })), "done");
  assert.equal(shoppingTone(row({ stockG: 0, skipped: true })), "off");
  assert.equal(shoppingTone(row({ stockG: 0, ordered: true, skipped: true })), "off");
});

test("the size of the shortfall does not change the colour", () => {
  // It used to be scaled against the largest shortfall on the page, which
  // turned every row red when all the shortfalls were the same.
  assert.equal(shoppingTone(row({ stockG: 9.9 })), shoppingTone(row({ stockG: 0.1 })));
});

test("sorting by status puts out of stock first, then low, wishlist, ordered and skipped", () => {
  const rows = [row({ skipped: true }), row({ ordered: true }), row({ owned: false }), row(), row({ stockG: 0 })];
  const sorted = rows.map(shoppingTone).sort((a, b) => toneUrgency(b) - toneUrgency(a));
  assert.deepEqual(sorted, ["danger", "warn", "neutral", "done", "off"]);
});

test("every tone has a colour from the app's tokens", () => {
  for (const tone of ["danger", "warn", "neutral", "done", "off"] as const) {
    assert.match(TONE_COLOUR[tone], /^var\(--color-/);
  }
});
