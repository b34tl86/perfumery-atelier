import assert from "node:assert/strict";
import test from "node:test";
import fs from "node:fs";
import path from "node:path";
import { createElement as h, Fragment, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { LayoutProvider } from "../src/components/saved-layout";
import { SortTh, TableWrap, Td, Th, Tr } from "../src/components/ui";
import { layoutText, readLayout } from "../src/lib/layoutCookie";
import { columnsOf } from "../src/lib/tableColumns";

const sort = (k: string, label: ReactNode) => h(SortTh, { key: k, k, sort: "name", desc: false, onSort: () => {}, children: label });
const table = (selecting = false) => [
  h("thead", { key: "h" }, h("tr", null,
    selecting && h(Th, { key: "c" }, h("input", { type: "checkbox" })),
    sort("name", "Material"), h(Fragment, { key: "f" }, sort("maker", "Maker"), h(Th, null, "AED", "/g")),
    h(Th, { key: "d", className: "max-sm:hidden" }, h("div", null, h("button", null, "Cost ", h("i")))), h(Th, { key: "s" }, h("span", { className: "sr-only" }, "Order")), h(Th, { key: "e" }))),
  h("tbody", { key: "b" }, h(Tr, null, h(Td, null, "Iso E"))),
];
const draw = (saved: string | undefined, props: object = { columns: "materials" }, selecting = false) =>
  renderToStaticMarkup(h(LayoutProvider, { value: readLayout(saved === undefined ? undefined : layoutText([["atelier:materials-columns", saved], ["atelier:sheet-columns", saved]])), children: h(TableWrap, { ...props, children: table(selecting) }) }));
const hiddenAt = (html: string) => [...(/<style[^>]*>(.*?)<\/style>/.exec(html)?.[1] ?? "").matchAll(/nth-child\((\d+)\)/g)].map((m) => Number(m[1]));

test("the columns offered are the named ones after the first, wherever their name sits", () => {
  assert.deepEqual(columnsOf(table(), "AED").rest.map(({ at, id, label }) => [at, id, label]), [[2, "maker", "Maker"], [3, "/g", "AED/g"], [4, "Cost", "Cost"]]);
  assert.deepEqual(columnsOf(table(true), "AED").rest.map(({ at }) => at), [3, 4, 5], "a column of boxes moves the others along");
});

test("a column that was switched off is left out by the server already", () => {
  assert.deepEqual(hiddenAt(draw(undefined)), []);
  assert.deepEqual(hiddenAt(draw("maker|Cost")), [2, 4]);
  assert.deepEqual(hiddenAt(draw("maker|Cost", undefined, true)), [3, 5]);
  assert.match(draw("maker|Cost"), /aria-label="Choose columns, 2 hidden"/);
});

test("the choice is an icon in the first heading, with no words and no line of its own", () => {
  for (const html of [draw(undefined), draw(undefined, undefined, true)]) {
    const first = html.split("</th>").find((cell) => cell.includes("Material"))!;
    assert.match(first, /<button[^>]*aria-label="Choose columns"[^>]*><svg/);
    assert.equal(html.split('aria-label="Choose columns').length, 2, "once");
    assert.match(html, /^<div/, "nothing stands above the table");
  }
  const plain = renderToStaticMarkup(h(TableWrap, { columns: "materials", children: h("thead", null, h("tr", null, h(Th, null, "Source"), h(Th, null, "Kind"))) }));
  assert.match(plain.split("</th>")[0], /Source.*aria-label="Choose columns"/);
});

test("the name, the buttons and unknown names stay, and an edited cookie gets nothing onto the page", () => {
  assert.deepEqual(hiddenAt(draw("name|Order|x</style><script>")), []);
  assert.doesNotMatch(draw("x</style><script>"), /<script>/);
});

test("with a column less, a table no longer asks for the width of them all", () => {
  const props = { columns: "materials", tableClassName: "!min-w-[860px]" };
  assert.match(draw(undefined, props), /min-w-\[860px\]/);
  assert.doesNotMatch(draw("maker", props), /min-w-\[860px\]/);
});

test("only a table with a name has the choice, and a formula or accord sheet always has", () => {
  assert.doesNotMatch(draw("maker", {}), /Choose columns|<style/);
  assert.deepEqual(hiddenAt(draw("maker", { tableClassName: "sheet" })), [2]);
});

test("every list in a menu has the choice, each with its own name", () => {
  const read = (f: string) => fs.readFileSync(path.join(__dirname, "..", "src", "components", `${f}.tsx`), "utf8");
  const lists = { IngredientsClient: 1, ShoppingClient: 1, InspiredOilsClient: 1, FormulasClient: 1, AccordsClient: 1, LibraryClient: 1, EvaluationsPanel: 1, FeedsClient: 1, DeletedClient: 1, OrderTable: 1, BottleStock: 2, CustomersPanel: 1, PriceList: 1, SalesSummary: 1, FinanceClient: 4 };
  const names = Object.entries(lists).flatMap(([f, n]) => {
    const found = [...read(f).matchAll(/<TableWrap [^\n]*?columns=(\{`[^`]+`\}|"[a-z-]+")/g)].map((m) => m[1]);
    assert.equal(found.length, n, f);
    return found;
  });
  assert.equal(new Set(names).size, names.length);
});
