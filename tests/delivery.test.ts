import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import type { Ingredient, SupplierOffer } from "../src/db/schema";
import { DeliveryInput, deliveryWords, lotAfter, priceAfter } from "../src/lib/delivery";
import { toDraft } from "../src/lib/materialDraft";
import { afterDelivery, NOT_ORDERED, NOT_PLANNED, type ShoppingLine } from "../src/lib/shoppingList";

test("the material's lot changes only when its bottle was empty or had none", () => {
  const got = { lot: "B", expiry: "2028-01-01" };
  const after = (stockG: number, lotNumber: string | null, expiryDate: string | null, d: { lot: string | null; expiry: string | null } = got) => lotAfter({ stockG, lotNumber, expiryDate }, d);
  assert.deepEqual(after(5, "A", "2027-01-01"), { lotNumber: "A", expiryDate: "2027-01-01" });
  assert.deepEqual(after(0, "A", "2027-01-01"), { lotNumber: "B", expiryDate: "2028-01-01" });
  assert.deepEqual(after(5, null, null), { lotNumber: "B", expiryDate: "2028-01-01" });
  assert.deepEqual(after(0, "A", "2027-01-01", { lot: null, expiry: null }), { lotNumber: "A", expiryDate: "2027-01-01" }, "nothing entered clears nothing");
});

const offers: SupplierOffer[] = [
  { name: "X", pricePerG: 2, packSizeG: 25, sourceCurrency: "USD", sourceAmount: 13.6, url: "https://x.test", preferred: true },
  { name: "Y", pricePerG: 3, preferred: false },
];
const priced = { suppliers: offers, supplier: "X", pricePerG: 2, priceCurrency: "USD", priceOriginal: 13.6 };

test("one lot never gets another lot's expiry", () => {
  const after = (stockG: number, lotNumber: string | null, expiryDate: string | null, lot: string | null, expiry: string | null) => Object.values(lotAfter({ stockG, lotNumber, expiryDate }, { lot, expiry }));
  assert.deepEqual(after(5, "LOT-12", null, "B7", "2027-06-01"), ["LOT-12", null], "what is left keeps its lot, dated or not");
  assert.deepEqual(after(5, null, "2026-01-01", "B7", "2028-01-01"), [null, "2026-01-01"]);
  assert.deepEqual(after(0, "A", "2026-01-01", "B7", null), ["B7", null], "a fresh bottle does not show the old date");
  assert.deepEqual(after(0, "A", "2026-01-01", null, "2028-01-01"), ["A", "2028-01-01"]);
});

test("Ctrl+Z in a box or an open window is not an undo of the list", () => {
  const src = readFileSync("src/components/ShoppingClient.tsx", "utf8");
  const keys = src.slice(src.indexOf("const handleKeyDown"), src.indexOf('addEventListener("keydown", handleKeyDown)'));
  assert.match(keys, /closest\?\.\("input:not\(\[type=checkbox\]\), textarea"\)/);
  assert.match(keys, /querySelector\("\[role=dialog\]"\)/);
});

test("the price paid becomes the preferred supplier's", () => {
  const y = priceAfter(priced, { supplier: "y", pricePerG: 1.5 });
  assert.deepEqual([y.supplier, y.pricePerG, y.priceCurrency, y.priceOriginal], ["Y", 1.5, "AED", 1.5]);
  assert.deepEqual(y.suppliers, [{ ...offers[0], preferred: false }, { name: "Y", pricePerG: 1.5, sourceCurrency: "AED", sourceAmount: 1.5, preferred: true }]);
  const x = priceAfter(priced, { supplier: "X", pricePerG: 1.5 });
  assert.deepEqual(x.suppliers[0], { ...offers[0], pricePerG: 1.5, sourceCurrency: "AED", sourceAmount: 37.5 }, "its link and pack stay");
  assert.equal(x.priceOriginal, 37.5);
  const z = priceAfter(priced, { supplier: "Z", pricePerG: 1.5 });
  assert.deepEqual(z.suppliers.map((o) => [o.name, o.preferred]), [["X", false], ["Y", false], ["Z", true]]);
  assert.equal(priceAfter(priced, { supplier: null, pricePerG: 1.5 }).supplier, "X");
  assert.deepEqual(priceAfter({ ...priced, suppliers: [], supplier: null }, { supplier: null, pricePerG: 1.5 }), { suppliers: [], supplier: null, pricePerG: 1.5, priceCurrency: "AED", priceOriginal: 1.5 });
});

test("a supplier listed twice, for two packs, keeps the preferred one", () => {
  const two = [{ name: "X", pricePerG: 3, packSizeG: 10, preferred: false }, { name: "X", pricePerG: 2, packSizeG: 100, preferred: true }];
  const after = priceAfter({ ...priced, suppliers: two }, { supplier: "X", pricePerG: 1.5 });
  assert.deepEqual(after.suppliers.map((o) => [o.packSizeG, o.pricePerG, o.preferred]), [[10, 3, false], [100, 1.5, true]]);
});

