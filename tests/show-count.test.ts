import assert from "node:assert/strict";
import test from "node:test";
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
