# Label Designer and NIIMBOT Printing Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A Labels page to design and save label templates from uploaded fonts and images, and printing of a batch's labels from Production straight to a NIIMBOT M2 (or A4/roll), with `{title}` taken from the perfume's internal name.

**Architecture:** Pure modules (template types, field values, layout engine, bitmap helpers) carry all the logic and are tested in node with an injected text measurer. One thin client renderer draws a layout onto a canvas; that canvas feeds the live preview, the NIIMBOT (via `@mmote/niimbluelib`), and A4/roll printing (as PNGs in a print page). Templates and brand assets live in two new Postgres tables; assets are served by one route handler so pages never inline megabytes of font data.

**Tech Stack:** Next.js 16 App Router (read `node_modules/next/dist/docs/` before any route file), React client components, Tailwind v4, Drizzle on Neon, zod, `@mmote/niimbluelib@0.47.0` (new), `qrcode-generator@2.0.4` (new), node:test via tsx.

**Spec:** `docs/superpowers/specs/2026-12-20-label-designer-design.md`

## Global Constraints

- Source files use CRLF; restore with `perl -pi -e 's/\r?\n/\r\n/' <file>` after any tool that writes LF. Tests normalise `\r\n` when reading source.
- Schema changes ship only as the idempotent SQL script `scripts/add-label-designer.sql`; it is run on Neon **with the owner's approval** before anything deploys (dev and prod share the database).
- Files are stored as data URLs in the database. Limits: fonts (TTF, OTF, WOFF, WOFF2) ≤ 2 MB; images (PNG, JPG, SVG) ≤ 1 MB.
- Printer: NIIMBOT M2 = library model `M2_H`: 300 dpi (11.81 dots/mm), print head 567 px, direction `top`, density 1–5 default 3, print task `B1`.
- Direct printing needs Chrome or Edge (Web Bluetooth / Web Serial) on HTTPS or localhost; other browsers see "Direct printing needs Chrome or Edge" and can still print A4/roll.
- `{title}` order: batch's own oil (`batch-<batchId>`) internal name → non-deleted oil linked to this formula or an earlier version (nearest version first, then most recently updated) → formula name. Never stored on a template.
- Nothing is clipped silently: overflow marks the element in the editor and blocks printing that template.
- The existing built-in Bench/Bottle labels and `settings.labelFormat` keep working unchanged.
- Dev server runs on port 3001 with `ATELIER_DEV_LOGIN=1`, never 3000.

## Review Focus

1. **Fonts not loaded at render time**: the canvas would silently draw the fallback font, so the printed label differs from the design. Render must await every font the layout uses, and a font that fails to load is a visible error that blocks printing (Task 5 test).
2. **A long perfume name on a small label** (e.g. a 40-character internal name on 50×30): it wraps to max lines, shrinks to the minimum size, and if it still doesn't fit it is flagged rather than drawn past the edge (Task 3 test).
3. **A template referencing a deleted or missing brand asset** (asset deleted, or a backup restored without it): the layout reports "missing image/font" and the preview shows it. No crash, no blank label printed (Task 3 test).
4. **An uploaded SVG containing script**, served from the app's own origin: the asset route must send `Content-Security-Policy: default-src 'none'; style-src 'unsafe-inline'; img-src data:` and `X-Content-Type-Options: nosniff`, so opening it can't run code in the app (Task 6 test).
5. **The printer disconnecting or the user cancelling mid-print**: the print task is always ended, the dialog returns to a printable state with the error in plain words, and the next Print works without a page reload (Task 8 test).

---

## File Structure

