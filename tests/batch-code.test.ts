import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { batchCode, codeFormat, freeCode } from "../src/lib/batchCode";

test("the date goes into the code", () => {
  assert.equal(batchCode("PRO-YYYYMMDD-####", "2026-12-31"), "PRO-20261231-####");
  assert.equal(batchCode("OIL-DDMMYY", "2027-01-02"), "OIL-020127");
  assert.equal(batchCode("YYYY/MM-DD", "2027-01-02"), "2027/01-02");
  assert.equal(batchCode("SUMMER-YY", "2027-01-02"), "SUMMER-27", "letters inside a word stay");
});

test("### counts the batches of a day", () => {
  assert.equal(freeCode("OIL-20261231-###", []), "OIL-20261231-001");
  assert.equal(freeCode("OIL-20261231-###", ["OIL-20261231-001", "OIL-20261231-482"]), "OIL-20261231-002");
  assert.equal(freeCode("#/27", ["1/27"]), "2/27");
  assert.equal(freeCode("A-#", Array.from({ length: 9 }, (_, i) => `A-${i + 1}`)), "A-10", "it goes on when the places are full");
});

test("without ###, a second batch on one day gets a number after it", () => {
  assert.equal(freeCode("OIL-311226", []), "OIL-311226");
  assert.equal(freeCode("OIL-311226", ["OIL-311226"]), "OIL-311226-2");
  assert.equal(freeCode("OIL-311226", ["OIL-311226", "OIL-311226-3", "OIL-311226-2"]), "OIL-311226-4");
});

test("an empty form in Settings goes back to the usual one", () => {
  assert.equal(codeFormat("production", "  "), "PRO-YYYYMMDD-####");
  assert.equal(codeFormat("oil", null), "OIL-YYYYMMDD-####");
  assert.equal(codeFormat("oil", " MR-YYMMDD "), "MR-YYMMDD");
});

test("the script adds the two columns and changes nothing else", () => {
  const sql = readFileSync("scripts/add-batch-codes.sql", "utf8").replace(/^--.*$/gm, "").split(";").map((s) => s.trim()).filter(Boolean);
  assert.deepEqual(sql, [
    `ALTER TABLE "settings" ADD COLUMN IF NOT EXISTS "production_code" text DEFAULT 'PRO-YYYYMMDD-####' NOT NULL`,
    `ALTER TABLE "settings" ADD COLUMN IF NOT EXISTS "oil_code" text DEFAULT 'OIL-YYYYMMDD-####' NOT NULL`,
  ]);
});
