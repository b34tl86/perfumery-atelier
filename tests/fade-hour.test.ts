import assert from "node:assert/strict";
import test from "node:test";
import type { Component, Ingredient } from "../src/db/schema";
import { analyseFormula, temporalArc } from "../src/lib/calc";

const mat = (id: string, note: string, tenacity: number) =>
  ({ id, name: id, type: "aroma-chemical", family: "woody", note, impact: 5, tenacity, dilution: 100, dilutions: [], pricePerG: 1, stockG: 10, ifraLimit: null, descriptors: [] }) as unknown as Ingredient;
const line = (refId: string, parts: number): Component => ({ refId, kind: "ingredient", parts, dilution: 100 });
const arcOf = (mats: Ingredient[], lines: Component[]) => temporalArc(analyseFormula(lines, mats, [], { concentration: 20 }));

test("a scent fades after its peak, not in the first minutes before it has built up", () => {
  const arc = arcOf([mat("citrus", "top", 4), mat("musk", "base", 400)], [line("citrus", 50), line("musk", 50)]);
  const peak = arc.points.reduce((a, b) => (b.total > a.total ? b : a));
  assert.ok(arc.fadeHour > peak.hour, `${arc.fadeHour} is after ${peak.hour}`);
  const at = arc.points.find((p) => p.hour === arc.fadeHour);
  assert.ok(at && at.total < peak.total * 0.1);
});

test("a longer-lasting material makes the fade later", () => {
  const last = (tenacity: number) => arcOf([mat("m", "base", tenacity)], [line("m", 10)]).fadeHour;
  assert.ok(last(400) > last(48));
});

test("an empty sheet still gives a number", () => {
  assert.ok(Number.isFinite(arcOf([], []).fadeHour));
});
