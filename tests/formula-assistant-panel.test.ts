import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";

const src = (f: string) => fs.readFileSync(path.join(__dirname, "..", "src", "components", f), "utf8").replace(/\r\n/g, "\n");

test("an answer only applies to the sheet it was asked about", () => {
  const panel = src("FormulaAssistant.tsx");
  assert.match(panel, /const stale = components !== asked \|\| concentration !== answer\?\.concentration;/);
  assert.match(panel, /disabled=\{stale \|\|[^}]*\}[^>]*>\s*(\{[^\n]*)?Apply/, "Apply is off for a stale answer");
  assert.match(panel, /The sheet changed since this answer\. Ask again\./);
});

test("nothing is ticked, saved or applied by itself", () => {
  const panel = src("FormulaAssistant.tsx");
  assert.doesNotMatch(panel, /saveFormula|persist\(/);
  assert.match(panel, /useState<Set<number>>\(new Set\(\)\)/);
  assert.doesNotMatch(panel, /useEffect/, "nothing runs without a press");
  assert.equal(panel.match(/setTicked\(new Set\(\)\)/g)?.length, 1);
  assert.match(panel, /if \(reply\.ok\) \{[\s\S]{0,300}?setTicked\(new Set\(\)\)/, "a failed question keeps the ticks");
});

test("Ask AI is a grey button and the panel stays mounted", () => {
  const bench = src("FormulaBench.tsx");
  const button = bench.match(/<Button(?:(?!<\/Button>)[\s\S])*?>\s*Ask AI\s*<\/Button>/)?.[0];
  assert.ok(button, "an Ask AI button");
  assert.match(button!, /aria-expanded=\{assistantOpen\}/);
  assert.doesNotMatch(button!, /variant=/);
  assert.ok(bench.indexOf(button!) < bench.indexOf('"Save formula"'));
  assert.match(bench, /hidden=\{!assistantOpen\}[^>]*>\s*<FormulaAssistant/);
});

test("the question does not queue behind Save, and a signed-out owner is told", () => {
  const panel = src("FormulaAssistant.tsx");
  assert.match(panel, /fetch\("\/api\/assistant"/);
  assert.doesNotMatch(panel, /@\/app\/actions/);
  assert.match(panel, /redirect: "manual"/);
  assert.match(panel, /res\.status === 401 \|\| res\.type === "opaqueredirect"/);
  assert.match(panel, /You are signed out\. Sign in and ask again\./);
});

test("the applied line knows about saving, and about a newer answer", () => {
  const panel = src("FormulaAssistant.tsx");
  assert.match(panel, /Applied to the sheet\.\{dirty \? " Not saved yet\." : ""\}/);
  assert.match(panel, /applied\?\.answer === answer \? "Undo" : "Undo last apply"/);
  assert.match(src("FormulaBench.tsx"), /<FormulaAssistant[^>]*?dirty=\{dirty\}/);
});

test("keyboard focus follows Apply and Undo, and only words are announced", () => {
  const panel = src("FormulaAssistant.tsx");
  assert.match(panel, /undoRef\.current\?\.focus\(\)/);
  assert.match(panel, /applyRef\.current/);
  for (const region of panel.split('<div aria-live="polite"').slice(1)) {
    assert.doesNotMatch(region.split("</div>")[0], /<ul|<TableWrap|<Button/);
  }
  assert.equal(panel.match(/aria-live/g)?.length, 2);
});

test("an edit made while saving stays unsaved", () => {
  const bench = src("FormulaBench.tsx");
  assert.match(bench, /await saveFormula\(fd\);[\s\S]{0,300}latest\.current\.components === components && latest\.current\.concentration === concentration\) setDirty\(false\)/);
  assert.match(bench, /useEffect\(\(\) => \{\s*latest\.current = \{ components, concentration \};/);
});

test("only the answer that was applied looks applied; any other stale one says so", () => {
  const panel = src("FormulaAssistant.tsx");
  assert.match(panel, /const appliedHere = appliedNow && applied\?\.answer === answer;/);
  assert.match(panel, /\(!stale \|\| appliedHere\)/, "effect table");
  assert.match(panel, /stale && !appliedHere &&/, "stale note");
  assert.match(panel, /changes\.length > 0 && !appliedHere &&/, "Tick all and Apply");
  assert.match(panel, /\{appliedNow && \(/, "Undo stays while the applied sheet is on screen, whatever the concentration");
});

test("a suggestion left out is not blamed on what the owner has", () => {
  const panel = src("FormulaAssistant.tsx");
  assert.match(panel, /1 suggestion was left out because it could not be used on this sheet\./);
  assert.match(panel, /suggestions were left out because they could not be used on this sheet\./);
});

test("applying or undoing clears the ticked lines, which are picked by position", () => {
  assert.match(src("FormulaBench.tsx"), /onChange=\{\(next\) => \{\s*setComponents\(next\);\s*setSelected\(new Set\(\)\);/);
});
