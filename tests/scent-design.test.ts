import assert from "node:assert/strict";
import test from "node:test";
import fs from "node:fs";
import path from "node:path";

const src = path.join(__dirname, "..", "src");
const read = (...p: string[]) => fs.readFileSync(path.join(src, ...p), "utf8");
const walk = (d: string): string[] =>
  fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : /\.tsx$/.test(e.name) ? [path.join(d, e.name)] : []));
const pages = walk(src).map((f) => [path.relative(src, f), fs.readFileSync(f, "utf8")] as const);

test("colour means scent: the chrome is neutral, the accent is ivory", () => {
  const css = read("app", "globals.css");
  assert.ok(/--color-jade:\s+#f4ede1;/.test(css), "the accent token is ivory");
  assert.ok(/--color-ink-950: #0f0e0c;/.test(css), "the ink is warm and neutral");
  assert.ok(/--color-top:\s+#4cc9e8;/.test(css) && /--color-heart: #e8749b;/.test(css) && /--color-base:\s+#e0a458;/.test(css), "the scent keeps its colours");
});

test("no Tailwind colour from outside the app's palette", () => {
  const off = /\b(?:bg|text|border|ring|from|to|via|fill|stroke)-(?:emerald|green|rose|red|amber|yellow|orange|indigo|blue|sky|violet|purple|zinc|slate|gray|pink|fuchsia|teal|cyan|lime)-\d{2,3}\b/;
  for (const [file, text] of pages) assert.ok(!off.test(text), `${file} uses ${text.match(off)?.[0]}`);
});

test("labels are sentence case and never under 11px", () => {
  for (const [file, text] of pages) {
    assert.ok(!/className=(?:"[^"]*|\{`[^`]*)\buppercase\b/.test(text), `${file} sets text in capitals`);
    assert.ok(!/text-\[(?:[0-9]|10)px\]/.test(text), `${file} has text under 11px`);
  }
});

test("names are set in the display face, and formulas and accords carry their scent strip", () => {
  assert.ok(read("app", "layout.tsx").includes("Bodoni_Moda"));
  assert.ok(/<h1 className="font-display/.test(read("components", "ui.tsx")), "the shared page header");
  for (const f of ["FormulaBench.tsx", "AccordBench.tsx"]) {
    const t = read("components", f);
    assert.ok(/<h1 className="font-display/.test(t), `${f} title`);
    assert.ok(t.includes("<ScentStrip pyramid={analysis.pyramid} />"), `${f} strip`);
  }
  assert.ok(read("app", "page.tsx").includes("<PageHeader"), "the dashboard has the same header as every page");
});

test("no decoration that is not information", () => {
  assert.ok(!read("components", "FormulaVisuals.tsx").includes("Particle"), "the starfield is gone");
});

test("chart labels stay readable", () => {
  assert.ok(!/fill-ink-[5-9]00/.test(read("components", "FormulaVisuals.tsx")), "no text drawn in a border colour");
});
