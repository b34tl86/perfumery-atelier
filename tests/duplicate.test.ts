import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { copyName, copyOf } from "../src/lib/duplicate";

test("a copy is named after the original, and a second copy gets a number", () => {
  assert.equal(copyName("Rose", ["Rose"]), "Rose (copy)");
  assert.equal(copyName("Rose", ["Rose", "rose (COPY)"]), "Rose (copy 2)");
  assert.equal(copyName("Rose", ["Rose (copy)", "Rose (copy 2)"]), "Rose (copy 3)");
  assert.equal(copyName("Rose (copy)", ["Rose", "Rose (copy)"]), "Rose (copy 2)", "a copy of a copy does not pile up brackets");
});

test("a copy keeps the composition and starts its own life", () => {
  const old = new Date("2026-01-01");
  const src = { id: "f1", name: "Rose", code: "R-1", version: 4, status: "approved", parentId: "f0", deletedAt: null, createdAt: old, updatedAt: old, components: [{ refId: "a", parts: 3 }], notes: "keep", imageUrl: "data:x" };
  const copy = copyOf(src, "f2", ["Rose"], new Date("2026-12-24"));
  assert.deepEqual(copy, { ...src, id: "f2", name: "Rose (copy)", code: null, version: 1, status: "concept", parentId: null, createdAt: new Date("2026-12-24"), updatedAt: new Date("2026-12-24") });
  assert.equal(src.name, "Rose", "the original is not touched");
});

test("the quick view's Duplicate button does it", () => {
  const src = fs.readFileSync(path.join(__dirname, "..", "src", "components", "LibraryClient.tsx"), "utf8");
  assert.match(src, /<form action=\{duplicateItem\}[\s\S]{0,400}name="type"[\s\S]{0,400}Duplicate/);
});
