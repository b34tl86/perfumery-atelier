# Compare Side by Side Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the compare table with two recipe lists whose weights meet in the middle, with movable unmatched materials and editable comments.

**Architecture:** Pure row-building and ordering functions live in one lib file. One server action writes a single line's comment in place. `CompareClient` keeps the pickers and lower sections, and renders a new `CompareSheet` component in place of the "Material share delta" section.

**Tech Stack:** Next.js (read `node_modules/next/dist/docs/` first), React, Drizzle on Neon Postgres, `tsx --test`.

**Spec:** docs/superpowers/specs/2026-12-25-compare-side-by-side-design.md

## Global Constraints

- Works for both formulas and accords. No new dependency, no database migration.
- 1 part = 1 g. Weights are read-only on this page.
- Differences are said in words or numbers, never by colour alone.
- No text under 11px. Headings are not typed in capitals. Buttons have accessible names.
- Cost, IFRA, rating, structure and family sections stay below, unchanged.
- Try it at localhost:3001 with `ATELIER_DEV_LOGIN=1`, never 3000.
- Commit by path; `graphify-out` already has unrelated changes.

## Review Focus

- The recipe changed in another tab, so line 3 is now a different material: refuse the comment and say so, never write it to the wrong material (Task 2).
- A remembered order names a material since removed, or misses one since added: drop the first, append the second (Task 1).
- The same formula is picked on both sides: everything is shared and "same", with no crash (Task 1).
- A material is dosed twice, or directly and through an accord: one row with the total weight (Task 1).
- Browser storage is blocked or holds rubbish: fall back to the default order (Task 1 for rubbish, Task 3 for blocked).

### Task 1: Rows and ordering

**Files:**
- Create: `src/lib/compareRows.ts`
- Test: `tests/compare-rows.test.ts`

**Interfaces:**
- Consumes: `analyseFormula` and `FormulaAnalysis` from `src/lib/calc.ts`; `Component`, `Accord`, `Ingredient` from `src/db/schema.ts`.
- Produces:

```ts
export type SideEntry = {
  ingredient: Ingredient; parts: number; pct: number;
  strength: number;       // neatParts / parts * 100
  comment: string;
  line: number | null;    // first direct line in the item's components; null = only through an accord
};
export type SharedRow = { a: SideEntry; b: SideEntry; weightChanged: boolean; strengthChanged: boolean };
export type Order = { a: (string | null)[]; b: (string | null)[]; moved: string[] }; // ingredient ids; null = gap
export function sideEntries(components: Component[], analysis: FormulaAnalysis, accords: Accord[]): SideEntry[];
export function compareSides(a: SideEntry[], b: SideEntry[]): { shared: SharedRow[]; onlyA: SideEntry[]; onlyB: SideEntry[] };
export function reconcileOrder(saved: unknown, onlyA: string[], onlyB: string[]): Order;
export function moveMaterial(order: Order, side: "a" | "b", id: string, step: -1 | 1): Order;
export function isManualMatch(order: Order, index: number): boolean;
```

- [ ] **Step 1: Write failing tests** named and asserting:
  - "shared materials keep one order, by A's weight then name": weights A 5, 20, 5 give the 20 first, then the two 5s by name.
  - "materials with no match are listed under their own side", largest first.
  - "a strength-only change counts": 1 part at 10% against 1 part at 20% gives `weightChanged` false, `strengthChanged` true.
  - "an untouched dose is not a change": same parts, different `pct` gives both false. Weight tolerance 0.001, strength tolerance 0.01.
  - "the same formula on both sides has no differences".
  - "a material dosed twice, or directly and through an accord, is one row": parts are summed; `line` is the first direct line.
  - "a material only inside an accord is read-only": `line` is null and `comment` is the accord line's own comment.
  - "moving swaps with the neighbour": `["x","y"]`, move x by 1, gives `["y","x"]` and `moved` contains only `"x"`.
  - "moving past the end leaves a gap": `["x"]`, move x by 1, gives `[null,"x"]`; moving it back gives `["x"]` (trailing gaps trimmed). Moving the first one up changes nothing.
  - "facing by hand is a match, landing there is not": `isManualMatch` is true only if both sides hold a material at that index and at least one is in `moved`.
  - "a remembered order survives edits": removed ids become gaps, new ids are appended, trailing gaps trimmed, `moved` keeps only present ids. `null`, `"junk"` and `{a: 5}` all give the default order.
- [ ] **Step 2:** Run `npx tsx --test tests/compare-rows.test.ts`. Expected: FAIL, module not found.
- [ ] **Step 3:** Implement the five functions.
- [ ] **Step 4:** Run it again. Expected: PASS.
- [ ] **Step 5:** Commit both files: `feat: work out two recipes line by line for comparing`.

