import assert from "node:assert/strict";
import test from "node:test";
import fs from "node:fs";
import path from "node:path";
import { LINE_FLAG_LABEL, lineFlags } from "../src/lib/formulaHealth";

const src = path.join(__dirname, "..", "src");
const read = (...p: string[]) => fs.readFileSync(path.join(src, ...p), "utf8");
const walk = (d: string): string[] =>
  fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : /\.tsx?$/.test(e.name) ? [path.join(d, e.name)] : []));

test("a formula line says plainly that its material is not in the library", () => {
  assert.deepEqual(lineFlags({ deletedAt: new Date(), owned: true, stockG: 10 }), ["deleted"]);
  assert.equal(LINE_FLAG_LABEL.deleted, "not in your library");
});

test("the line keeps the material's details and offers to put it back", () => {
  const bench = read("components", "FormulaBench.tsx");
  assert.ok(/ing\.deletedAt && <PutBackButton material=\{ing\}/.test(bench), "a Put back button on the line");
  assert.ok(!/ing\.deletedAt \? ['"`]text-danger line-through/.test(bench), "the name is no longer struck through as if removed from the formula");
  assert.ok(bench.includes('"Not in your library"'), "and its tooltip says why it is marked");
});

test("putting a material back restores it and refreshes what the page knows", () => {
  const button = read("components", "PutBackButton.tsx");
  assert.ok(button.includes('restoreItems("ingredients", [material.id])'));
  assert.ok(button.includes("router.refresh()"));
  const actions = read("app", "actions", "index.ts");
  const from = actions.indexOf("export async function restoreItems(");
  assert.ok(actions.slice(from, from + 200).includes("await requireSession();"), "only for someone signed in");
});

test("opening a material that is not in the library says so before anything is edited", () => {
  const modal = read("components", "MaterialModal.tsx");
  assert.ok(/\{i\?\.deletedAt && \(/.test(modal), "a notice when the material is deleted");
  const notice = modal.slice(modal.indexOf("{i?.deletedAt && ("), modal.indexOf("{i?.deletedAt && (") + 900);
  assert.ok(notice.includes("not in your library") && notice.includes("<PutBackButton"), "with the same Put back button");
  assert.ok(modal.indexOf("{i?.deletedAt && (") < modal.indexOf("{!editing && i ? ("), "shown in view and edit alike, above both");
});

test("nothing in the app erases a material, so a formula can never lose one", () => {
  const erasers = walk(src).filter((f) => /\.delete\(\s*ingredients\s*\)/.test(fs.readFileSync(f, "utf8")));
  assert.deepEqual(erasers, [], "materials are only ever hidden");
});
