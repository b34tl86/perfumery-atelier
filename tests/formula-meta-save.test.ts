import assert from "node:assert/strict";
import test from "node:test";
import fs from "node:fs";
import path from "node:path";
import { formulaMetaPatch } from "../src/lib/formulaMeta";

const form = (fields: Record<string, string>) => {
  const fd = new FormData();
  for (const [k, v] of Object.entries(fields)) fd.set(k, v);
  return fd;
};

test("the library's side panel saves its four fields and leaves the rest alone", () => {
  const patch = formulaMetaPatch(form({ id: "f1", concentration: "20", name: " Tonka ", classification: "Inspired", status: "trial", brief: "warm" }));
  assert.deepEqual(patch, { name: "Tonka", classification: "Inspired", status: "trial", brief: "warm" });
  for (const kept of ["code", "sourceName", "sourceUrl", "notes", "imageUrl"]) {
    assert.ok(!(kept in patch), `${kept} is not in the form, so it is not touched`);
  }
});

test("the full details form still saves everything it shows, and can still clear a field", () => {
  const patch = formulaMetaPatch(
    form({ id: "f1", name: "Tonka", code: "", classification: "", brief: "", sourceName: "Reddit", sourceUrl: "https://example.com", notes: "", imageUrl: "" }),
  );
  assert.deepEqual(patch, {
    name: "Tonka",
    code: null,
    classification: "Original",
    brief: null,
    sourceName: "Reddit",
    sourceUrl: "https://example.com",
    notes: null,
    imageUrl: null,
  });
});

test("a blank name or status is not saved over a real one", () => {
  const patch = formulaMetaPatch(form({ id: "f1", name: "  ", status: "" }));
  assert.deepEqual(patch, {});
});

test("the save action uses it", () => {
  const actions = fs.readFileSync(path.join(__dirname, "..", "src", "app", "actions", "index.ts"), "utf8");
  const from = actions.indexOf("export async function saveFormulaMeta(");
  const body = actions.slice(from, actions.indexOf("\n}\n", from));
  assert.ok(body.includes("formulaMetaPatch(formData)"), "saveFormulaMeta builds its update from the fields present");
  assert.ok(!body.includes('nullable(formData.get("imageUrl"))'), "and no longer blanks what was not sent");
});
