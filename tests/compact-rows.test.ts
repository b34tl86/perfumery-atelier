import assert from "node:assert/strict";
import test from "node:test";
import fs from "node:fs";
import path from "node:path";

// The store reads the browser's localStorage; give it one before importing.
const memory = new Map<string, string>();
(globalThis as Record<string, unknown>).localStorage = {
  getItem: (k: string) => memory.get(k) ?? null,
  setItem: (k: string, v: string) => void memory.set(k, v),
};

test("each page remembers its own row size, starts at its own, and tells its listeners", async () => {
  const store = await import("../src/components/compact-rows-store");
  assert.equal(store.readCompact("materials", true), true, "the page's own start until someone chooses");
  assert.equal(store.readCompact("shopping", false), false);
  let calls = 0;
  const stop = store.subscribe(() => calls++);
  store.setCompact("materials", false);
  assert.equal(store.readCompact("materials", true), false);
  assert.equal(memory.get("atelier:materials-compact-rows"), "0", "the key Materials has always used");
  assert.equal(store.readCompact("formulas", true), true, "another page is not changed");
  assert.equal(calls, 1);
  stop();
  store.setCompact("materials", true);
  assert.equal(calls, 1, "no calls after unsubscribing");
});

test("each page opens in the layout it was last left in", async () => {
  const store = await import("../src/components/compact-rows-store");
  const read = (page: "materials" | "accords", start: "list" | "cards") => store.readView(page, store.LIST_VIEWS, start);
  assert.deepEqual([read("materials", "list"), read("accords", "cards")], ["list", "cards"], "each starts at its own");
  store.setView("materials", "cards");
  store.setView("accords", "list");
  assert.deepEqual([read("materials", "list"), read("accords", "cards")], ["cards", "list"]);
  memory.set("atelier:materials-view", "gone");
  assert.equal(read("materials", "list"), "list", "a layout the page does not have is ignored");
  for (const f of ["IngredientsClient", "LibraryClient", "InspiredOilsClient", "ShoppingClient", "ProductionClient"]) {
    assert.match(fs.readFileSync(path.join(__dirname, "..", "src", "components", `${f}.tsx`), "utf8"), /useLastView<ViewMode>\(/, f);
  }
});

test("a browser that blocks storage still works, just without remembering", async () => {
  const store = await import("../src/components/compact-rows-store");
  const real = (globalThis as Record<string, unknown>).localStorage;
  (globalThis as Record<string, unknown>).localStorage = {
    getItem: () => { throw new Error("blocked"); },
    setItem: () => { throw new Error("blocked"); },
  };
  assert.equal(store.readCompact("oils", true), true);
  store.setCompact("oils", false);
  assert.equal(store.readCompact("oils", true), false, "the choice holds until the page is closed");
  (globalThis as Record<string, unknown>).localStorage = real;
});

test("Shopping and Production have the same three views as the library pages", () => {
  for (const f of ["ShoppingClient", "ProductionClient"]) {
    const src = fs.readFileSync(path.join(__dirname, "..", "src", "components", `${f}.tsx`), "utf8");
    assert.match(src, /<ViewSwitch view=\{view\} onChange=\{setView\} compact=\{compact\}/, f);
    assert.match(src, /"m-cards"/, f);
  }
});

test("every list page has Compact and Detailed at the end of its filter row", () => {
  for (const f of ["IngredientsClient", "LibraryClient", "InspiredOilsClient", "ShoppingClient", "ProductionClient"]) {
    const src = fs.readFileSync(path.join(__dirname, "..", "src", "components", `${f}.tsx`), "utf8");
    assert.match(src, /<div className="m-view">[\s\S]{0,400}?<ViewSwitch [^>]*compact=\{compact\} onCompact=\{setCompactRows\} \/>/, f);
  }
});

test("Materials offers the switch and hides the second and third lines when compact", () => {
  const src = fs.readFileSync(path.join(__dirname, "..", "src", "components", "IngredientsClient.tsx"), "utf8");
  assert.match(src, /<ViewSwitch view=\{view\} onChange=\{setView\} compact=\{compact\} onCompact=\{setCompactRows\} \/>/, "Cards, Compact and Detailed are one switch");
  assert.match(src, /!compact && \(i\.synonym \|\| i\.cas\)/, "synonym and CAS line is hidden when compact");
  assert.match(src, /!compact && i\.descriptors\.length > 0/, "descriptor tags are hidden when compact");
});