| File | Responsibility |
|---|---|
| `scripts/add-label-designer.sql` | Creates `label_templates`, `brand_assets`; adds `settings.print_font_id`, `settings.print_logo_id` |
| `src/db/schema.ts` | Drizzle definitions for the above |
| `src/lib/backup.ts` | Adds both tables to `BACKUP_TABLES` |
| `src/lib/labelTemplate.ts` | Template types, zod parsing, M2 paper presets, starter template |
| `src/lib/labelFields.ts` | `{title}` resolver, field values for a batch, `{field}` filling |
| `src/lib/labelLayout.ts` | Pure layout engine: template + values + measurer → draw ops + issues |
| `src/lib/labelBitmap.ts` | Threshold/dither, head crop, paper-mismatch check, QR and Code128 matrices |
| `src/lib/labelRender.ts` | Client: font loading, canvas drawing of draw ops, PNG export |
| `src/lib/brandAssets.ts` | Upload checks, usage lookup, asset URL helper |
| `src/app/actions/labels.ts` | Server actions: templates CRUD, brand asset upload/delete |
| `src/app/api/brand/[id]/route.ts` | Serves an asset's bytes with safe headers and long caching |
| `src/lib/niimbot.ts` | Client: connect (Bluetooth/USB), printer info, print a canvas |
| `src/app/labels/page.tsx`, `src/components/LabelsClient.tsx`, `src/components/LabelEditor.tsx`, `src/components/LabelPreview.tsx` | Labels page, template list, editor panels, live preview |
| `src/components/ProductionClient.tsx` | `LabelDialog` gains template picker, title field, printer bar, NIIMBOT printing |
| `src/components/SettingsClient.tsx`, `src/app/actions/index.ts`, `src/db/queries.ts` | Brand panel; print font/logo settings |
| `src/lib/export.ts`, `src/lib/labels.ts`, `src/components/BrandPrintHead.tsx` | Brand font/logo on table PDFs, built-in labels, formula/accord sheets; `imageSheetHtml` for template PNGs on A4/roll |

---

### Task 1: Storage, types and presets

**Files:**
- Create: `scripts/add-label-designer.sql`, `src/lib/labelTemplate.ts`, `tests/label-template.test.ts`
- Modify: `src/db/schema.ts`, `src/db/queries.ts`, `src/lib/backup.ts`

**Interfaces:**
- Produces (`src/lib/labelTemplate.ts`):
  - `type PaperTarget = "niimbot" | "a4-21" | "roll-62x29"`
  - `type Paper = { preset: string; target: PaperTarget; widthMm: number; heightMm: number; dpi: 203 | 300; direction: "top" | "left"; rounded: boolean }`
  - `type TextEl = { kind: "text"; id: string; text: string; fontId: string | null; sizePt: number; minSizePt: number; letterSpacing: number /* % of size */; caps: boolean; align: "left" | "center" | "right"; maxLines: number; gapMm: number }`
  - `type ImageEl = { kind: "image"; id: string; assetId: string; widthMm: number; dither: boolean; gapMm: number }`
  - `type OrnamentEl = { kind: "ornament"; id: string; style: "wave" | "double-wave" | "line" | "dots"; widthMm: number; strokeMm: number; gapMm: number }`
  - `type CodeEl = { kind: "qr" | "barcode"; id: string; content: string; sizeMm: number; gapMm: number }`
  - `type LabelElement = TextEl | ImageEl | OrnamentEl | CodeEl`
  - `type Layout = { arrangement: "column" | "picture-left"; pictureAssetId: string | null; marginMm: number; elements: LabelElement[] }`
  - `type LabelTemplate = { id: string; name: string; paper: Paper; layout: Layout }`
  - `PAPER_PRESETS: { key: string; label: string; paper: Paper }[]`: keys `m2-50x30`, `m2-50x50`, `m2-50x70`, `m2-40x30`, `m2-40x40`, `m2-40x60` (target niimbot, 300 dpi, direction top), `a4-21` (63.5×38.1), `roll-62x29` (62×29); `custom` is a preset value meaning "user typed the size".
  - `parsePaper(v: unknown): Paper`, `parseLayout(v: unknown): Layout`: zod; throw `Error` with a plain message on invalid input. Width/height 5–200 mm; sizes > 0; `maxLines` 1–4; at most 30 elements.
  - `starterTemplate(name: string): Omit<LabelTemplate, "id">`: `m2-50x50`, column layout reproducing reference label 1: `{house}` (8 pt, spacing 40, caps), `{title}` (22 pt, min 12, spacing 5, caps, maxLines 2), `double-wave` ornament 18 mm, `{strength}` (7 pt, spacing 40, caps), `{volume} | {floz}` (6 pt, spacing 40, caps, gap 4 mm); all centred, fontId null.
- Produces (schema): `labelTemplates` (`label_templates`: id text pk, name text not null, paper jsonb not null, layout jsonb not null, created_at, updated_at, deleted_at); `brandAssets` (`brand_assets`: id text pk, kind text not null, name text not null, mime text not null, data_url text not null, size integer not null, created_at); `settings.printFontId` (`print_font_id` text null), `settings.printLogoId` (`print_logo_id` text null).

- [ ] **Step 1: Write the failing tests** in `tests/label-template.test.ts`:

