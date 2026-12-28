import assert from "node:assert/strict";
import test from "node:test";
import { calculateMaterialPurchase, calculateMaterialShortfall, calculatePlannedShortfall, compareCas, compareCost } from "../src/lib/material-costing";

test("owned materials cover demand from stock and replenish to the reorder level", () => {
  assert.equal(
    calculateMaterialShortfall({ requiredG: 12, stockG: 8, reorderG: 5, owned: true }),
    4,
  );
  assert.equal(
    calculateMaterialShortfall({ requiredG: 2, stockG: 8, reorderG: 5, owned: true }),
    0,
  );
  assert.equal(
    calculateMaterialShortfall({ requiredG: 2, stockG: 1, reorderG: 5, owned: true }),
    4,
  );
});

test("unplanned wishlist materials use a 1g minimum independent of supplier ordering", () => {
  assert.equal(
    calculateMaterialShortfall({ requiredG: 0, stockG: 0, reorderG: 0, owned: false }),
    1,
  );
  assert.equal(
    calculateMaterialShortfall({ requiredG: 0, stockG: 0, reorderG: 6, owned: false }),
    6,
  );
});

test("selected supplier pack size determines purchased grams and cost", () => {
  const firstSupplier = { packSizeG: 100, pricePerG: 0.1 };
  const selectedSupplier = { packSizeG: 10, pricePerG: 0.25 };
  const shortfall = calculateMaterialShortfall({
    requiredG: 0,
    stockG: 0,
    reorderG: 0,
    owned: false,
  });

  assert.deepEqual(calculateMaterialPurchase(shortfall, selectedSupplier), {
    packs: 1,
    buyG: 10,
    cost: 2.5,
  });
  assert.deepEqual(calculateMaterialPurchase(12, firstSupplier), {
    packs: 1,
    buyG: 100,
    cost: 10,
  });
});

test("materials without a pack size are priced by their exact shortfall", () => {
  assert.deepEqual(calculateMaterialPurchase(2.5, undefined, 0.4), {
    packs: 0,
    buyG: 2.5,
    cost: 1,
  });
});

test("sorting by cost keeps unpriced materials last both ways", () => {
  const costs = [0, 5, 20, 0, 1];
  assert.deepEqual([...costs].sort((a, b) => compareCost(a, b, true)), [20, 5, 1, 0, 0]);
  assert.deepEqual([...costs].sort((a, b) => compareCost(a, b, false)), [1, 5, 20, 0, 0]);
});

test("sorting by CAS counts in numbers and keeps materials without one last both ways", () => {
  const cas = [null, "8000-27-9", "", "105-87-3", "16409-43-1"];
  assert.deepEqual([...cas].sort((a, b) => compareCas(a, b, false)), ["105-87-3", "8000-27-9", "16409-43-1", null, ""]);
  assert.deepEqual([...cas].sort((a, b) => compareCas(a, b, true)), ["16409-43-1", "8000-27-9", "105-87-3", null, ""]);
});

test("hand-picked grams are bought as typed, on top of any formula shortfall", () => {
  // Picked only: no top-up to the reorder level, no 1 g wishlist minimum.
  assert.equal(
    calculatePlannedShortfall({ requiredG: 0, pickedG: 100, needsTopUp: false, stockG: 2, reorderG: 50, owned: true }),
    100,
  );
  assert.equal(
    calculatePlannedShortfall({ requiredG: 0, pickedG: 100, needsTopUp: false, stockG: 0, reorderG: 0, owned: false }),
    100,
  );
  // A formula needs 60 g it has none of, plus 100 g picked.
  assert.equal(
    calculatePlannedShortfall({ requiredG: 60, pickedG: 100, needsTopUp: true, stockG: 0, reorderG: 0, owned: true }),
    160,
  );
  // Nothing picked: the existing rule, unchanged.
  assert.equal(
    calculatePlannedShortfall({ requiredG: 12, pickedG: 0, needsTopUp: true, stockG: 8, reorderG: 5, owned: true }),
    4,
  );
});
