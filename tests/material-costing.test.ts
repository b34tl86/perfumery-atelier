import assert from "node:assert/strict";
import test from "node:test";
import { calculateMaterialPurchase, calculateMaterialShortfall } from "../src/lib/material-costing";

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
