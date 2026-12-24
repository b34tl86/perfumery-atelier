import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";

const src = (f: string) => fs.readFileSync(path.join(__dirname, "..", "src", "components", f), "utf8").replace(/\r\n/g, "\n");

test("an answer only applies to the sheet it was asked about", () => {
  const panel = src("FormulaAssistant.tsx");
  assert.match(panel, /const stale = components !== asked;/);
  assert.match(panel, /disabled=\{stale \|\|[^}]*\}[^>]*>\s*(\{[^\n]*)?Apply/, "Apply is off for a stale answer");
  assert.match(panel, /The sheet changed since this answer\. Ask again\./);
});

test("nothing is ticked, saved or applied by itself", () => {
  const panel = src("FormulaAssistant.tsx");
  assert.doesNotMatch(panel, /saveFormula|persist\(/);
  assert.match(panel, /useState<Set<number>>\(new Set\(\)\)/);
  assert.doesNotMatch(panel, /useEffect/, "nothing runs without a press");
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