```ts
test("M2 presets are 300 dpi, top-fed and NIIMBOT-targeted", () => {
  const m2 = PAPER_PRESETS.filter((p) => p.key.startsWith("m2-"));
  assert.deepEqual(m2.map((p) => p.key), ["m2-50x30","m2-50x50","m2-50x70","m2-40x30","m2-40x40","m2-40x60"]);
  for (const p of m2) assert.deepEqual([p.paper.dpi, p.paper.direction, p.paper.target], [300, "top", "niimbot"]);
  assert.deepEqual(PAPER_PRESETS.find((p) => p.key === "a4-21")!.paper.widthMm, 63.5);
});
test("starter template reproduces reference label 1", () => {
  const t = starterTemplate("Square");
  assert.equal(t.paper.preset, "m2-50x50");
  assert.deepEqual(t.layout.elements.map((e) => e.kind === "text" ? e.text : e.kind), ["{house}","{title}","ornament","{strength}","{volume} | {floz}"]);
});
test("parseLayout rejects junk and over-long element lists", () => {
  assert.throws(() => parseLayout({ arrangement: "grid" }));
  assert.throws(() => parseLayout({ ...starterTemplate("x").layout, elements: Array(31).fill(starterTemplate("x").layout.elements[0]) }));
  assert.deepEqual(parseLayout(starterTemplate("x").layout), starterTemplate("x").layout);
});
test("parsePaper keeps sizes within 5 to 200 mm", () => {
  assert.throws(() => parsePaper({ ...PAPER_PRESETS[0].paper, widthMm: 2 }));
});
test("SQL script is idempotent and backups include the new tables", () => {
  const sql = src("scripts", "add-label-designer.sql");
  assert.match(sql, /CREATE TABLE IF NOT EXISTS "label_templates"/);
  assert.match(sql, /CREATE TABLE IF NOT EXISTS "brand_assets"/);
  assert.match(sql, /ADD COLUMN IF NOT EXISTS "print_font_id"/);
  assert.match(sql, /ADD COLUMN IF NOT EXISTS "print_logo_id"/);
  assert.match(src("src", "lib", "backup.ts"), /name: "labelTemplates"[\s\S]*name: "brandAssets"/);
});
```

- [ ] **Step 2: Run** `npx tsx --test tests/label-template.test.ts`. Expected: FAIL (module not found).
- [ ] **Step 3: Implement** `labelTemplate.ts`, the SQL script (header comment as in `scripts/add-label-format-setting.sql`), schema tables and columns, `DEFAULT_SETTINGS` additions (`printFontId: null, printLogoId: null`), and the two `BACKUP_TABLES` entries (labels "Label templates", "Brand assets"; key `id`).
- [ ] **Step 4: Run** `npx tsx --test tests/label-template.test.ts && npx tsc --noEmit`. Expected: PASS, no type errors.
- [ ] **Step 5: Commit** `feat: label template storage, types and M2 presets`.

---

### Task 2: Field values and the title rule

**Files:**
- Create: `src/lib/labelFields.ts`, `tests/label-fields.test.ts`

**Interfaces:**
- Consumes: `readyOn`, `strengthName` from `src/lib/labels.ts`.
- Produces:
  - `type FieldKey = "title" | "house" | "formula" | "version" | "code" | "made" | "ready" | "volume" | "floz" | "strength" | "concentration"`
  - `FIELD_KEYS: FieldKey[]`
  - `resolveTitle(o: { batchId: string; formula: { id: string; name: string; parentId: string | null } | null; formulas: { id: string; parentId: string | null }[]; oils: { id: string; name: string; formulaId: string | null; internalName: string | null; deletedAt: Date | null; updatedAt: Date }[] }): { title: string; source: string }`. `source` is one of `"batch oil"`, `"Inspired Oil '<oil name>'"`, `"formula name"`.
  - `labelValues(o: { batch: { code: string; date: string; volumeMl: number; concentration: number }; formula: { name: string; version: number }; title: string; houseName: string; maturationDays: number; macerationDays: number }): Record<FieldKey, string>`
  - `fillFields(text: string, values: Record<FieldKey, string>): { text: string; unknown: string[] }`
  - `SAMPLE_VALUES: Record<FieldKey, string>` (title "Éclat de Femme", house "House of Najris", volume "50 ml", floz "1.7 fl oz", strength "Extrait de parfum", …)

- [ ] **Step 1: Write the failing tests**:

