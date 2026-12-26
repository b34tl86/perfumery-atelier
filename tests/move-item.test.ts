import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";

const read = (...p: string[]) => fs.readFileSync(path.join(__dirname, "..", "src", ...p), "utf8");

test("a formula can be moved to accords, and an accord to formulas, from its page and the library", () => {
  assert.match(read("components", "FormulaBench.tsx"), /<form action=\{convertFormulaToAccord\}[\s\S]{0,300}disabled=\{dirty \|\| saving\}/, "unsaved changes are not left behind");
  assert.match(read("components", "AccordBench.tsx"), /<form action=\{convertAccordToFormula\}[\s\S]{0,300}disabled=\{dirty \|\| saving\}/);
  const library = read("components", "LibraryClient.tsx");
  assert.ok(library.includes('handleMove("formulas")') && library.includes('handleMove("accords")'));
});

test("a move takes the original only once, and puts it back when it fails", () => {
  const actions = read("app", "actions", "index.ts");
  const from = actions.indexOf("async function moveItem(");
  const move = actions.slice(from, actions.indexOf("export async function convertFormulaToAccord(", from));
  assert.ok(from > 0);
  assert.equal(move.match(/isNull\(\w+\.deletedAt\)\)\)\.returning\(\)/g)?.length, 2);
  assert.match(move, /catch[\s\S]*deletedAt: null[\s\S]*throw err/);
});
