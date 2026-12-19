# Batch Labels Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Print a label for a production batch from the Production page: a bench label for tracking or a bottle label for sale, on A4 sticker sheets or a thermal roll, with the copy count asked each time.

**Architecture:** A pure module, `src/lib/labels.ts`, turns a batch into a self-contained HTML page, sized for the label format chosen in Settings. The Production page opens that page in a new window with the browser's own print dialog, the same way the existing PDF export works (`toPrintableHtml` in `src/lib/export.ts`). No PDF library, no new dependency.

**Tech Stack:** Next.js 16 App Router (read `node_modules/next/dist/docs/` before touching route or action files), React, TypeScript, Tailwind CSS v4, Drizzle ORM on Neon Postgres, `node:test` run through `tsx`.

**Spec:** No separate spec. This plan argues from the backlog item "Batch labels" (ProductionClient has no print; the data exists: formula name, batch code, date, ready-on, volumeMl, concentration) and from the owner's answers of 2026-12-19:
- **Format:** chosen in Settings: A4 sticker sheets *or* a thermal roll.
- **Kinds:** both a **bench** label (tracking) and a **bottle** label (for sale).
- **Copies:** asked each time, starting at the batch's unit count.

## Global Constraints

- Private app: the Production page already calls `requireSession()`; the Settings save action already checks the session. Add no unauthenticated path.
- Labels in the app UI are sentence case and never under 11px (`tests/scent-design.test.ts`); app colours come from theme tokens, never raw hex. The **printed label HTML** is a separate document and may use `#000` / `#fff`, like `toPrintableHtml` does.
- No new dependencies.
- Source files use CRLF line endings; keep them. New files: CRLF.
- Tests: `npm test` (`tsx --test tests/*.test.ts`); new tests go in `tests/batch-labels.test.ts` and read source with `\r\n` normalised to `\n`.
- Settings columns are added with an idempotent SQL script in `scripts/` (pattern: `scripts/add-bench-view-settings.sql`), **run against Neon before deploying**. Pause and ask the owner before running it: it changes the live database.
- Dev server: `http://localhost:3001` with `ATELIER_DEV_LOGIN=1`, never 3000.
- After code changes run `graphify update .`.
- Commit steps run only when the owner has approved commits for this run.

### Label content (fixed copy)

| Kind | Lines, top to bottom |
|------|----------------------|
| Bench | `{formula name} v{version}` (bold) · `{batch code}` · `Made {YYYY-MM-DD}` · `Ready {YYYY-MM-DD}` · `{volume} ml · {concentration}%` and, right-aligned on that line, `{i} of {copies}` |
| Bottle | `{house name}` (small caps) · `{formula name}` (large, bold) · `{strength name}` · `{volume} ml` · `Batch {code}` (small) |

Strength name from concentration (percent of compound in the product): `>= 20` → "Extrait de parfum", `>= 15` → "Eau de parfum", `>= 5` → "Eau de toilette", else "Eau de cologne".

### Label formats (fixed geometry)

| Key | Settings label | Page | Grid | Label size | Placement |
|-----|----------------|------|------|-----------|-----------|
| `a4-21` | "A4 sheet, 21 labels (63.5 × 38.1 mm)" | A4, `@page { size: A4; margin: 0 }` | 3 × 7 | 63.5 × 38.1 mm | top 15.15 mm, left 7.25 mm, column gap 2.54 mm, row gap 0 (Avery L7160 layout) |
| `roll-62x29` | "Thermal roll, 62 × 29 mm" | `@page { size: 62mm 29mm; margin: 0 }` | 1 per page | 62 × 29 mm | 2 mm inner padding |

Default: `a4-21`. Any other stored value reads as `a4-21`.

## Review Focus

1. **A formula or house name containing `<`, `&` or quotes** must print literally, never as markup. Test in Task 1.
2. **A long formula name on a 62 × 29 mm label** must stay on one line and be cut with an ellipsis, not push the other lines off the label. Test in Task 1.
3. **A copy count that is blank, 0, negative, fractional or huge** must print between 1 and 500 whole labels; the field must not let Print run with nothing. Test in Task 1 (clamp) and Task 3 (input bounds).
4. **More copies than fit on one A4 sheet** (22 on a 21-up sheet) must start a second sheet at the same grid, not overflow the first. Test in Task 1.
5. **A batch whose formula was deleted** has no name to print: its Label button is disabled with a title saying why. Test in Task 3.