```ts
const oil = (o: Partial<Oil>): Oil => ({ id: "o", name: "Oil", formulaId: null, internalName: null, deletedAt: null, updatedAt: new Date("2026-01-01"), ...o });
const v1 = { id: "f1", name: "Tonka Type Formula", parentId: null };
const v2 = { id: "f2", name: "Tonka Type Formula", parentId: "f1" };
const formulas = [v1, v2];

test("the batch's own oil name wins", () => {
  assert.deepEqual(resolveTitle({ batchId: "b1", formula: v2, formulas, oils: [oil({ id: "batch-b1", internalName: "Éclat de Femme" }), oil({ formulaId: "f2", internalName: "Other" })] }), { title: "Éclat de Femme", source: "batch oil" });
});
test("an oil linked to an earlier version is found through the version chain", () => {
  assert.equal(resolveTitle({ batchId: "b1", formula: v2, formulas, oils: [oil({ name: "Arabian Tonka Type", formulaId: "f1", internalName: "Midnight Citrus" })] }).source, "Inspired Oil 'Arabian Tonka Type'");
});
test("nearest version beats an older one; then most recently updated; deleted oils never count", () => {
  const oils = [oil({ formulaId: "f1", internalName: "Old" }), oil({ formulaId: "f2", internalName: "Near A", updatedAt: new Date("2026-02-01") }), oil({ formulaId: "f2", internalName: "Near B", updatedAt: new Date("2026-03-01") }), oil({ formulaId: "f2", internalName: "Gone", deletedAt: new Date(), updatedAt: new Date("2026-09-01") })];
  assert.equal(resolveTitle({ batchId: "b1", formula: v2, formulas, oils }).title, "Near B");
});
test("falls back to the formula name; blank internal names are ignored; a cyclic parent chain ends", () => {
  assert.deepEqual(resolveTitle({ batchId: "b1", formula: v2, formulas, oils: [oil({ id: "batch-b1", internalName: "  " })] }), { title: "Tonka Type Formula", source: "formula name" });
  const loop = [{ id: "a", parentId: "b" }, { id: "b", parentId: "a" }];
  assert.equal(resolveTitle({ batchId: "x", formula: { id: "a", name: "A", parentId: "b" }, formulas: loop, oils: [] }).title, "A");
});
test("values for a 50 ml extrait", () => {
  const v = labelValues({ batch: { code: "2026-10", date: "2026-12-19", volumeMl: 50, concentration: 20 }, formula: { name: "Tonka", version: 2 }, title: "Éclat de Femme", houseName: "House of Najris", maturationDays: 14, macerationDays: 28 });
  assert.deepEqual([v.volume, v.floz, v.strength, v.version, v.ready, v.concentration], ["50 ml", "1.7 fl oz", "Extrait de parfum", "v2", "2027-01-30", "20%"]);
});
test("fillFields replaces known fields and reports unknown ones", () => {
  assert.deepEqual(fillFields("{volume} | {floz} {nope}", SAMPLE_VALUES), { text: "50 ml | 1.7 fl oz {nope}", unknown: ["nope"] });
});
```

- [ ] **Step 2: Run** `npx tsx --test tests/label-fields.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement** `labelFields.ts`. The version chain walks `parentId` from the batch's formula with a visited set; distance 0 = the batch's formula. `floz` = `ml / 29.5735` to one decimal.
- [ ] **Step 4: Run** the test. Expected: PASS.
- [ ] **Step 5: Commit** `feat: label field values and internal-name title rule`.

---

### Task 3: Layout engine

**Files:**
- Create: `src/lib/labelLayout.ts`, `tests/label-layout.test.ts`

**Interfaces:**
- Consumes: Task 1 types; `fillFields` (Task 2).
- Produces:
  - `type FontSpec = { family: string; sizePx: number; letterSpacingPx: number }`
  - `type Measure = (text: string, font: FontSpec) => number` (width in px, letter spacing included)
  - `type DrawOp = { op: "text"; x: number; y: number /* baseline */; text: string; font: FontSpec; align: "left" | "center" | "right" } | { op: "image"; assetId: string; x: number; y: number; w: number; h: number; dither: boolean } | { op: "ornament"; style: OrnamentEl["style"]; x: number; y: number; w: number; strokePx: number } | { op: "qr" | "barcode"; content: string; x: number; y: number; size: number }`
  - `type LayoutIssue = { elementId: string; kind: "overflow" | "missing-image" | "missing-font" | "unknown-field"; detail: string }`
  - `layoutLabel(o: { template: LabelTemplate; values: Record<FieldKey, string>; measure: Measure; images: Record<string, { w: number; h: number }>; fonts: Record<string, string> /* assetId → family */ }): { widthPx: number; heightPx: number; ops: DrawOp[]; issues: LayoutIssue[] }`
- Rules the tests pin: px/mm = dpi / 25.4; pt → px = pt × dpi / 72; line height = 1.15 × size; text width excludes margins (`marginMm` each side); greedy word wrap up to `maxLines`, then shrink by 0.5 pt down to `minSizePt`; still too wide or too tall → `overflow`; `caps` uppercases with `toLocaleUpperCase()` (É stays É); the stack is centred vertically; `picture-left` puts the picture at full inner height on the left, a 2 mm gutter, the stack in the rest; null `fontId` uses family `"Atelier Label Sans"`.

- [ ] **Step 1: Write the failing tests** with a fake measurer `const measure: Measure = (t, f) => t.length * (f.sizePx * 0.6 + f.letterSpacingPx)`:
  - `"units: 50 mm at 300 dpi is 591 px wide"`: `widthPx === Math.round(50 * 300 / 25.4)`.
  - `"caps uppercase accented titles"`: an op's text is `"ÉCLAT DE FEMME"` for title `"Éclat de Femme"`.
  - `"long title wraps then shrinks, never overflows silently"`: a 40-character title on `m2-50x30` with `maxLines 2` either fits (op font size < start size) or yields an `overflow` issue for that element id, and no text op is wider than inner width.
  - `"stack is vertically centred"`: for the starter template, top of first op − 0 ≈ bottom space (± 1 px).
  - `"picture-left puts text right of the picture"`: every text op x (left-aligned) ≥ picture op `x + w + 2 mm in px`.
  - `"missing image and font are reported, not thrown"`: an `image` element with an unknown asset and a text element with an unknown `fontId` give `missing-image` and `missing-font` issues.
  - `"unknown fields are reported"`: `{nope}` gives an `unknown-field` issue.
- [ ] **Step 2: Run** `npx tsx --test tests/label-layout.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement** `layoutLabel` per the rules above.
- [ ] **Step 4: Run** the test. Expected: PASS.
- [ ] **Step 5: Commit** `feat: label layout engine`.

