import assert from "node:assert/strict";
import test from "node:test";
import fs from "node:fs";
import path from "node:path";

const read = (f: string) => fs.readFileSync(path.join(__dirname, "..", "src", "components", f), "utf8");
const formula = read("FormulaBench.tsx");
const accord = read("AccordBench.tsx");

test("the accord page is laid out like the formula page", () => {
  const card = 'ov-card relative z-20 flex flex-wrap items-center justify-between gap-3 p-5';
  assert.ok(formula.includes(card) && accord.includes(card), "the same header card");
  assert.ok(accord.includes("v{accord.version}") && accord.includes("<StatusTag status={status} />"), "with version and status");
  for (const label of ['label="Materials"', 'label="Total parts"', 'label="Neat material"', 'label="Compound cost"', 'label="IFRA Safety"', 'label="Batch Stock"']) {
    assert.ok(formula.includes(label) && accord.includes(label), `both have the ${label} tile`);
  }
  assert.ok(accord.includes('<TableWrap fit className="sheet-wrap" tableClassName="sheet">'), "the sheet shows every line, like the formula's");
  const sheet = accord.slice(accord.indexOf('tableClassName="sheet"'), accord.indexOf("</TableWrap>", accord.indexOf('tableClassName="sheet"')));
  assert.ok(!/<(Th|Td)(?![^>]*\bdense\b)[\s>]/.test(sheet), "with the formula's compact rows");
});

test("the right-hand column holds the same panels in the same order", () => {
  const order = (src: string) => ["IFRA — against finished product", "{aside}", "<AttachmentPanel", "Stock shortfall for a"].map((m) => src.indexOf(m));
  for (const [name, src] of [["formula", formula], ["accord", accord]] as const) {
    const at = order(src);
    assert.ok(at.every((i) => i > 0) && at.every((i, k) => k === 0 || at[k - 1] < i), `${name}: IFRA, evaluations, documents, shortfall`);
  }
  assert.ok(accord.includes('<AttachmentPanel parentType="accord" parentId={accord.id} asPanel compact />'));
  assert.ok(accord.includes('<Th dense align="right">Order Qty</Th>') && accord.includes("+ New Material"), "the same shortfall table");
  assert.ok(accord.includes("<Substitutes"), "and the accord keeps its alternatives");
});

test("the accord's details scroll inside their card instead of being cut off", () => {
  const meta = read("AccordMeta.tsx");
  assert.ok(meta.includes('className="flex h-full flex-col"'));
  assert.ok((meta.match(/min-h-0 flex-1 [^"]*overflow-y-auto/g) ?? []).length === 2, "view and edit both scroll");
});
