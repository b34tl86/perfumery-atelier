import assert from "node:assert/strict";
import test from "node:test";
import fs from "node:fs";
import path from "node:path";

const src = path.join(__dirname, "..", "src");
const read = (...p: string[]) => fs.readFileSync(path.join(src, ...p), "utf8");
const walk = (d: string): string[] =>
  fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : /\.tsx$/.test(e.name) ? [path.join(d, e.name)] : []));
const pages = walk(src).map((f) => [path.relative(src, f), fs.readFileSync(f, "utf8")] as const);

test("three built-in schemes: light (Frost) by default, dark (Graphite) and atlas from Settings", () => {
  const css = read("app", "globals.css");
  assert.ok(/--color-ink-950: #dadde1;/.test(css), "light (Frost) is the default ground");
  assert.ok(css.includes('[data-scheme="dark"]') && css.includes('[data-scheme="atlas"]'), "dark and atlas override the tokens");
  assert.ok(/--color-top:\s+#0a7391;/.test(css) && /--color-heart: #b02c5f;/.test(css) && /--color-base:\s+#8a5a0c;/.test(css), "the scent keeps its colours");
  assert.ok(/--color-fam-woody:/.test(css), "odour families have their legend colours");
  assert.ok(read("app", "layout.tsx").includes("data-scheme={scheme}"), "the server paints the chosen scheme first");
});

test("no Tailwind colour from outside the app's palette", () => {
  const off = /\b(?:bg|text|border|ring|from|to|via|fill|stroke)-(?:emerald|green|rose|red|amber|yellow|orange|indigo|blue|sky|violet|purple|zinc|slate|gray|pink|fuchsia|teal|cyan|lime)-\d{2,3}\b/;
  for (const [file, text] of pages) assert.ok(!off.test(text), `${file} uses ${text.match(off)?.[0]}`);
});

test("labels are sentence case and never under 11px", () => {
  for (const [file, text] of pages) {
    // The one exception, asked for by the owner: the internal name in the inspired oils table.
    const checked = text.replace(/<span title="Internal name" className="[^"]*"/, "");
    assert.ok(!/className=(?:"[^"]*|\{`[^`]*)\buppercase\b/.test(checked), `${file} sets text in capitals`);
    assert.ok(!/text-\[(?:[0-9]|10)px\]/.test(text), `${file} has text under 11px`);
  }
});

test("names are set in the display face, and formulas and accords carry their scent strip", () => {
  assert.ok(read("app", "layout.tsx").includes("Outfit"));
  assert.ok(/<h1 className="font-display/.test(read("components", "ui.tsx")), "the shared page header");
  for (const f of ["FormulaBench.tsx", "AccordBench.tsx"]) {
    const t = read("components", f);
    assert.ok(/<h1 className="font-display/.test(t), `${f} title`);
    assert.ok(t.includes("<ScentStrip pyramid={analysis.pyramid} />"), `${f} strip`);
  }
  assert.ok(read("components", "BenchOverview.tsx").includes("<PageHeader"), "the dashboard has the same header as every page");
});

test("no decoration that is not information", () => {
  assert.ok(!read("components", "FormulaVisuals.tsx").includes("Particle"), "the starfield is gone");
});

test("chart labels stay readable", () => {
  assert.ok(!/fill-ink-[5-9]00/.test(read("components", "FormulaVisuals.tsx")), "no text drawn in a border colour");
});