A stored label format that is unknown (an old or mistyped row) falls back to A4; covered by Task 1's `labelFormat` test.

---

### Task 1: Label rendering module

**Files:**
- Create: `src/lib/labels.ts`
- Test: `tests/batch-labels.test.ts` (create)

**Interfaces:**
- Produces, all exported from `src/lib/labels.ts`:
  - `type LabelFormat = "a4-21" | "roll-62x29"`
  - `const LABEL_FORMATS: { key: LabelFormat; label: string }[]` (labels from the formats table, A4 first)
  - `labelFormat(value: unknown): LabelFormat` (unknown → `"a4-21"`)
  - `type LabelKind = "bench" | "bottle"`
  - `type LabelBatch = { code: string; date: string; volumeMl: number; concentration: number; formulaName: string; formulaVersion: number }`
  - `readyOn(date: string, maturationDays: number, macerationDays: number): string` (YYYY-MM-DD; same arithmetic as `ProductionClient.tsx:183-185` today)
  - `strengthName(concentration: number): string`
  - `clampCopies(value: unknown): number` (whole number in 1..500; blank or not a number → 1)
  - `labelSheetHtml(o: { format: LabelFormat; kind: LabelKind; batch: LabelBatch; readyOn: string; houseName: string; copies: number }): string`: a full `<!doctype html>` document; every label is a `<div class="label">`; on A4 each group of up to 21 labels is wrapped in `<section class="sheet">`; ends with the same auto-print `<script>` as `toPrintableHtml`.

- [ ] **Step 1: Write the failing tests**

```ts
import assert from "node:assert/strict";
import test from "node:test";
import { clampCopies, labelFormat, labelSheetHtml, readyOn, strengthName, type LabelBatch } from "../src/lib/labels";

const batch: LabelBatch = { code: "B-2612-014", date: "2026-12-19", volumeMl: 50, concentration: 20, formulaName: "Oud Noir", formulaVersion: 3 };
const html = (o: Partial<Parameters<typeof labelSheetHtml>[0]> = {}) =>
  labelSheetHtml({ format: "a4-21", kind: "bench", batch, readyOn: "2027-01-30", houseName: "Maison Rivera", copies: 1, ...o });
const count = (s: string, needle: string) => s.split(needle).length - 1;

test("ready-on adds maturation and maceration days to the batch date", () => {
  assert.equal(readyOn("2026-12-19", 14, 28), "2027-01-30");
});

test("strength names follow the concentration bands", () => {
  assert.deepEqual([25, 20, 18, 15, 10, 5, 3].map(strengthName), [
    "Extrait de parfum", "Extrait de parfum", "Eau de parfum", "Eau de parfum", "Eau de toilette", "Eau de toilette", "Eau de cologne",
  ]);
});

test("copies are whole numbers from 1 to 500", () => {
  assert.deepEqual(["", 0, -3, 2.6, "7", 9999, "abc"].map(clampCopies), [1, 1, 1, 3, 7, 500, 1]);
});

test("an unknown stored format prints on A4", () => {
  assert.equal(labelFormat("roll-62x29"), "roll-62x29");
  assert.equal(labelFormat("dymo"), "a4-21");
  assert.equal(labelFormat(undefined), "a4-21");
});

test("a bench label carries tracking lines and its number in the run", () => {
  const h = html({ copies: 3 });
  for (const s of ["Oud Noir v3", "B-2612-014", "Made 2026-12-19", "Ready 2027-01-30", "50 ml · 20%", "2 of 3"]) assert.ok(h.includes(s), s);
  assert.equal(count(h, 'class="label"'), 3);
});

test("a bottle label carries the house, the product and its strength", () => {
  const h = html({ kind: "bottle" });
  for (const s of ["Maison Rivera", "Oud Noir", "Extrait de parfum", "50 ml", "Batch B-2612-014"]) assert.ok(h.includes(s), s);
  assert.ok(!h.includes("Ready "), "no bench dates on a bottle");
});

test("names are printed literally, never as markup", () => {
  const h = html({ kind: "bottle", batch: { ...batch, formulaName: `<b>Rose & "Oud"</b>` }, houseName: "A&B" });
  assert.ok(h.includes("&lt;b&gt;Rose &amp; &quot;Oud&quot;&lt;/b&gt;"));
  assert.ok(h.includes("A&amp;B"));
});

test("A4 holds 21 labels a sheet; the 22nd starts a new sheet", () => {
  const h = html({ copies: 22 });
  assert.equal(count(h, 'class="sheet"'), 2);
  assert.ok(h.includes("size: A4") && h.includes("63.5mm") && h.includes("38.1mm"));
});

test("a roll prints one 62 × 29 mm label a page, and long names are cut, not wrapped", () => {
  const h = html({ format: "roll-62x29", copies: 2 });
  assert.ok(h.includes("size: 62mm 29mm"));
  assert.equal(count(h, 'class="sheet"'), 0);
  assert.ok(h.includes("text-overflow: ellipsis") && h.includes("white-space: nowrap"));
});
```