test("a price paid reads the same in the material editor", () => {
  for (const supplier of ["X", "Y"]) {
    const material = { name: "M", tags: [], descriptors: [], dilutions: [], ...priceAfter(priced, { supplier, pricePerG: 1.5 }) } as unknown as Ingredient;
    assert.equal(Number(toDraft(material).pricePerG), 1.5, supplier);
  }
});

const line = (over: Partial<ShoppingLine>): ShoppingLine => ({ planType: null, planG: null, ordered: true, orderedOn: "2026-12-01", orderedG: 100, orderedFrom: "X", supplier: null, skipped: false, removed: false, batch: null, ...over });

test("a part delivery leaves the rest on order", () => {
  const got = (grams: number, over: Partial<ShoppingLine> = {}, keepRest = true, expectedG = 100) => afterDelivery(line(over), { expectedG, grams, keepRest, supplier: "Y" });
  assert.deepEqual(got(40), { ordered: true, orderedG: 60, orderedOn: "2026-12-01", orderedFrom: "X" });
  assert.deepEqual(got(40, {}, false), NOT_ORDERED);
  for (const grams of [100, 120]) assert.deepEqual(got(grams), NOT_ORDERED);
  assert.deepEqual(got(100, { planType: "material", planG: 100 }), { ...NOT_ORDERED, ...NOT_PLANNED });
  assert.deepEqual(got(100, { planType: "formula", planG: 50 }), NOT_ORDERED, "a formula in the plan stays in it");
  assert.deepEqual(got(40, { ordered: false, orderedOn: null, orderedG: null, orderedFrom: null, planType: "material", planG: 100 }), { ordered: true, orderedG: 60, orderedOn: null, orderedFrom: "Y", planG: 60 });
  assert.deepEqual(got(0.1 + 0.2, {}, true, 0.3), NOT_ORDERED, "rounding is not a missing part");
  assert.deepEqual(afterDelivery(undefined, { expectedG: 100, grams: 40, keepRest: true, supplier: null }), { ordered: true, orderedG: 60, orderedOn: null, orderedFrom: null });
});

test("a delivery needs real figures", () => {
  const ok = { transactionId: "7b0f0f0e-6c1c-4a52-9d5e-0a4b6f1f2c3d", ingredientId: "m", grams: 40, paid: 60, supplier: " X ", lot: " ", expiry: "2027-06-01", updatePrice: false };
  assert.deepEqual(DeliveryInput.parse(ok), { ...ok, supplier: "X", lot: null });
  assert.equal(DeliveryInput.parse({ ...ok, expiry: "", paid: null }).expiry, null);
  for (const bad of [{ grams: 0 }, { grams: -1 }, { grams: Number.NaN }, { grams: Number.POSITIVE_INFINITY }, { grams: 1_000_001 }, { expiry: "2027-02-30" }, { expiry: "soon" }, { paid: -1 }, { transactionId: "x" }, { ingredientId: "" }, { lot: "x".repeat(81) }]) {
    assert.equal(DeliveryInput.safeParse({ ...ok, ...bad }).success, false, JSON.stringify(bad));
  }
});

test("the script only adds the column", () => {
  const sql = readFileSync("scripts/add-delivery-details.sql", "utf8").replace(/^--.*$/gm, "").trim();
  assert.equal(sql, 'ALTER TABLE "stock_transactions" ADD COLUMN IF NOT EXISTS "delivery" jsonb;');
});

test("the stock history says what came with a delivery", () => {
  const d = { paid: 60, supplier: "X", lot: "B7", expiry: "2027-06-01" };
  assert.equal(deliveryWords(d), "X · lot B7 · expires 2027-06-01 · AED 60.00 paid");
  assert.equal(deliveryWords({ paid: null, supplier: null, lot: "B7", expiry: null, undone: true }), "lot B7 · undone");
  assert.equal(deliveryWords({ paid: 0, supplier: null, lot: null, expiry: null }), "AED 0.00 paid", "a free sample");
  assert.equal(deliveryWords(null), "");
});

test("every Receive button opens the one window", () => {
  const src = (f: string) => readFileSync(`src/components/${f}.tsx`, "utf8");
  for (const f of ["ShoppingClient", "MaterialModal"]) {
    assert.match(src(f), /<ReceiveWindow/, f);
    assert.doesNotMatch(src(f), /receiveOrder/, f);
  }
  assert.doesNotMatch(src("ShoppingClient"), /takeBack|receivingIds/);
  assert.match(src("ReceiveWindow"), /can\("materials", "edit"\)/);
  assert.match(src("MaterialModal"), /deliveryWords\(t\.delivery\)/);
});