### Task 2: Save one comment

**Files:**
- Modify: `src/app/actions/index.ts`
- Test: `tests/compare-comment.test.ts`

**Interfaces:**
- Produces: `saveLineComment(input: unknown): Promise<{ ok: boolean }>`, taking `{ kind: "formula" | "accord"; id: string; line: number; refId: string; comment: string }`.

- [ ] **Step 1: Write failing tests**, following how `tests/formula-meta-save.test.ts` tests an action:
  - "only the signed-in owner can save a comment": calls `requireSession()`.
  - "it writes only that line's comment": uses `jsonb_set`, never sets the whole components list.
  - "a recipe that changed elsewhere is refused": the `where` matches `id`, the line's `refId` and kind `ingredient`; no updated row returns `{ ok: false }`.
- [ ] **Step 2:** Run `npx tsx --test tests/compare-comment.test.ts`. Expected: FAIL.
- [ ] **Step 3:** Implement. Validate with zod: `line` a non-negative integer, `comment` trimmed, at most 500 characters. Use a single `UPDATE` with `jsonb_set(components, ARRAY[line, 'comment'], to_jsonb(comment))`, all values as bound parameters, and `returning` the id. Set `updatedAt`, call `revalidateAll()`, and revalidate the item's own page.
- [ ] **Step 4:** Run it again. Expected: PASS.
- [ ] **Step 5:** Commit both files: `feat: save one material's comment without touching the recipe`.

### Task 3: The page

**Files:**
- Create: `src/components/CompareSheet.tsx`
- Modify: `src/components/CompareClient.tsx`, `src/app/globals.css`, `src/lib/calc.ts`
- Test: `tests/compare-sheet.test.ts`

**Interfaces:**
- Consumes: everything Tasks 1 and 2 produce.
- Produces: `CompareSheet({ kind, a, b, entriesA, entriesB })`, where `a` and `b` are `CompareItem`. Mount it with `key={`${a.id}:${b.id}`}` so state resets per pair.

- [ ] **Step 1: Write failing tests** that render `CompareSheet` to static markup and check:
  - "the two weights sit next to each other": cells run name A, weight A, weight B, name B, difference, comment.
  - "a difference is said, not only tinted": `+5.00 g`, `10% → 20%` and `same` appear in the right rows.
  - "only unmatched materials can be moved": buttons `Move Iso E Super up` and `Move Iso E Super down` exist; none exist for a shared material.
  - "a comment from an accord cannot be edited": text, no input.
  - "each side ends with its total and count".
- [ ] **Step 2:** Run `npx tsx --test tests/compare-sheet.test.ts`. Expected: FAIL.
- [ ] **Step 3: Build `CompareSheet`** with the shared `ui.tsx` pieces and one table.
  - Sections: "In both", then "Only in {name} v{version}" per side, reading "None" if empty.
  - Percent and strength (when under 100%) show as small text.
  - Unmatched rows follow the order; a manual match shows the weight difference and the word "manual".
  - Comment boxes: a shared row edits B's, with A's beneath as "A: …". An unmatched row has one box per material. Inputs are uncontrolled, save on blur only if changed, and show "Not saved. Reload and try again." on `ok: false` or a thrown error, keeping the typed text.
  - Search filters shared rows by name and unmatched rows by either name, and hides the move buttons.
  - Order is stored under `compare-order:{kind}:{aId}:{bId}`, read after mount, with reads and writes in try/catch. "Reset order" removes the key and shows only when `moved` is not empty.
  - Under 640px each row becomes a grid: name on top, the two weights and difference below, then the comment.
- [ ] **Step 4: Wire it into `CompareClient`** in place of the "Material share delta" section, and remove its search, sort and status code. Base the "changes" counts on the new rows (changed shared rows plus unmatched ones), so they agree with the sheet. Delete `rows`, `changed`, `DiffRow` and `DiffStatus` from `calc.ts`; nothing else uses them.
- [ ] **Step 5:** Run `npm test`, `npm run typecheck` and `npm run lint`. Expected: all pass, or only failures that also occur without these changes.
- [ ] **Step 6: Try it** at localhost:3001 on both compare pages, at 1440px and 390px. Check that weights are adjacent, a move and reset work and survive a reload, and no page scrolls sideways. The database may be the live one: type a comment only on a throwaway copy, or restore the original text afterwards.
- [ ] **Step 7:** Run `graphify update .`, then commit the task's files: `feat: compare two recipes side by side, with comments and movable materials`.
