import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { SAMPLE_VALUES } from "../src/lib/labelFields";
import { layoutLabel } from "../src/lib/labelLayout";
import { starterTemplate, type LabelTemplate, type TextEl } from "../src/lib/labelTemplate";

const src = (...p: string[]) => fs.readFileSync(path.join(__dirname, "..", ...p), "utf8").replace(/\r\n/g, "\n");
const r = src("src", "lib", "labelRender.ts");

test("render waits for fonts and images before measuring", () => {
  assert.ok(r.indexOf("await ensureFonts") >= 0 && r.indexOf("layoutLabel(") >= 0);
  assert.ok(r.indexOf("await ensureFonts") < r.indexOf("layoutLabel("));
  assert.match(r, /await [^\n]*decode\(\)/);
  assert.ok(r.indexOf("await Promise.all(assetIds") >= 0);
  assert.ok(r.indexOf("await Promise.all(assetIds") < r.indexOf("layoutLabel("));
});
test("a font that fails to load is left out, flagged as missing (which blocks printing) and not fetched again", async () => {
  const fetched: string[] = [];
  const g = globalThis as Record<string, unknown>;
  g.FontFace = class {
    constructor(_family: string, readonly source: string) {
      fetched.push(source);
    }
    async load() {
      if (this.source.includes("gone")) throw new Error("404");
      return this;
    }
  };
  g.document = { fonts: { add() {} } };
  const { ensureFonts } = await import("../src/lib/labelRender");
  const fonts = await ensureFonts(["didot", "gone"]);
  assert.deepEqual(fonts, { didot: "brand-didot" }, "one lost font does not blank the label");
  assert.deepEqual(await ensureFonts(["gone", "didot"]), { didot: "brand-didot" });
  assert.deepEqual(fetched, ["url(/api/brand/didot)", "url(/api/brand/gone)"], "each font is fetched once a session, failed or not");
  const template = { id: "t", ...starterTemplate("T", "Maison Rivera Perfumery") } as LabelTemplate;
  template.layout.elements = [{ ...(template.layout.elements[1] as TextEl), fontId: "gone" }];
  const issues = layoutLabel({ template, values: SAMPLE_VALUES, measure: () => 1, images: {}, fonts }).issues;
  assert.deepEqual(issues.map((i) => [i.elementId, i.kind]), [["title", "missing-font"]], "flagged, never silently drawn in the fallback");
  assert.match(r, /const fonts = await ensureFonts\(fontIds\);[\s\S]*layoutLabel\(\{[\s\S]*fonts,/);
  assert.match(src("src", "components", "LabelPrintDialog.tsx"), /if \(r\.issues\.length\) throw/);
  assert.doesNotMatch(r, /catch\s*(\([^)]*\))?\s*\{\s*\}/);
});
test("letter spacing is applied on the canvas", () => assert.match(r, /\.letterSpacing\s*=/));
test("asset urls go through the brand route", () => {
  assert.match(src("src", "lib", "brandAssets.ts"), /\/api\/brand\//);
});
