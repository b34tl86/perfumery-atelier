import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";

const read = (...p: string[]) => fs.readFileSync(path.join(__dirname, "..", "src", ...p), "utf8");
const css = read("app", "globals.css");

test("every list with a search pins its title and search, matched to the box above it", () => {
  for (const f of ["IngredientsClient", "LibraryClient", "InspiredOilsClient", "ShoppingClient", "CompareClient", "DeletedClient", "ProductionClient", "FormulaBench", "AccordBench", "BenchOverview"]) {
    const src = read("components", `${f}.tsx`);
    const bars = [...src.matchAll(/<PinBar .*?placeholder=("[^"]+"|\{`[^`]+`\})/g)];
    assert.equal(bars.length, f === "BenchOverview" ? 2 : 1, f);
    for (const [, placeholder] of bars) {
      const where = f.endsWith("Bench") ? read("components", "SheetControls.tsx") : src.replace(/<PinBar .*/g, "");
      assert.ok(where.includes(`placeholder=${placeholder}`), `${f}: typing moves to the page's own search by this text`);
    }
  }
});

test("on a desk the list's own toolbar stays in view, never on a phone", () => {
  assert.match(css, /@media \(width > 760px\) \{\s*\.pin-scope[^@]*:is\(\.m-toolbar, \.pin-menu\):has\(~ \.pin-scope\) \{ position: sticky;/);
  for (const f of ["IngredientsClient", "LibraryClient", "InspiredOilsClient", "ShoppingClient", "CompareClient", "DeletedClient", "ProductionClient", "BenchOverview"]) {
    const src = read("components", `${f}.tsx`);
    assert.match(src.slice(0, src.lastIndexOf("<PinBar")), /className="(m-toolbar|pin-menu)\b/, f);
  }
});

test("no table rule or wrapper switches the pinned headings off", () => {
  assert.doesNotMatch(css, /\.m-section th \{[^}]*position: static/);
  assert.match(css, /\.pin-table th \{ position: sticky;/);
  const wrap = read("components", "ui.tsx").split("export function TableWrap")[1].split("export function Th")[0];
  assert.doesNotMatch(wrap, /max-h-|overflow-auto/, "a table scrolls with its page, not in a box of its own");
});

test("the pinned bar sits over the headings and under the phone's app bar", () => {
  const z = (re: RegExp) => Number(css.match(re)?.[1]);
  const bar = z(/\.pin-bar \{[^}]*z-index: (\d+)/);
  assert.ok(bar > z(/\.pin-table th \{[^}]*z-index: (\d+)/));
  assert.ok(bar < Number(read("components", "Sidebar.tsx").match(/m-bevel-panel sticky z-(\d+)/)?.[1]));
});