- [ ] **Step 2: Run** `npx tsx --test tests/batch-labels.test.ts`. Expected: FAIL (module not found).
- [ ] **Step 3: Implement `src/lib/labels.ts`.** It must not import from React, Next or the database. Escape `& < > "` in every interpolated value (the four-character escaper in `toPrintableHtml` plus `"` → `&quot;`). Use sizes in `mm` and font sizes in `pt`, black on white, system sans-serif. Each label line is `white-space: nowrap; overflow: hidden; text-overflow: ellipsis`. On the roll, every `.label` after the first gets `break-before: page`. On A4, each `.sheet` is an absolutely placed 3 × 7 grid at the fixed geometry, with `break-after: page`.
- [ ] **Step 4: Run** `npx tsx --test tests/batch-labels.test.ts`. Expected: PASS. Then `npm test`. Expected: all green.
- [ ] **Step 5: Commit** `feat: batch label rendering (bench and bottle, A4 and roll)`.

### Task 2: Label format setting

**Files:**
- Create: `scripts/add-label-format-setting.sql`
- Modify: `src/db/schema.ts` (the `settings` table, beside `lotNextNumber`), `src/db/queries.ts` (the settings defaults object near line 25), `src/app/actions/index.ts` (the settings save, beside `lotNextNumber` near line 1133), `src/components/SettingsClient.tsx` (the "Lot & Batch Identification" panel, line 305)
- Test: `tests/batch-labels.test.ts`

**Interfaces:**
- Consumes: `labelFormat`, `LABEL_FORMATS` from Task 1.
- Produces: `settings.labelFormat: string` (column `label_format`, `text NOT NULL DEFAULT 'a4-21'`), read through `labelFormat()` wherever it is used.

- [ ] **Step 1: Write the failing test**

```ts
import fs from "node:fs";
import path from "node:path";
const src = (...p: string[]) => fs.readFileSync(path.join(__dirname, "..", ...p), "utf8").replace(/\r\n/g, "\n");

test("the label format is a saved setting, validated on save", () => {
  assert.ok(/labelFormat: text\("label_format"\)\.notNull\(\)\.default\("a4-21"\)/.test(src("src", "db", "schema.ts")));
  assert.ok(src("src", "db", "queries.ts").includes('labelFormat: "a4-21"'));
  assert.ok(/labelFormat: formData\.has\("labelFormat"\) \? labelFormat\(/.test(src("src", "app", "actions", "index.ts")));
  assert.ok(src("src", "components", "SettingsClient.tsx").includes('name="labelFormat"'));
  assert.ok(/ADD COLUMN IF NOT EXISTS "label_format" text DEFAULT 'a4-21' NOT NULL/.test(src("scripts", "add-label-format-setting.sql")));
});
```

- [ ] **Step 2: Run** `npx tsx --test tests/batch-labels.test.ts`. Expected: this test FAILS.
- [ ] **Step 3: Implement.** Write the SQL script with a header comment in the style of `add-bench-view-settings.sql` ("Run once against the Neon database BEFORE deploying…; additive; running it twice is harmless"). Add the schema column, the default, and the save line (`labelFormat(formData.get("labelFormat"))`, else `current.labelFormat`). In Settings, add a `Field` labelled "Label format" with help text "What batch labels are printed on. A4 sheets suit an office printer; a roll suits a thermal label printer." Its `<select name="labelFormat">` lists `LABEL_FORMATS`, styled like the `materialsDefaultView` select (`SettingsClient.tsx:531`).
- [ ] **Step 4: Run** `npm test` and `npx tsc --noEmit`. Expected: PASS, clean.
- [ ] **Step 5: Pause and ask the owner** before running `scripts/add-label-format-setting.sql` against Neon. Once approved, run it with the project's database URL from `.env.local`.
- [ ] **Step 6: Check.** Signed in at `http://localhost:3001/settings`, choose "Thermal roll, 62 × 29 mm", save, then reload. Expected: the roll is still selected.
- [ ] **Step 7: Commit** `feat: label format setting`.

