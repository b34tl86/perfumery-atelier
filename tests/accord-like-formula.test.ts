import { shortfallRows } from "../src/lib/material-costing";
import { shortGrams } from "../src/lib/format";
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
  const order = (src: string) => ["IFRA — against finished product", "{aside}", "<AttachmentPanel", "<ShortfallPanel"].map((m) => src.indexOf(m));
  for (const [name, src] of [["formula", formula], ["accord", accord]] as const) {
    const at = order(src);
    assert.ok(at.every((i) => i > 0) && at.every((i, k) => k === 0 || at[k - 1] < i), `${name}: IFRA, evaluations, documents, shortfall`);
  }
  assert.ok(accord.includes('<AttachmentPanel parentType="accord" parentId={accord.id} asPanel compact />'));
  assert.ok(accord.includes("<Substitutes"), "and the accord keeps its alternatives");
});

test("a row's absolute share uses the dilution the total uses", () => {
  for (const [name, src] of [["formula", formula], ["accord", accord]] as const) {
    assert.ok(src.includes(": (c.parts || 0) * ((c.dilution ?? ing?.dilution ?? 100) / 100);"), `${name}: a line without its own dilution has its material's`);
  }
});

test("the shortfall table fits its narrow box", () => {
  assert.deepEqual([50, 0, 12.345, 0.1 + 0.2, 1000, NaN].map(shortGrams), ["50 g", "0 g", "12.345 g", "0.3 g", "1000 g", "—"]);
  const table = read("ShortfallPanel.tsx");
  assert.ok(table.includes("shortGrams(s.ingredient.stockG)") && table.includes("shortGrams(buyG)"), "no empty decimals");
  assert.ok(/whitespace-normal">\s*neat \(/.test(table), "the neat note wraps");
  assert.ok(!/\bpk\b|packSizeG/.test(table), "the order says grams only, not packs");
  assert.ok(table.includes("{packs === 0 && reorderG > 0"), "and no note takes the place of the packs");
});

test("the shortfall box switches between what to order and what is there but runs short", () => {
  const need = (id: string, needed: number, stockG: number, owned = true) => ({ needed, ingredient: { id, stockG, owned } });
  const all = [need("short", 5, 2), need("enough", 5, 5), need("wish", 1, 0, false), need("dust", 0.1 + 0.2, 0.3), need("gone", 2, 0)];
  const shown = (view: "have" | "order") => shortfallRows(all, view).map((r) => [r.need.ingredient.id, r.mark]);
  assert.deepEqual(shown("order"), [["short", "order"], ["wish", "wishlist"], ["gone", "order"]], "all that is missing");
  assert.deepEqual(shown("have"), [["short", "short"]], "only what is on the shelf and needs more");
  for (const src of [formula, accord]) assert.ok(src.includes("needs.filter(isShort)"), "the page counts what the box lists");
});

test("the accord's details scroll inside their card instead of being cut off", () => {
  const meta = read("AccordMeta.tsx");
  assert.ok(meta.includes('className="flex h-full flex-col"'));
  assert.ok((meta.match(/min-h-0 flex-1 [^"]*overflow-y-auto/g) ?? []).length === 2, "view and edit both scroll");
});
