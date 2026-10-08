import assert from "node:assert/strict";
import test from "node:test";
import { toCsv, type Column } from "../src/lib/export";

type Row = { v: string | number | null };
const cols: Column<Row>[] = [{ key: "v", header: "V", value: (r) => r.v }];
const cell = (v: Row["v"]) => toCsv([{ v }], cols).split("\r\n")[1];

test("text a spreadsheet would run as a formula is exported as text", () => {
  assert.equal(cell("=1+1"), "'=1+1");
  assert.equal(cell("@SUM(A1)"), "'@SUM(A1)");
  assert.equal(cell("-2+3+cmd|' /C calc'!A0"), "'-2+3+cmd|' /C calc'!A0");
});

test("signed figures and ordinary text are exported unchanged", () => {
  assert.equal(cell(-12.5), "-12.5");
  assert.equal(cell("-3.20 g"), "-3.20 g");
  assert.equal(cell("+1.5 AED"), "+1.5 AED");
  assert.equal(cell("-5%"), "-5%");
  assert.equal(cell("-"), "-");
  assert.equal(cell("Linalool"), "Linalool");
  assert.equal(cell("Bergamot, FCF"), '"Bergamot, FCF"');
  assert.equal(cell(null), "");
});