### Task 3: Print labels from Production

**Files:**
- Modify: `src/lib/export.ts` (extract the window-opening from `exportRows`)
- Modify: `src/components/ProductionClient.tsx` (row action, label dialog, use `readyOn`)
- Test: `tests/batch-labels.test.ts`

**Interfaces:**
- Consumes: `labelSheetHtml`, `clampCopies`, `readyOn`, `labelFormat`, `LabelKind` from Task 1, and `settings.labelFormat` and `settings.houseName` (already passed to `ProductionClient` as `settings`).
- Produces: `openPrintWindow(html: string): { ok: boolean; message?: string }` exported from `src/lib/export.ts`. `exportRows`'s `"pdf"` branch calls it, with no change in behaviour (same blocked-pop-up message).

- [ ] **Step 1: Write the failing test**

```ts
test("each batch prints labels, asking kind and copies; a deleted formula cannot be labelled", () => {
  const pc = src("src", "components", "ProductionClient.tsx");
  assert.ok(pc.includes("labelSheetHtml(") && pc.includes("openPrintWindow("));
  assert.ok(pc.includes("readyOn("), "the table and the label share one ready-on rule");
  assert.ok(/name="labelKind"/.test(pc) && /value="bench"/.test(pc) && /value="bottle"/.test(pc));
  assert.ok(/type="number"[^>]*min=\{1\}[^>]*max=\{500\}|min=\{1\}[^>]*max=\{500\}[^>]*type="number"/s.test(pc), "copies field is bounded");
  assert.ok(pc.includes("The formula for this batch was deleted"), "disabled Label button says why");
  assert.ok(src("src", "lib", "export.ts").includes("export function openPrintWindow("));
});
```

- [ ] **Step 2: Run** `npx tsx --test tests/batch-labels.test.ts`. Expected: this test FAILS.
- [ ] **Step 3: Extract `openPrintWindow`** in `src/lib/export.ts` and have `exportRows` use it.
- [ ] **Step 4: Implement the Production UI.**
  - **Ready-on:** replace the inline ready-date arithmetic in the batch row with `readyOn(b.date, settings.maturationDays, settings.macerationDays)`.
  - **Row button:** in the last cell, before the delete "×", add `Button` "Label" (`aria-label={`Print labels for batch ${b.code}`}`). When `f` is missing it is `disabled` with `title="The formula for this batch was deleted"`.
  - **Dialog:** clicking the button opens a `Modal` (`./Modal`, `width="sm"`) titled `Labels for ${b.code}`. It contains:
    - a radio pair named `labelKind`: "Bench label" (`bench`, default) and "Bottle label" (`bottle`);
    - a `type="number"` "Copies" field with `min={1}` and `max={500}`, starting at `b.units`;
    - the line `Printing on {LABEL_FORMATS label for the saved format}.` with a link "Change in Settings" to `/settings`;
    - a primary "Print" button.
  - **Print:** builds `labelSheetHtml` with `clampCopies(copies)` and `labelFormat(settings.labelFormat)`, then calls `openPrintWindow`. If it returns `ok: false`, show `message` in the dialog in `text-danger` and keep the dialog open; on success, close it.
- [ ] **Step 5: Run** `npm test` and `npx tsc --noEmit`. Expected: PASS, clean.
- [ ] **Step 6: Check in the browser,** signed in at `http://localhost:3001/production`:
  - "Label" on a batch with 6 units: the dialog opens with Copies at 6.
  - Print a bench label on A4: the print preview shows 6 labels in the top two rows of the 3 × 7 grid, each numbered "n of 6".
  - Switch Settings to the roll, then print a bottle label: the preview shows one 62 × 29 mm page per copy, with the house name, product, strength, volume and batch code.
  - Screenshot both previews for the owner.
- [ ] **Step 7: Commit** `feat: print batch labels from Production`.

---

## After the plan

Run `npm test` (all green), `npx tsc --noEmit` (clean) and `graphify update .`. Report the changed files, and say whether the SQL script has been run on Neon. Deploying before it has run would break Settings saves, because they write `label_format`.

**Left out on purpose:**
- **A start position on a part-used A4 sheet.** Add it when half-used sheets get wasted.
- **Allergens on the bottle label.** These come with the "Allergen declaration per formula" backlog item, which should add them to `labelSheetHtml`'s bottle kind.
- **Barcodes.** Add them when a scanner is in use.