---

### Task 4: Bitmap helpers, QR and barcode

**Files:**
- Create: `src/lib/labelBitmap.ts`, `tests/label-bitmap.test.ts`
- Modify: `package.json` (add `qrcode-generator@2.0.4`)

**Interfaces:**
- Produces:
  - `toMono(gray: Uint8ClampedArray, w: number, h: number, mode: "threshold" | "dither"): Uint8Array` (1 = black; threshold 128; dither = Floyd–Steinberg)
  - `headCrop(widthPx: number, headPx: number): { x: number; width: number }`: centred crop when wider than the head
  - `paperMismatch(paper: Paper, roll: { widthMm?: number; heightMm?: number } | null): string | null`: null when sizes match within 1 mm or the roll is unknown; otherwise e.g. `"Loaded roll is 40 × 30 mm; this template is 50 × 50 mm."`
  - `qrMatrix(text: string): boolean[][]` (error correction M, via `qrcode-generator`)
  - `code128(text: string): boolean[]` (Code 128 B; bars as true/false modules incl. quiet zones). Throws for characters outside ASCII 32–126.
- [ ] **Step 1: Write the failing tests**: threshold of `[0,127,128,255]` → `[1,1,0,0]`; dither of a flat 50% gray 8×8 gives between 24 and 40 black pixels; `headCrop(591, 567)` → `{ x: 12, width: 567 }` and `headCrop(472, 567)` → `{ x: 0, width: 472 }`; `paperMismatch(m2-50x50, { widthMm: 50, heightMm: 30 })` names both sizes, and `paperMismatch(m2-50x50, null)` is null; `qrMatrix("2026-10")` is square with side ≥ 21; `code128("2026-10")` starts and ends with ≥ 10 false modules, and `code128("é")` throws.
- [ ] **Step 2: Run** `npx tsx --test tests/label-bitmap.test.ts`. Expected: FAIL.
- [ ] **Step 3: Install** `npm i qrcode-generator@2.0.4` and implement. The Code 128 B table is the standard 107-pattern table; checksum = (104 + Σ i·valueᵢ) mod 103.
- [ ] **Step 4: Run** the test. Expected: PASS.
- [ ] **Step 5: Commit** `feat: label bitmap, QR and barcode helpers`.

---

### Task 5: Canvas renderer and font loading

**Files:**
- Create: `src/lib/labelRender.ts`, `src/lib/brandAssets.ts` (only `brandAssetUrl` for now; Task 6 adds the rest), `tests/label-render.test.ts`

