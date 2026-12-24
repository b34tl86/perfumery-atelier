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

test("compact rows is on by default, can be set, and tells its listeners", async () => {
  const store = await import("../src/components/compact-rows-store");
  assert.equal(store.getServerSnapshot(), true, "the server always renders compact rows");
  assert.equal(store.getSnapshot(), true, "on until someone turns it off");
  let calls = 0;
  const stop = store.subscribe(() => calls++);
  store.setCompactRows(false);
  assert.equal(store.getSnapshot(), false);
  assert.equal(calls, 1);
  store.setCompactRows(true);
  assert.equal(store.getSnapshot(), true);
  stop();
  store.setCompactRows(false);
  assert.equal(calls, 2, "no calls after unsubscribing");
  store.setCompactRows(true);
});

test("a browser that blocks storage still works, just without remembering", async () => {
  const store = await import("../src/components/compact-rows-store");
  const real = (globalThis as Record<string, unknown>).localStorage;
  (globalThis as Record<string, unknown>).localStorage = {
    getItem: () => { throw new Error("blocked"); },
    setItem: () => { throw new Error("blocked"); },
  };
  assert.equal(store.getSnapshot(), true);
  assert.doesNotThrow(() => store.setCompactRows(false));
  (globalThis as Record<string, unknown>).localStorage = real;
});

test("Materials offers the switch and hides the second and third lines when compact", () => {
  const src = fs.readFileSync(path.join(__dirname, "..", "src", "components", "IngredientsClient.tsx"), "utf8");
  assert.match(src, /<ViewSwitch view=\{view\} onChange=\{setView\} compact=\{compact\} onCompact=\{setCompactRows\} \/>/, "Cards, Compact and Detailed are one switch");
  assert.match(src, /!compact && \(i\.synonym \|\| i\.cas\)/, "synonym and CAS line is hidden when compact");
  assert.match(src, /!compact && i\.descriptors\.length > 0/, "descriptor tags are hidden when compact");
});
