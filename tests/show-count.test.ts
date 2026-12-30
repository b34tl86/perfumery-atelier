import assert from "node:assert/strict";
import test from "node:test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import fs from "node:fs";
import { PagedList, wholeRows } from "../src/components/paging";
import { layoutText } from "../src/lib/layoutCookie";
import { withOthers, type CellState, type ShelfRow } from "../src/components/OlfactoryShelf";
import { readCount, setCount } from "../src/components/show-count";

test("each Bench list keeps its own count, and a bad saved value is ignored", () => {
  const saved = new Map<string, string>();
  Object.defineProperty(globalThis, "localStorage", { configurable: true, value: { getItem: (k: string) => saved.get(k) ?? null, setItem: (k: string, v: string) => saved.set(k, v) } });
  assert.deepEqual([readCount("formulas"), readCount("materials"), readCount("needs"), readCount("recent")], [5, 10, 3, 5]);
  setCount("materials", 137);
  assert.deepEqual([readCount("materials"), readCount("formulas")], [137, 5]);
  for (const bad of ["0", "-5", "2.5", "x"]) {
    saved.set("atelier:bench-needs-count", bad);
    assert.equal(readCount("needs"), 3);
  }
});

test("with storage blocked the choice still holds until the page is closed", () => {
  Object.defineProperty(globalThis, "localStorage", { configurable: true, get: () => { throw new Error("blocked"); } });
  assert.equal(readCount("recent"), 5);
  setCount("recent", 7);
  assert.equal(readCount("recent"), 7);
});

test("the families past the chosen number are one Others row, with nothing lost", () => {
  const row = (family: string, ...states: CellState[]): ShelfRow => ({ family, low: states.filter((s) => s !== "ok").length, items: states.map((state, n) => ({ id: `${family}${n}`, state, title: "" })) });
  const rows = [row("woody", "ok", "ok", "low"), row("floral", "ok", "out"), row("citrus", "ok", "low")];
  assert.equal(withOthers(rows, 3), rows);
  const [first, others, ...more] = withOthers(rows, 1);
  assert.equal(more.length, 0);
  assert.equal(first.family, "woody");
  assert.equal(others.family, null);
  assert.equal(others.low, 2);
  assert.deepEqual(others.items.map((i) => i.id), ["floral0", "citrus0", "citrus1", "floral1"], "stocked, low, then out");
});

test("each table menu keeps its own number, apart from the Bench box of the same name", () => {
  const saved = new Map<string, string>();
  Object.defineProperty(globalThis, "localStorage", { configurable: true, value: { getItem: (k: string) => saved.get(k) ?? null, setItem: (k: string, v: string) => saved.set(k, v) } });
  assert.deepEqual([readCount("materials-rows", 15), readCount("feeds-rows")], [15, 25], "the saved setting, or 25, until this device chooses");
  setCount("materials-rows", 33);
  assert.deepEqual([readCount("materials-rows", 15), readCount("materials"), readCount("formulas-rows", 15)], [33, 10, 15]);
  assert.equal(layoutText(saved), "materials-rows-count=33", "the server gets it too");
});

test("a paged list shows its page, with buttons only when there is another", () => {
  const list = (n: number) => renderToStaticMarkup(React.createElement(PagedList, { table: "feeds", children: Array.from({ length: n }, (_, i) => React.createElement("li", { key: i }, `row ${i}`)) }));
  assert.match(list(26), /row 24<[\s\S]*Showing 1 to 25 of 26[\s\S]*Page 1 of 2/);
  assert.ok(!list(26).includes("row 25"));
  assert.ok(!list(25).includes("Next"));
});

test("a page of cards is whole rows", () => {
  assert.deepEqual([wholeRows(15, 4), wholeRows(16, 4), wholeRows(15, 3), wholeRows(1, 4), wholeRows(15, 1)], [16, 16, 15, 4, 15]);
  assert.deepEqual([wholeRows(15, NaN), wholeRows(15, 0), wholeRows(15, 1e9)], [15, 15, 15], "an edited cookie cannot break the page");
  for (const f of ["IngredientsClient", "LibraryClient", "InspiredOilsClient", "ShoppingClient", "ProductionClient", "EvaluationsList"])
    assert.match(fs.readFileSync(`src/components/${f}.tsx`, "utf8"), /ref=\{(cardG|g)rid\} data-arriving="" className=("|\{cards \? ")m-cards"/, f);
});
