import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { assetUsage, brandHeaders, checkBrandAsset } from "../src/lib/brandAssets";
import { buildBackup } from "../src/lib/backup";
import { toPrintableHtml } from "../src/lib/export";
import { labelSheetHtml } from "../src/lib/labels";
import type { Layout } from "../src/lib/labelTemplate";

const src = (...p: string[]) => fs.readFileSync(path.join(__dirname, "..", ...p), "utf8").replace(/\r\n/g, "\n");
const MB = 1024 * 1024;

test("uploads are classified by extension and size", () => {
  assert.deepEqual(checkBrandAsset({ name: "Brand.woff2", size: 1.9 * MB }), { ok: true, kind: "font", mime: "font/woff2" });
  assert.deepEqual(checkBrandAsset({ name: "logo.svg", size: 1000 }), { ok: true, kind: "image", mime: "image/svg+xml" });
  const gif = checkBrandAsset({ name: "logo.gif", size: 10 });
  assert.equal(gif.ok, false);
  const font = checkBrandAsset({ name: "Big.ttf", size: 2.1 * MB });
  assert.ok(!font.ok && font.error.includes("2 MB"));
  const png = checkBrandAsset({ name: "logo.png", size: 1.1 * MB });
  assert.ok(!png.ok && png.error.includes("1 MB"));
});

test("usage lists templates using the asset as image, picture or font, and the print settings", () => {
  const layout = (l: Partial<Layout>): Layout => ({ arrangement: "column", pictureAssetId: null, marginMm: 2, elements: [], ...l });
  const text = { kind: "text", id: "t", text: "x", fontId: "A", sizePt: 8, minSizePt: 6, letterSpacing: 0, caps: false, align: "left", maxLines: 1, gapMm: 0 } as const;
  const image = { kind: "image", id: "i", assetId: "A", widthMm: 10, dither: false, gapMm: 0 } as const;
  const used = assetUsage(
    "A",
    [
      { name: "Image", layout: layout({ elements: [image] }) },
      { name: "Picture", layout: layout({ pictureAssetId: "A" }) },
      { name: "Font", layout: layout({ elements: [text] }) },
      { name: "Other", layout: layout({ elements: [{ ...image, assetId: "B" }] }) },
    ],
    { printFontId: null, printLogoId: "A" },
  );
  assert.deepEqual(used, ["Image", "Picture", "Font", "Print logo"]);
});

test("served assets cannot run script", () => {
  const h = brandHeaders("image/svg+xml");
  assert.equal(h["Content-Type"], "image/svg+xml");
  assert.equal(h["X-Content-Type-Options"], "nosniff");
  assert.equal(h["Content-Security-Policy"], "default-src 'none'; style-src 'unsafe-inline'; img-src data:");
  assert.equal(h["Cache-Control"], "private, max-age=31536000, immutable");
});

test("a table print is unchanged without a brand, and carries the font and logo with one", () => {
  const rows = [{ n: "Rose" }, { n: "Oud" }];
  const cols = [{ key: "n", header: "Name", value: (r: { n: string }) => r.n }];
  const plain = toPrintableHtml(rows, cols, "Materials");
  const stamp = (s: string) => s.replace(/ · [^<]*<\/div>/, " · STAMP</div>");
  assert.equal(
    stamp(plain),
    `<!doctype html><html><head><meta charset="utf-8"><title>Materials</title>
<style>
  @page { margin: 14mm; }
  body { font: 11px -apple-system, "Segoe UI", system-ui, sans-serif; color: #111; }
  h1 { font-size: 15px; margin: 0 0 2px; }
  .meta { color: #666; font-size: 10px; margin-bottom: 10px; }
  table { border-collapse: collapse; width: 100%; }
  th, td { border-bottom: 1px solid #ddd; padding: 4px 6px; vertical-align: top; }
  th { border-bottom: 1.5px solid #333; font-size: 9px; letter-spacing: .06em;
       text-transform: uppercase; color: #333; }
  tr { break-inside: avoid; }
  thead { display: table-header-group; }
</style></head><body>
<h1>Materials</h1>
<div class="meta">2 rows · STAMP</div>
<table><thead><tr><th style="text-align:left">Name</th></tr></thead><tbody><tr><td style="text-align:left">Rose</td></tr><tr><td style="text-align:left">Oud</td></tr></tbody></table>
<script>window.addEventListener("load", () => { window.focus(); window.print(); });<\/script>
</body></html>`,
  );
  const branded = toPrintableHtml(rows, cols, "Materials", { fontUrl: "http://x/f", logoUrl: "http://x/l" });
  assert.ok(branded.includes("@font-face") && branded.includes('"Atelier Print"') && branded.includes('src="http://x/l"'));
});

