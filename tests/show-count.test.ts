import assert from "node:assert/strict";
import test from "node:test";
import { readCount, setCount } from "../src/components/show-count";

test("each Bench list keeps its own count, and a bad saved value is ignored", () => {
  const saved = new Map<string, string>();
  Object.defineProperty(globalThis, "localStorage", { configurable: true, value: { getItem: (k: string) => saved.get(k) ?? null, setItem: (k: string, v: string) => saved.set(k, v) } });
  assert.deepEqual([readCount("formulas"), readCount("materials"), readCount("needs"), readCount("recent")], [5, 10, 3, 5]);
  setCount("materials", 20);
  assert.deepEqual([readCount("materials"), readCount("formulas")], [20, 5]);
  for (const bad of ["0", "-5", "9999", "x"]) {
    saved.set("atelier:bench-needs-count", bad);
    assert.equal(readCount("needs"), 3);
  }
});

test("with storage blocked the choice still holds until the page is closed", () => {
  Object.defineProperty(globalThis, "localStorage", { configurable: true, get: () => { throw new Error("blocked"); } });
  assert.equal(readCount("recent"), 5);
  setCount("recent", 10);
  assert.equal(readCount("recent"), 10);
});
