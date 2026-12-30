# Edit a Recorded Batch Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A recorded batch can be corrected in place, and stock moves only by what the correction really changes.

**Architecture:** A new action, `updateBatch`, replaces the edit half of `saveBatch`, which becomes create-only. The new draw is the batch's own stored draw made larger or smaller, never the formula worked out again. That maths is pure and lives in `src/lib/batchEdit.ts`, so the window's preview and the server use the same code.

**Tech Stack:** Next.js 16.5 server actions, React 19, Drizzle over Neon HTTP (`db.batch` is the only transaction), `node:test` through `tsx`.

**Spec:** GitHub issue #10, `gh issue view 10`, and the decisions below, which the owner reviews with this plan.

## Decisions

| # | Decision | Why |
|---|---|---|
| D1 | Code, date, notes and packaging cost write no stock movement at all. | "Correcting a typo in a batch doesn't change stock." |
| D2 | A new size resizes the grams the batch stored. Today `saveBatch` recalculates from the formula as it is now, so an edited formula would change an old batch. | A batch keeps its formula as it was on the day (#3). |
| D3 | A changed size gives back what was taken, then takes the new amount, in one transaction. The net is the difference; the history shows both lines, as now. | Reuses `returnBatch` and `batchDraw`, which are tested against half-done writes. |
| D4 | A **weighed** batch keeps its total grams. Units can change; ml per unit follows (total ÷ units). Volume, strength and density are read-only. Its stock never moves. | The scale's grams must not be replaced. Setting 10 units would otherwise draw ten times the materials. |
| D5 | The formula cannot be changed. A batch recorded on the wrong formula is deleted and recorded again. | Another recipe is another batch. |
| D6 | A batch recorded without touching stock stays that way, at any size. | There is nothing to adjust. |
| D7 | IFRA is asked again only when the strength changed. | A weighed batch is stored at 100%, so every typo fix would be refused. |
| D8 | A batch with no saved recipe and prices (`made` is null) stays an estimate. | Today an edit would stamp today's prices on it as if they were the day's. |
| D9 | The internal name is not in this form. The Label window already edits it. | One place to change it. |

## Global Constraints

- Work on branch `feat/edit-batch`, from `main`. Commit there; push, merge and deploy only with the owner's yes.
- No database change and no new dependency.
- `localhost:3001` uses the **live** database: only look there. Save real edits only in the local sandbox on port 3002 (branch `local-test-db`, `npm run localdb:dev`). Never use port 3000.
- Every action checks access on its first line. `updateBatch` needs `production edit`.
- Refusals are returned as words for the form, never thrown.
- Screen text: sentence case, plain words, nothing under 11px, theme tokens only. Money goes through `src/lib/currency.ts`.
- Leave `AGENTS.md`, `graphify-out/` and `.claude/skills/impeccable/` out of commits. Run `graphify update .` after code changes.
- Each task ends with `npx tsc --noEmit`, `npm test` and `npx eslint src tests` run in parallel: no type error, no failing test, no lint problem that `main` does not have.

## Review Focus

1. **Save pressed twice, or the batch open in two tabs:** the second save is refused and stock moves once (Task 2).
2. **A number box left blank** arrives as 0: refused in words, nothing written (Task 2).
3. **The batch had run a material out** (needed 5 g, stock gave 3 g): a smaller size gives back only what was really taken (Task 1).
4. **A weighed batch's oil already has bottling runs:** editing keeps its amount, its strength and `concentrateOnly`, so bottling still works (Task 2).
5. **The alcohol in Materials was replaced since:** the preview and the save still agree, and no other material is taken for alcohol (Task 1).

---

### Task 1: The new draw

**Files:**
- Create: `src/lib/batchEdit.ts`, `tests/batch-edit.test.ts`
- Modify: `src/lib/dilutionBottles.ts`, `src/lib/stock.ts` (`drawFor` uses the extracted helper)

**Interfaces:**
- Consumes: `splitDraw`, `bottleId`, `Bottle` from `dilutionBottles.ts`; type `Movement` from `stock.ts` (type-only import, so the browser bundle gets no database code)
- Produces, in `dilutionBottles.ts`: `bottlesAfterReturn<T extends Bottle>(bottles: readonly T[], returned: readonly Movement[]): T[]`, the mapping now inside `drawFor`
- Produces, in `batchEdit.ts`:
  - `type BatchSize = { volumeMl: number; concentration: number; density: number; units: number }`
  - `sizeChanged(a: BatchSize, b: BatchSize): boolean`
  - `splitWeighed(prior: BatchSize, units: number): BatchSize` — same strength and density, `volumeMl = prior.volumeMl * prior.units / units`, not rounded
  - `resizeDraw(prior: BatchSize & { deductions: Movement[] }, next: BatchSize, alcoholId: string | undefined, bottles: readonly Bottle[]): Movement[]` — `bottles` as they are now, before anything is given back
  - `type StockChange = { ingredientId: string; dilution?: number; change: number; have: number; after: number; short: boolean }`
  - `stockChanges(prior: Movement[], next: Movement[], materials: readonly { id: string; stockG: number }[], bottles: readonly Bottle[]): StockChange[]` — short ones first, then the largest change. Rows with a `dilution` are in grams of solution. `change` is negative when stock goes down.

**How `resizeDraw` works:**
- compound = `volumeMl × density × units × concentration / 100`; alcohol = `volumeMl × density × units − compound`; `r` = new compound ÷ old compound.
- Alcohol line: only the undiluted line of `alcoholId`, and only if it holds at least the old alcohol (allow 1e-6 g). It becomes `(grams − old alcohol) × r + new alcohol`. If it holds less, the batch never drew bottling alcohol, so it is multiplied by `r` like the rest.
- Every other line becomes a dose of `grams × r`: at its own `dilution` (converted to grams of solution), or at 100 when it has none. Doses go through `splitDraw` with `bottlesAfterReturn(bottles, prior.deductions)`, so a bottle is used first and what it lacks comes from the neat material.
- `cost` = new grams × that material's old cost per gram (sum of `cost` ÷ sum of `grams` over its lines). No old cost, no new cost.
- No `takenG` in the result: `batchDraw` writes it.

- [ ] **Step 1: Write the failing tests** in `tests/batch-edit.test.ts`. The batch: 50 ml, 20%, density 1, 1 unit; deductions `s` 5 g (takenG 3, cost 10), `eth` 40 g, `m` 0.5 g at dilution 10 (takenG 0.5, cost 1). Bottles now: `m` 10% with 3 g. Round to 9 decimals.
  - `"twice the volume takes twice as much, the bottle first"`: 100 ml gives `m` 0.2 neat, `s` 10, `eth` 80, `m` at 10% 0.8; costs `m` neat 0.4, `s` 20, `eth` undefined, `m` 10% 1.6
  - `"a new strength moves the alcohol the other way"`: 50 ml at 10% gives `s` 2.5, `eth` 45, `m` at 10% 0.25
  - `"a formula's own ethanol is resized, the bottling alcohol is worked out"`: with `eth` 42 g, 50 ml at 10% gives `eth` 46
  - `"alcohol that was never drawn is not drawn now"`: without the `eth` line, 100 ml has no `eth`
  - `"an alcohol that was replaced is still resized with the batch"`: `alcoholId` `"other"`, 100 ml gives `eth` 80 and no `other`
  - `"a batch that took nothing takes nothing"`: `deductions: []` gives `[]`
  - `"stock goes back by what was taken, not by what was needed"`: `stockChanges` at 25 ml, with `s` stock 0, gives `s` `{ change: 0.5, have: 0, after: 0.5, short: false }`; at 100 ml gives `s` `{ after: 0, short: true }`
  - `"a weighed batch is shared over more units"`: `splitWeighed({ volumeMl: 115, concentration: 100, density: 0.87, units: 1 }, 10).volumeMl` is 11.5; for 3 units, `volumeMl * 3` is 115 to 9 decimals
- [ ] **Step 2: Run** `npx tsx --test tests/batch-edit.test.ts`. Expected: FAIL, cannot find `../src/lib/batchEdit`.
- [ ] **Step 3: Implement** the functions above, and make `drawFor` call `bottlesAfterReturn`.
- [ ] **Step 4: Run** the same command, then the three checks. Expected: PASS.
- [ ] **Step 5: Commit** `feat: work out what a corrected batch takes from stock (#10)`.

### Task 2: The save

**Files:**
- Modify: `src/app/actions/index.ts` (`saveBatch`, new `updateBatch`), `src/lib/recordVersion.ts`, `src/db/queries.ts` (`listBatches`), `src/db/schema.ts` (`Batch` gets `Versioned`)
- Test: `tests/batch-stock-atomic.test.ts`, `tests/other-module-writes.test.ts`, `tests/action-access.test.ts`

**Interfaces:**
- Consumes: everything Task 1 produces
- Produces: `updateBatch(formData: FormData): Promise<{ ok: true } | { ok: false; error: string; overLimit?: boolean }>`. Fields: `id`, `rev`, `code`, `date`, `notes`, `packagingCost`, `volumeMl`, `concentration`, `density`, `units`, `overLimitOk`.
- Produces: `batchVersion` in `recordVersion.ts`, `md5((to_jsonb(batches) - '{done_on,created_at}'::text[])::text)`, sent as `rev` on every row of `listBatches`
- Produces: `isWeighed(batch: { concentration: number; notes: string | null }, oil?: { concentrateOnly: boolean | null } | null): boolean` in `src/lib/batchEdit.ts`: `oil.concentrateOnly`, or, for one weighed before that mark existed, concentration 100 with notes starting `Weighed on bench scale`

**What `updateBatch` does:**
1. Reads the batch, its oil `batch-<id>` (deleted or not) and its formula. No batch: `This batch no longer exists.`
2. Refuses a blank code: `Enter a batch code.` Refuses unless volume, concentration and density are above 0 and units is a whole number of 1 or more: `Volume, concentration and density must be above 0, and units a whole number of 1 or more.`
3. For a weighed batch the size is `splitWeighed(prior, units)`, whatever was sent.
4. Asks `overLimit` only when the concentration changed and `overLimitOk` is not `1`.
5. Size unchanged, or weighed: `deductions` stay exactly as stored and no stock statement is sent. Otherwise `resizeDraw`; if the old compound was 0 g, `computeBatchDraw` as for a new batch.
6. One `db.batch`: lock the row; the version guard; the stock given back (when resized); the row (never `made`, `doneOn` or `formulaId`); the oil; the new draw (when resized).
7. Version guard: `SELECT 1 / count(*)::int FROM batches WHERE id = … AND <batchVersion> = <rev>`. A stale copy divides by zero and undoes the whole request; catch that error and return `changedMeanwhile("batch")`. Rethrow any other.
8. Oil, on conflict: always `name`, `description`, `date`. Also `quantity`, `price`, `targetVolume` and `concentratePercent` when resized. For a weighed batch also `concentrateOnly: true`. In the description, ml is rounded to 1 decimal. A missing oil is inserted, for a weighed one with `concentrateOnly` and the formula's strength.

`saveBatch` loses its `id` and `prior` handling and only creates.

- [ ] **Step 1: Write the failing tests.** In `batch-stock-atomic.test.ts`, teach the stand-in the guard (error `division by zero` when `rev` is not the row's) and point the existing edit tests at `updateBatch`. The 100 ml case must keep its numbers: stock `{ m: 99.8, s: 0, eth: 420, "m:10": 0 }`. Replace its `skipStock` step with a batch recorded with `skipStock` that is resized and still takes nothing. Add:
  - `"correcting the code, date, notes or packaging sends no stock movement"`: history length, stock and `deductions` unchanged; `made` unchanged, also when it is null; the oil's `quantity` and `price` not written
  - `"a formula changed since does not change the batch"`: change the stand-in's formula lines, resize to 100 ml, same draw as before
  - `"a weighed batch split into 10 units keeps its grams and its oil's strength"`: no stock movement, `volumeMl * units` unchanged, `concentratePercent` and `quantity` not written, `concentrateOnly` still true, also when `volumeMl: "500"` is sent
  - `"the same save sent twice moves stock once"`: the second returns `Somebody changed this batch while you had it open. Copy what you need, then reload to see their version.` and the database is unchanged
  - `"a blank or zero size is refused in words"`: `""` and `"0"` for each size field, and units `1.5`; nothing written
  - `"the limit is asked only when the strength changes"` (in `other-module-writes.test.ts`): limit 10, a notes edit is saved, 20% to 30% returns `overLimit: true`, and with `overLimitOk` it saves
  - in `action-access.test.ts`: `updateBatch: "production edit"`
- [ ] **Step 2: Run** `npx tsx --test tests/batch-stock-atomic.test.ts tests/other-module-writes.test.ts tests/action-access.test.ts`. Expected: FAIL, `actions.updateBatch is not a function`.
- [ ] **Step 3: Implement** as above.
- [ ] **Step 4: Run** the three checks. Expected: PASS.
- [ ] **Step 5: Commit** `feat: correct a recorded batch without drawing its stock again (#10)`.

### Task 3: The Edit window

**Files:**
- Create: `src/components/EditBatchForm.tsx`
- Modify: `src/components/ProductionClient.tsx`, `src/app/production/page.tsx` (send `concentrateOnly` with each oil), `src/lib/labelFields.ts` (`TitleOil` gets optional `concentrateOnly`)
- Test: `tests/batch-edit.test.ts`

**Interfaces:**
- Consumes: `updateBatch`, `isWeighed`, `resizeDraw`, `stockChanges`, `sizeChanged`, `splitWeighed`
- Produces: `EditBatchForm({ batch, formula, weighed, ingredients, accords, settings, bottles, onDone }: { batch: Batch; formula: FormulaSummary | undefined; weighed: boolean; ingredients: Ingredient[]; accords: Accord[]; settings: PageSettings; bottles: Bottle[]; onDone: () => void })`

**On screen:**
- An **Edit** button on every batch row, beside Label, for people with `production edit`, `aria-label` `Edit batch <code>`. It opens a `Modal` titled `Edit batch <code>`, subtitle the formula and version.
- The fields of the new-batch form, in the same order, filled in; formula shown as text; no internal name and no "Record without touching stock". All number boxes are `required`. Hidden `id` and `rev`.
- Weighed: volume, strength and density read-only, volume following the units, with the line `Weighed on the scale, so its <grams> of compound stay as they are.`
- Below the fields, **Stock changes**:
  - size as it was, or weighed: `Stock stays as it is.`
  - nothing was ever drawn: `This batch was recorded without touching stock, so nothing changes.`
  - otherwise a table of `stockChanges`: Material (with `<n>% bottle` for a diluted one), Change (signed grams), Have, After
- A short material asks for the same required tick as a new batch. `IfraCheck` shows only when the strength differs from the saved one.
- Buttons: **Save changes** (`Saving…` while it runs) and **Cancel**. A refusal shows in the form and keeps what was typed. No answer: `No answer from the app. Reload and check the batch before you save again.`

- [ ] **Step 1: Write the failing tests** in `tests/batch-edit.test.ts`, reading the source as the neighbouring screen tests do: the Edit button is behind `can("production", "edit")`; `EditBatchForm` calls `updateBatch` and not `saveBatch`; it has `name="rev"`; it imports the preview maths from `@/lib/batchEdit`.
- [ ] **Step 2: Run** `npx tsx --test tests/batch-edit.test.ts`. Expected: FAIL, no `EditBatchForm.tsx`.
- [ ] **Step 3: Read** `.claude/skills/impeccable/reference/craft-floor.md`, then implement.
- [ ] **Step 4: Run** the three checks. Expected: PASS.
- [ ] **Step 5: Try it in the sandbox on 3002**, at 1280 px and 390 px: fix a typo (stock history gains no line); 1 unit to 2 (stock falls by exactly the preview); back to 1 (stock is as at the start); a weighed batch to 10 units with packaging (no stock change, unit cost a tenth plus packaging). Save on two open tabs: the second is refused.
- [ ] **Step 6: Commit** `feat: Edit button on every batch (#10)`.
