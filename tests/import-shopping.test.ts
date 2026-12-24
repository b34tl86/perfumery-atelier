import assert from "node:assert/strict";
import test from "node:test";
import { readBuyList } from "../src/lib/importShopping";

const m = (id: string, name: string, cas: string | null = null) => ({ id, name, synonym: null, cas, owned: true });
const LIB = [m("berg", "Bergamot Oil", "8007-75-8"), m("iso", "ISO E Super"), m("mate", "Mate Absolute 10% DPG"), m("hed", "Hedione")];
const got = (raw: string) => readBuyList(raw, LIB).rows.map((r) => [r.id, r.grams]);

test("this page's own export comes back: the Order column, not Packs or Cost", () => {
  const csv = 'Supplier,Material,Short (g),Order (g),Packs,Cost,Reason\r\nBulkaroma,ISO E Super,15,25,1,10.58,Low stock\r\n"Oud, Al",Mate Absolute 10% DPG,5,5,,14.69,Low stock';
  assert.deepEqual(got(csv), [["iso", 25], ["mate", 5]]);
});

test("a spreadsheet paste, with units", () => {
  assert.deepEqual(got("Name\tQty\nHedione\t1.5 kg\nISO E Super\t500 mg\nBergamot Oil\t12,5 g"), [["hed", 1500], ["iso", 0.5], ["berg", 12.5]]);
});

test("a plain list without headings", () => {
  assert.deepEqual(got("Hedione 50\nISO E Super 25 g"), [["hed", 50], ["iso", 25]]);
});

test("the same material twice is one line with both amounts; a CAS number finds it", () => {
  assert.deepEqual(got("Material,CAS,Grams\nHedione,,10\nhedione,,5\nCitrus thing,8007-75-8,20"), [["hed", 15], ["berg", 20]]);
});

test("what cannot be read is said, never guessed", () => {
  const r = readBuyList("Material,Grams\nUnobtainium,5\nHedione,20 ml\nHedione,0\nISO E Super,=1+1\n,5", LIB);
  assert.deepEqual(r.rows, []);
  assert.equal(r.skipped.length, 5);
  assert.match(r.skipped[0], /Unobtainium.*not in Materials/);
  assert.match(r.skipped[1], /20 ml.*grams/);
});

test("a close name is marked, so it can be checked", () => {
  const [row] = readBuyList("Material,Grams\nHedion,20", LIB).rows;
  assert.equal(row.id, "hed");
  assert.equal(row.sure, false);
  assert.equal(row.readAs, "Hedion");
});

test("nothing in, nothing out", () => {
  assert.deepEqual(readBuyList("  \n", LIB), { rows: [], skipped: [] });
});