**Interfaces:**
- Consumes: `layoutLabel` (Task 3), `toMono`, `qrMatrix`, `code128` (Task 4), `brandAssetUrl(id: string): string` → `/api/brand/<id>`, created here in `src/lib/brandAssets.ts`.
- Produces (client-only; `"use client"` is not valid in a lib, so guard DOM use at call time):
  - `ensureFonts(fontIds: string[]): Promise<Record<string, string>>`: registers each brand font as a `FontFace` with family `brand-<id>` and source `url(/api/brand/<id>)`, awaits `load()`, adds it to `document.fonts`, caches per id. **Rejects** with `Error("Font <name> could not be loaded")` if any load fails.
  - `renderLabel(canvas: HTMLCanvasElement, o: { template: LabelTemplate; values: Record<FieldKey,string>; mono: boolean }): Promise<{ issues: LayoutIssue[] }>`: awaits `ensureFonts` and image decode **before** measuring, measures with `ctx.measureText` with `ctx.letterSpacing` set, draws ops, and when `mono` converts to black/white (`toMono`, dithering only inside image rects with `dither: true`).
  - `labelPng(o: same as renderLabel minus canvas): Promise<string>`: data URL.
- [ ] **Step 1: Write the failing source tests** (a DOM isn't available in node):

```ts
const r = src("src", "lib", "labelRender.ts");
test("render waits for fonts and images before measuring", () => {
  assert.ok(r.indexOf("await ensureFonts") < r.indexOf("layoutLabel("));
  assert.match(r, /await [^\n]*decode\(\)/);
});
test("a failed font load rejects instead of falling back", () => {
  assert.match(r, /could not be loaded/);
  assert.doesNotMatch(r, /catch\s*\([^)]*\)\s*\{\s*\}/);
});
test("letter spacing is applied on the canvas", () => assert.match(r, /\.letterSpacing\s*=/));
```

- [ ] **Step 2: Run** `npx tsx --test tests/label-render.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement** `labelRender.ts`. Ornament drawing: wave = sine with period 3 × stroke × 4 and amplitude 2 × stroke; double-wave = two waves 3 × stroke apart; dots = circles of the stroke diameter at 2 × stroke spacing. The built-in family `"Atelier Label Sans"` maps to the canvas font `ui-sans-serif, system-ui, sans-serif`.
- [ ] **Step 4: Run** the test and `npx tsc --noEmit`. Expected: PASS.
- [ ] **Step 5: Commit** `feat: canvas label renderer with font loading`.

---

### Task 6: Brand library and branded prints

**Files:**
- Create: `src/app/actions/labels.ts` (brand part), `src/app/api/brand/[id]/route.ts`, `src/components/BrandPrintHead.tsx`, `tests/brand-assets.test.ts`
- Modify: `src/lib/brandAssets.ts`, `src/components/SettingsClient.tsx`, `src/app/actions/index.ts` (save `printFontId`, `printLogoId`), `src/lib/export.ts`, `src/lib/labels.ts`, `src/app/globals.css` (`.print-only`), the formula and accord print sheets (`src/components/FormulaBench.tsx`, `src/components/AccordBench.tsx`)

**Interfaces:**
- Produces:
  - `checkBrandAsset(f: { name: string; size: number }): { ok: true; kind: "font" | "image"; mime: string } | { ok: false; error: string }`: by extension (`.ttf .otf .woff .woff2` → font; `.png .jpg .jpeg .svg` → image); limits 2 MB / 1 MB; errors in plain words.
  - `assetUsage(assetId: string, templates: { name: string; layout: Layout }[], settings: { printFontId: string | null; printLogoId: string | null }): string[]`: template names plus `"Print font"`/`"Print logo"` setting names.
  - `brandHeaders(mime: string): Record<string, string>`: always `Content-Type`, `X-Content-Type-Options: nosniff`, `Cache-Control: private, max-age=31536000, immutable`, and `Content-Security-Policy: default-src 'none'; style-src 'unsafe-inline'; img-src data:`.
  - Actions: `uploadBrandAsset(formData: FormData): Promise<{ ok: boolean; error?: string; id?: string }>` (fields `file`, `name`); `deleteBrandAsset(id: string): Promise<{ ok: boolean; error?: string }>` refuses while used, error lists the users. Both call `requireSession()` and `revalidatePath("/settings")`, `revalidatePath("/labels")`.
  - `toPrintableHtml(rows, cols, title, brand?: { fontUrl?: string; logoUrl?: string })` and `labelSheetHtml({ …, fontUrl?: string })`: optional; absent = output identical to today.
  - `<BrandPrintHead fontId logoId />`: an `@font-face` for family `"Atelier Print"` used only under `@media print`, and a `.print-only` logo `<img>` (height 12 mm) for the top of the sheet.
- [ ] **Step 1: Write the failing tests**: `checkBrandAsset` accepts `Brand.woff2` 1.9 MB as font and `logo.svg` as `image/svg+xml`; rejects `logo.gif`, a 2.1 MB font, and a 1.1 MB PNG with messages naming the limit; `assetUsage` lists a template using the asset as image, as picture-left picture, and as a text font, plus `"Print logo"`; `brandHeaders("image/svg+xml")` contains the CSP and `nosniff`; `toPrintableHtml` without `brand` equals its output before this task (snapshot the string for a two-row table), and with `fontUrl` contains `@font-face` and `"Atelier Print"`; `labelSheetHtml` with `fontUrl` contains it too; the route file calls `requireSession` and `brandHeaders`.
- [ ] **Step 2: Run** `npx tsx --test tests/brand-assets.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement.** Read `node_modules/next/dist/docs/` on route handlers and dynamic `params` first (Next 16: `params` is a Promise). The route decodes the stored data URL to bytes. Settings → **Brand** panel: list of assets (name, kind, size, Delete), upload form (file + name), and **Print font** / **Print logo** selects saved through the existing settings form. Callers of `toPrintableHtml`/`labelSheetHtml` pass `location.origin + brandAssetUrl(id)` when the setting is set.
- [ ] **Step 4: Run** `npm test && npx tsc --noEmit`. Expected: all pass.
- [ ] **Step 5: Commit** `feat: brand library and branded prints`.

---

### Task 7: Labels page and editor

**Files:**
- Create: `src/app/labels/page.tsx`, `src/components/LabelsClient.tsx`, `src/components/LabelEditor.tsx`, `src/components/LabelPreview.tsx`, `tests/labels-page.test.ts`
- Modify: `src/components/Sidebar.tsx`, `src/app/actions/labels.ts` (templates part), `src/db/queries.ts`

**Interfaces:**
- Consumes: Tasks 1–6.
- Produces:
  - Queries: `listLabelTemplates(): Promise<LabelTemplate[]>` (not deleted, by name); `listBrandAssets(): Promise<{ id; kind; name; mime; size }[]>` (no `data_url`).
  - Actions: `saveLabelTemplate(input: { id?: string; name: string; paper: unknown; layout: unknown }): Promise<{ ok: boolean; id?: string; error?: string }>`: validates with `parsePaper`/`parseLayout`, name 1–80 chars; `duplicateLabelTemplate(id)`, `renameLabelTemplate(id, name)`, `deleteLabelTemplate(id)` (sets `deleted_at`). All `requireSession()` and `revalidatePath("/labels")`.
  - `<LabelPreview template values />`: canvas at true proportions (CSS-scaled), re-rendered on change, shows `issues` under it in plain words.
- Behaviour: sidebar **Labels** under "Make", after Production. Left: template list with name, paper size and a small preview; **New** creates `starterTemplate("Untitled label")`. Right: **Paper** panel (preset select incl. Custom with width/height inputs, 300/203 dpi, rounded corners) and **Layout** panel (arrangement, picture select for picture-left, margin; element rows with every field of its type; add text/image/ornament/QR/barcode; reorder by drag and by up/down buttons; delete). Text rows have an **Insert field** menu of `FIELD_KEYS`. A **Preview with** select lists batches (newest first; default newest) or "Sample values" when none, using `resolveTitle` + `labelValues`. **Save** is explicit; unsaved changes show a dot on the template and leaving asks to confirm (`beforeunload` plus a confirm on switching templates). Elements with issues get a red outline.
- [ ] **Step 1: Write the failing tests**: sidebar has `{ href: "/labels", label: "Labels"` after Production; `saveLabelTemplate` calls `parsePaper` and `parseLayout` and `requireSession`; `deleteLabelTemplate` sets `deletedAt` (no `db.delete(labelTemplates)`); `listBrandAssets` selects no `dataUrl`; the page calls `requireSession`; `LabelsClient` has `beforeunload`.
- [ ] **Step 2: Run** `npx tsx --test tests/labels-page.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement** using the atelier's existing UI kit (`Panel`, `Field`, `Button`, `Modal` from `src/components/ui.tsx`/`Modal.tsx`). Read the Next 16 docs for page `searchParams` if used.
- [ ] **Step 4: Run** `npm test && npx tsc --noEmit`, then the browser check: run `scripts/add-label-designer.sql` on Neon **only after the owner approves** (ask), start or reuse the dev server on 3001, sign in as local dev, create a template from the starter, upload a font and the black mark image, rebuild reference labels 1 and 3, save, reload, and confirm both survive with matching previews. Screenshot both previews.
- [ ] **Step 5: Commit** `feat: Labels page with template editor`.

---

### Task 8: NIIMBOT printing from Production

**Files:**
- Create: `src/lib/niimbot.ts`, `tests/niimbot-print.test.ts`
- Modify: `package.json` (add `@mmote/niimbluelib@0.47.0`), `src/components/ProductionClient.tsx`, `src/app/production/page.tsx` (pass templates, oils, assets), `src/lib/labels.ts` (`imageSheetHtml`)

**Interfaces:**
- Consumes: everything above.
- Produces:
  - `directPrintSupported(): boolean`: `"bluetooth" in navigator || "serial" in navigator`.
  - `connectPrinter(via: "bluetooth" | "serial"): Promise<PrinterInfo>` with `type PrinterInfo = { model: string; densityMin: number; densityMax: number; densityDefault: number; labelTypes: { value: number; label: string }[]; roll: { widthMm?: number; heightMm?: number; remaining?: number } | null }`. Uses a dynamic `import("@mmote/niimbluelib")`, `instantiateClient`, model meta and RFID paper info; one module-level client kept for the session.
  - `printCanvas(canvas: HTMLCanvasElement, o: { copies: number; density: number; labelType: number; onProgress: (page: number, total: number) => void; signal: AbortSignal }): Promise<void>`: follows the fork's `PrintPreview.svelte` sequence (`newPrintTask` with the detected task name → `printInit` → `ImageEncoder.encodeCanvas(canvas, direction)` → `printPage(encoded, copies)` → `waitForFinished`), crops to the head with `headCrop`, and **always** calls `printEnd` in `finally`. Printer errors become plain sentences (cover open, no paper, disconnected).
  - `imageSheetHtml(o: { format: LabelFormat; png: string; copies: number }): string`: same grid/page CSS as `labelSheetHtml`, each label an `<img>` filling the cell.
- Dialog behaviour (`LabelDialog`): template select lists **Bench (built-in)**, **Bottle (built-in)**, then saved templates; built-ins behave exactly as today. For a saved template: a **Title** field pre-filled by `resolveTitle` with "from …" source text under it, edits apply to this print only; a preview (`LabelPreview`); copies. If its paper target is A4/roll → Print opens `imageSheetHtml` via `openPrintWindow`. If NIIMBOT → a printer bar: **Connect via Bluetooth** / **Connect via USB** (hidden with "Direct printing needs Chrome or Edge" when unsupported); when connected, model, roll size and remaining, density (min–max, default from printer), label type (default from the roll); density and label type remembered in `localStorage` key `atelier.niimbot`. A mismatch from `paperMismatch` shows a warning and turns Print into **Print anyway**. Any layout issue disables Print with the issue text. While printing: "Printing label n of N" and **Cancel** (aborts). Errors are shown in the dialog in `text-danger`, and Print stays usable.
- [ ] **Step 1: Write the failing tests**: `imageSheetHtml` with 22 copies on `a4-21` gives two `class="sheet"` sections and 22 `<img`; source of `niimbot.ts` has `finally` containing `printEnd`, a dynamic `import("@mmote/niimbluelib")`, and uses `headCrop`; `ProductionClient.tsx` contains `"Direct printing needs Chrome or Edge"`, `"Print anyway"`, `resolveTitle(`, `paperMismatch(`, and `atelier.niimbot`; the Print button is disabled when `issues.length`.
- [ ] **Step 2: Run** `npx tsx --test tests/niimbot-print.test.ts`. Expected: FAIL.
- [ ] **Step 3: Install** `npm i @mmote/niimbluelib@0.47.0` and implement.
- [ ] **Step 4: Run** `npm test && npx tsc --noEmit && npm run build`. Expected: all pass and the build succeeds (proves the library is never imported on the server). Browser check on 3001: the dialog lists templates, the title shows its source, an A4 template prints a correct sheet (save as PDF and look), and in a non-Chromium engine the NIIMBOT notice appears. **Owner check at the bench** (cannot be automated): connect the M2 over Bluetooth, print reference label 1 on 50×50, and compare with the preview.
- [ ] **Step 5: Commit** `feat: print designed labels to NIIMBOT from Production`.

---

## After the last task

- Run `npm test`, `npx tsc --noEmit`, `npm run build`. Expected: all green.
- Run `graphify update .`.
- Mark "Batch labels" follow-up done in claude-mem `feature-gaps` and note the label designer.
- Deploy only after `scripts/add-label-designer.sql` has run on Neon with the owner's approval.
