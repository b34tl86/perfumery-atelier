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
  assert.ok(/ing && ing\.deletedAt && canEdit && \(\(\) => \{/.test(bench) && bench.includes("<PutBackButton material={ing}"), "a Put back button on the line");
  assert.ok(!/ing\.deletedAt \? ['"`]text-danger line-through/.test(bench), "the name is no longer struck through as if removed from the formula");
  assert.ok(bench.includes('"Not in your library"'), "and its tooltip says why it is marked");
});

test("putting a material back restores it and refreshes what the page knows", () => {
  const button = read("components", "PutBackButton.tsx");
  assert.ok(button.includes('restoreItems("ingredients", [material.id])'));
  assert.ok(button.includes("router.refresh()"));
  const actions = read("app", "actions", "index.ts");
  const from = actions.indexOf("export async function restoreItems(");
  assert.ok(actions.slice(from, from + 200).includes('await requireAccess(moduleOf(type), "full");'), "only for someone who may delete");
});

test("opening a material that is not in the library says so before anything is edited", () => {
  const modal = read("components", "MaterialModal.tsx");
  assert.ok(/\{i\?\.deletedAt && \(/.test(modal), "a notice when the material is deleted");
  const notice = modal.slice(modal.indexOf("{i?.deletedAt && ("), modal.indexOf("{i?.deletedAt && (") + 900);
  assert.ok(notice.includes("not in your library") && notice.includes("<PutBackButton"), "with the same Put back button");
  assert.ok(modal.indexOf("{i?.deletedAt && (") < modal.indexOf("{!editing && i ? ("), "shown in view and edit alike, above both");
});

test("only one action erases a material, and never one a formula needs", () => {
  const erasers = walk(src).flatMap((f) => fs.readFileSync(f, "utf8").match(/\.delete\(\s*ingredients\s*\)/g) ?? []);
  assert.equal(erasers.length, 1, "everything else only hides them");
  const actions = read("app", "actions", "index.ts");
  const erase = actions.slice(actions.indexOf("export async function eraseMaterials("), actions.indexOf("export async function restoreItems("));
  assert.ok(erase.includes("await requireOwner();"), "only for the superadmin");
  assert.ok(erase.indexOf("neededBy.size") > -1 && erase.indexOf("neededBy.size") < erase.indexOf(".delete(ingredients)"), "use is checked on the server first");
  assert.ok(erase.includes("isNotNull(ingredients.deletedAt)"), "and only an already deleted one goes");
});

import { liveCopyOf } from "../src/lib/formulaHealth";

const mat = (id: string, name: string, over: Partial<{ deletedAt: Date | null; owned: boolean; stockG: number }> = {}) => ({
  id, name, deletedAt: null as Date | null, owned: true, stockG: 10, ...over,
});

test("a deleted material's live copy is found by its name, however it is spelled", () => {
  const old = mat("old", "Methyl Iso Eugenol", { deletedAt: new Date() });
  const library = [old, mat("a", "Methyl Isoeugenol"), mat("b", "Methyl Ionone")];
  assert.equal(liveCopyOf(old, library)?.id, "a");
  assert.equal(liveCopyOf(mat("x", "ALDEHYDE C-10", { deletedAt: new Date() }), [mat("y", "Aldehyde C10")])?.id, "y");
});

test("only a live, different record counts as the copy, and an owned one with stock is preferred", () => {
  const old = mat("old", "Ambrofix", { deletedAt: new Date() });
  assert.equal(liveCopyOf(old, [old]), null, "itself is not its copy");
  assert.equal(liveCopyOf(old, [old, mat("d", "Ambrofix", { deletedAt: new Date() })]), null, "another deleted copy is not live");
  const library = [old, mat("w", "Ambrofix", { owned: false, stockG: 0 }), mat("s", "Ambrofix", { stockG: 25 })];
  assert.equal(liveCopyOf(old, library)?.id, "s");
  assert.equal(liveCopyOf(mat("n", "Ambrofix"), library), null, "a live material needs no copy");
  assert.equal(liveCopyOf(mat("e", "", { deletedAt: new Date() }), [mat("f", "")]), null, "an empty name matches nothing");
});

test("a line whose material has a live copy offers to use it, and Put back only when there is none", () => {
  const bench = read("components", "FormulaBench.tsx");
  assert.ok(bench.includes("liveCopyOf(ing, ingredients)"), "the line looks for a live copy");
  assert.ok(/Use \{twin\.name\} instead/.test(bench), "and names it on the button");
  assert.ok(/twin \? \(/.test(bench) && /\) : \(\s*<PutBackButton material=\{ing\}/.test(bench), "Put back is the fallback");
  const use = bench.slice(bench.indexOf("Use {twin.name} instead") - 700, bench.indexOf("Use {twin.name} instead"));
  assert.ok(/mutate\(\(d\) => \{\s*d\[idx\] = \{ \.\.\.d\[idx\], refId: twin\.id \};/.test(use), "switching changes only that line's material, like Replace, and waits for Save");
  const modal = read("components", "MaterialModal.tsx");
  assert.ok(modal.includes("liveCopyOf(i, library)"), "the dialog names the live copy too");
});
