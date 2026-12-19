import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";

const src = (...p: string[]) => fs.readFileSync(path.join(__dirname, "..", ...p), "utf8").replace(/\r\n/g, "\n");
const r = src("src", "lib", "labelRender.ts");

test("render waits for fonts and images before measuring", () => {
  assert.ok(r.indexOf("await ensureFonts") >= 0 && r.indexOf("layoutLabel(") >= 0);
  assert.ok(r.indexOf("await ensureFonts") < r.indexOf("layoutLabel("));
  assert.match(r, /await [^\n]*decode\(\)/);
  assert.ok(r.indexOf("await Promise.all(assetIds") >= 0);
  assert.ok(r.indexOf("await Promise.all(assetIds") < r.indexOf("layoutLabel("));
});
test("a failed font load rejects instead of falling back", () => {
  assert.match(r, /could not be loaded/);
  assert.doesNotMatch(r, /catch\s*(\([^)]*\))?\s*\{\s*\}/);
});
test("letter spacing is applied on the canvas", () => assert.match(r, /\.letterSpacing\s*=/));
test("asset urls go through the brand route", () => {
  assert.match(src("src", "lib", "brandAssets.ts"), /\/api\/brand\//);
});