test("built-in labels take the print font", () => {
  const o = { format: "a4-21", kind: "bench", batch: { code: "B", date: "2026-12-19", volumeMl: 50, concentration: 20, formulaName: "Oud", formulaVersion: 1 }, readyOn: "2027-01-30", houseName: "M", copies: 1 } as const;
  assert.ok(!labelSheetHtml(o).includes("Atelier Print"));
  const html = labelSheetHtml({ ...o, fontUrl: "http://x/f" });
  assert.ok(html.includes("@font-face") && html.includes('"Atelier Print"'));
});

test("the asset route needs a session and sends the safe headers", () => {
  const route = src("src/app/api/brand/[id]/route.ts");
  assert.ok(route.includes("requireSession()") && route.includes("brandHeaders("));
});

test("a backup without files leaves brand asset contents out, one with files keeps them", () => {
  const row = { id: "a", kind: "font", name: "F", mime: "font/ttf", dataUrl: "data:font/ttf;base64,AAAA", size: 3 };
  assert.equal(buildBackup({ brandAssets: [row] }, { now: new Date(0), includeFiles: false }).tables.brandAssets[0].dataUrl, null);
  assert.equal(buildBackup({ brandAssets: [row] }, { now: new Date(0), includeFiles: true }).tables.brandAssets[0].dataUrl, row.dataUrl);
});

test("print waits for the brand font only when there is one", () => {
  const rows = [{ n: "Rose" }];
  const cols = [{ key: "n", header: "Name", value: (r: { n: string }) => r.n }];
  const o = { format: "a4-21", kind: "bench", batch: { code: "B", date: "2026-12-19", volumeMl: 50, concentration: 20, formulaName: "Oud", formulaVersion: 1 }, readyOn: "2027-01-30", houseName: "M", copies: 1 } as const;
  const plain = 'window.addEventListener("load", () => { window.focus(); window.print(); });';
  assert.ok(toPrintableHtml(rows, cols, "T").includes(plain));
  assert.ok(labelSheetHtml(o).includes(plain));
  for (const html of [toPrintableHtml(rows, cols, "T", { fontUrl: "http://x/f" }), labelSheetHtml({ ...o, fontUrl: "http://x/f" })]) {
    assert.ok(html.includes("document.fonts.load") && html.includes("setTimeout(r, 3000)") && !html.includes(plain));
  }
});

test("urls cannot break out of the print page", () => {
  const rows = [{ n: "Rose" }];
  const cols = [{ key: "n", header: "Name", value: (r: { n: string }) => r.n }];
  const html = toPrintableHtml(rows, cols, "T", { fontUrl: 'http://x/f"); } body { color: red', logoUrl: 'http://x/l"><script>1</script>' });
  assert.ok(!html.includes('f");') && !html.includes('l"><script>1'));
  assert.ok(html.includes("%22") && html.includes("&quot;"));
});

test("deleting an asset is guarded and confirmed", () => {
  const act = src("src/app/actions/labels.ts");
  assert.ok(act.includes("parseLayout(") && act.includes("catch (err)"));
  assert.ok(src("src/components/SettingsClient.tsx").includes("<DeleteConfirmModal"));
});

test("every print script is closed", () => {
  const rows = [{ n: "Rose" }];
  const cols = [{ key: "n", header: "Name", value: (r: { n: string }) => r.n }];
  const o = { format: "a4-21", kind: "bench", batch: { code: "B", date: "2026-12-19", volumeMl: 50, concentration: 20, formulaName: "Oud", formulaVersion: 1 }, readyOn: "2027-01-30", houseName: "M", copies: 1 } as const;
  const count = (s: string, n: string) => s.split(n).length - 1;
  for (const html of [
    toPrintableHtml(rows, cols, "T"), toPrintableHtml(rows, cols, "T", { fontUrl: "http://x/f" }),
    labelSheetHtml(o), labelSheetHtml({ ...o, fontUrl: "http://x/f" }),
  ]) {
    assert.ok(!html.includes("<\\/script>"));
    assert.equal(count(html, "<script>"), 1);
    assert.equal(count(html, "</script>"), 1);
  }
});

test("the in-page print font is fetched before the first print, but only applied when printing", () => {
  const s = src("src/components/BrandPrintHead.tsx");
  assert.match(s, /useEffect\(\(\) => \{\s*if \(fontId\) document\.fonts\.load\('12px "Atelier Print"'\)\.catch\(\(\) => \{\}\);[^\n]*\s*\}, \[fontId\]\)/);
  assert.ok(s.indexOf("@font-face {") < s.indexOf("@media print {"), "the face is declared outside @media print so load() finds it");
  assert.match(s, /@media print \{ body, body \* \{ font-family: "Atelier Print"/);
});
