import assert from "node:assert/strict";
import test from "node:test";
import type { Ingredient } from "../src/db/schema";
import type { SuggestedMaterial } from "../src/app/actions/enrich";
import { fillsFor } from "../src/lib/materialFill";

const material = (over: Partial<Ingredient> = {}) =>
  ({ id: "a", name: "Triplal", synonym: null, cas: "68039-49-6", type: "aroma-chemical", family: "green", note: "top", impact: 5, tenacity: 24, ifraLimit: null, descriptors: [], tags: ["signature", "spec:ifraStatus=unrestricted"], description: "My own words.", maker: "", origin: null, colour: null, solubility: null, usageNotes: null, safetyNotes: null, ...over }) as Ingredient;
const found = (over: Partial<SuggestedMaterial>) =>
  ({ synonym: null, maker: null, cas: null, type: null, family: null, note: null, origin: null, colour: null, solubility: null, description: null, descriptors: [], usageNotes: null, safetyNotes: null, ifraLimit: null, tenacity: null, impact: null, confidence: "high", notesForUser: null, ...over }) as SuggestedMaterial;

test("a box with something in it is offered as a replacement, never as an empty box", () => {
  const fills = fillsFor(material(), found({ description: "New words.", maker: "IFF" }));
  assert.deepEqual(fills.map((f) => [f.key, f.from, f.to, f.empty]), [["maker", "", "IFF", true], ["description", "My own words.", "New words.", false]]);
});

test("a value that is already there is not offered", () => {
  assert.deepEqual(fillsFor(material(), found({ cas: "68039-49-6", family: "green" })), []);
});

test("an IFRA limit is never counted as filling an empty box, and marks the material restricted", () => {
  const [fill] = fillsFor(material(), found({ ifraLimit: 1.5 }));
  assert.equal(fill.empty, false);
  assert.equal(fill.from, "");
  assert.equal(fill.patch.ifraLimit, 1.5);
  assert.deepEqual([...(fill.patch.tags ?? [])].sort(), ["signature", "spec:ifraStatus=restricted"]);
});

test("impact stays a whole number from 1 to 10", () => {
  assert.equal(fillsFor(material(), found({ impact: 70 }))[0].patch.impact, 10);
});
