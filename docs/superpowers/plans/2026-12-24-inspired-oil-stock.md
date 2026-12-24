# Inspired Oil Stock Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Recording a bottling run of an inspired oil takes the oil, its additives and the alcohol out of stock, shows what is left, and can be undone exactly; Production batches take their alcohol too.

**Architecture:** Most of the code already exists, uncommitted, in the working tree. This plan corrects and finishes it. Pure stock math stays in `src/lib/inspiredOilStock.ts`, database work moves to a new `src/lib/oilRuns.ts` that can be tested without a session, and `src/app/actions/index.ts` keeps thin wrappers that check the session.

**Tech Stack:** Next.js 16 App Router (read `node_modules/next/dist/docs/` before touching route or action files), React, TypeScript, Drizzle ORM on Neon Postgres over HTTP (no interactive transactions), `node:test` through `tsx`.

**Spec:** None was written. This plan argues from the uncommitted code of 2026-12-24 and from the Decisions below, which the owner reviews with this plan.

## Decisions

| # | Decision | Why |
|---|----------|-----|
| D1 | `quantity` stays the amount bought. `usedQuantity` counts what bottling took. Left = quantity − used, never below 0. | Price per ml is price ÷ quantity, so it must not move when oil is used. |
| D2 | The alcohol is the owned, undeleted material of type `solvent` whose name says ethanol, ethyl alcohol or perfumer's alcohol. Several matches: the one with most stock. The Settings "Primary Carrier Solvent" is not used. | That setting names a dilution solvent and may be DPG or TEC. The current code would then take those, or any material whose name contains a word from it. |
| D3 | Alcohol in an oil run is ml × **0.81 g/ml**. Additives stay 1 ml = 1 g, as the costing table counts them. | Stock is in grams. The current code takes 100 g for 100 ml of alcohol, about 23% too much. |
| D4 | No matching alcohol: record the run, take no alcohol, and say so on screen. | On 2026-12-24 the live library has **no** such material, so the current code would silently never take any. |
| D5 | An oil a Production batch made (`id` starts with `batch-`) cannot have bottling runs, unless weigh mode made it (`concentrateOnly`). | A Production batch already took the materials and alcohol for its bottles; a run would take them twice. Weigh mode makes only the concentrate, so its bottling still has to be recorded. |
| D6 | Alcohol on a Production batch carries no `cost`. | The summed costs become the price of the oil the batch made, and its costing window adds alcohol again. |
| D8 | The owner can set how many ml are left now, from 0 to the quantity bought. It changes `usedQuantity` only. | Oils in use before this feature would otherwise all start as full. The cost per ml must not move. |
| D7 | A run that is short needs a ticked acceptance before it records, as in Production. | The owner asked for this for batches. |

## Global Constraints

- The working tree holds unfinished work from another tool. Before starting, confirm with the owner that it has stopped. Never discard or reset these files.
- Work on a new branch, `inspired-oil-stock`, created from `redesign-local` with the uncommitted work carried over.
- `.env.local` points at the **live** database. Ask the owner before running SQL or saving anything through the app. Tests must use a fake connection.
- Try the feature on `localhost:3001` against a local copy of the data, never the live database. The copy leaves out accounts and API keys and lives outside the repo.
- Never run `npm run db:push`: columns are added with an idempotent script in `scripts/`.
- The script runs on the live database **before** any deploy, or every read of Inspired Oils fails.
- Every action calls `requireSession()` first.
- No new dependencies. UI labels are sentence case, never under 11px, and use theme tokens.
- Dev server: `http://localhost:3001`, never 3000. After code changes run `graphify update .`.
- `npx eslint src tests` stays at 47 problems (14 errors, 33 warnings).
- Leave `AGENTS.md`, `graphify-out/` and `public/mullion-preview/` out of commits. Commit, push and deploy only with the owner's approval.

## Review Focus

1. **Undo pressed twice, or in two tabs:** stock comes back once. Test in Task 3.
2. **The bought quantity edited below what was already used:** recording takes 0 ml and `usedQuantity` does not drop. Test in Task 3.
3. **Oil plus additives above 100%:** refused with a message, nothing taken. Tests in Tasks 2 and 3.
4. **An additive whose material was deleted:** the run says it was not taken instead of skipping it silently. Test in Task 2, shown in Task 5.
5. **Two runs in a row in the same open window:** the second starts from the new amount left, not the old one. Test in Task 5.

---

### Task 1: Database shape and backup

**Files:**
- Create: `scripts/add-inspired-oil-stock.sql`
- Modify: `src/lib/backup.ts` (`BACKUP_TABLES`)
- Modify: `src/db/schema.ts` (stock type comment only; table and `usedQuantity` are already there; add `concentrateOnly: boolean("concentrate_only").notNull().default(false)` to `inspiredOils`)
- Test: `tests/backup.test.ts`, `tests/inspired-oil-stock.test.ts`

**Interfaces:**
- Produces: columns `inspired_oils.used_quantity` and `inspired_oils.concentrate_only`; table `inspired_oil_runs` as `inspiredOilRuns` in the schema; backup entry `inspiredOilRuns`.

- [ ] **Step 1: See the existing failure.** Run `npx tsx --test tests/backup.test.ts`. Expected: FAIL in "every table of bench data is in a backup", because `inspiredOilRuns` is missing.
- [ ] **Step 2: Add the ordering assertion** to that test:

```ts
assert.ok(before("inspiredOils", "inspiredOilRuns"), "a run points at its oil");
```

- [ ] **Step 3: Add the script test** to `tests/inspired-oil-stock.test.ts`:

```ts
test("the database script is additive and safe to run twice", () => {
  const sql = fs.readFileSync(path.join(__dirname, "..", "scripts", "add-inspired-oil-stock.sql"), "utf8");
  assert.match(sql, /ALTER TABLE "inspired_oils" ADD COLUMN IF NOT EXISTS "used_quantity" double precision DEFAULT 0 NOT NULL;/);
  assert.match(sql, /ADD COLUMN IF NOT EXISTS "concentrate_only" boolean DEFAULT false NOT NULL;/);
  assert.match(sql, /CREATE TABLE IF NOT EXISTS "inspired_oil_runs"/);
  assert.match(sql, /REFERENCES "inspired_oils"\s*\("id"\) ON DELETE CASCADE/i);
  assert.match(sql, /CREATE INDEX IF NOT EXISTS "inspired_oil_runs_oil_idx"/);
  assert.ok(!/\b(DROP|DELETE FROM|UPDATE|TRUNCATE)\b/i.test(sql));
});
```

- [ ] **Step 4: Write the script.** Same header style as `scripts/add-label-designer.sql`. Every column, type and default of `inspiredOilRuns` in `src/db/schema.ts`, unchanged.
- [ ] **Step 5: Add the backup entry** straight after `inspiredOils`: `{ name: "inspiredOilRuns", label: "Bottling runs", table: schema.inspiredOilRuns, key: "id" }`. Add `bottling_draw` to the type comment on `stockTransactions.type`.
- [ ] **Step 6: Run** `npx tsx --test tests/backup.test.ts tests/inspired-oil-stock.test.ts`. Expected: PASS.
- [ ] **Step 7: STOP and ask the owner** to approve running the script on the live database. It adds two columns and one empty table; the live site keeps working because it does not read them. After approval, run it, then confirm with a read-only query on `information_schema` that both exist.
- [ ] **Step 8: Commit** the script, `backup.ts`, `schema.ts` and `tests/backup.test.ts`: `feat: a place to record inspired oil bottling runs, included in backups`

---

### Task 2: Correct the stock math

**Files:**
- Modify: `src/lib/inspiredOilStock.ts`
- Test: `tests/inspired-oil-stock.test.ts`

**Interfaces:**
- Produces:
  - `ALCOHOL_G_PER_ML = 0.81`
  - `remainingOilMl(oil): number` (unchanged)
  - `canBottle(oil: { id: string; concentrateOnly?: boolean | null }): boolean`
  - `findAlcoholIngredient<T extends StockIngredientLike>(ingredients: readonly T[]): T | null` (replaces `findCarrierIngredient`)
  - `oilRunProblem(input: { units: number; volumeMl: number; concentratePercent: number; additives: readonly OilAdditive[] }): string | null`
  - `computeOilBottlingDraw(input: { oil; units; volumeMl; concentratePercent; additives; ingredients; includeAlcohol? })`, returning `{ oilAvailableMl, oilUsedMl, oilAfterMl, oilShort, alcoholPct, alcoholUsedMl, alcoholName: string | null, missingAdditives: number, lines, shortCount, movements }`
- Remove: `defaultCarrierSolvent`, `alcoholPricePerG`, `materialCost`, `carrierName` (nothing needs them).

- [ ] **Step 1: Replace the carrier test** with:

```ts
test("the alcohol is an owned solvent named as ethanol, never a guess", () => {
  const m = (id: string, name: string, over = {}) => ({ id, name, type: "solvent", owned: true, stockG: 100, pricePerG: 0.02, ...over });
  assert.equal(findAlcoholIngredient([m("a", "Ethanol 96°"), m("b", "Perfumer's Alcohol", { stockG: 500 })])?.id, "b", "most stock wins");
  for (const other of [
    m("dpg", "Dipropylene Glycol - DPG"),
    m("pea", "Phenyl Ethyl Alcohol (PEA)"),
    m("tinc", "Vanilla 10% in ethanol", { type: "aroma-chemical" }),
    m("wish", "Ethanol", { owned: false }),
    m("gone", "Ethanol", { deletedAt: new Date() }),
  ]) assert.equal(findAlcoholIngredient([other]), null, other.id);
});
```

- [ ] **Step 2: Update the draw test.** Drop the removed inputs. For the existing case (2 × 100 ml, 30%, two additives at 1%), `alcoholUsedMl` stays 136, the `eth` line is `136 * 0.81` grams, and `alcoholName` is `"Perfumers Alcohol (Ethanol 96)"`.
- [ ] **Step 3: Add tests** (`run(over)` calls `computeOilBottlingDraw` with that same case plus overrides):

```ts
test("a material used as an additive and as the alcohol is one line with both amounts", () => {
  const r = run({ additives: [{ ingredientId: "eth", percentage: 10 }] });
  assert.equal(r.lines.length, 1);
  assert.ok(Math.abs(r.lines[0].grams - (20 + 120 * 0.81)) < 1e-9);
});

test("what cannot be taken is reported", () => {
  assert.equal(run({ additives: [{ ingredientId: "deleted", percentage: 1 }] }).missingAdditives, 1);
  const dry = run({ ingredients: ING.filter((i) => i.id !== "eth") });
  assert.equal(dry.alcoholName, null);
  assert.ok(dry.alcoholUsedMl > 0 && dry.lines.every((l) => l.kind === "additive"));
});

test("a run that makes no sense is refused in words", () => {
  const ok = { units: 1, volumeMl: 50, concentratePercent: 30, additives: [] };
  assert.equal(oilRunProblem(ok), null);
  assert.equal(oilRunProblem({ ...ok, units: 1.5 }), "Units must be a whole number from 1 to 10,000.");
  assert.equal(oilRunProblem({ ...ok, volumeMl: 0 }), "Volume must be more than 0 ml.");
  assert.equal(oilRunProblem({ ...ok, concentratePercent: 0 }), "Concentrate must be more than 0% and at most 100%.");
  assert.equal(oilRunProblem({ ...ok, additives: [{ ingredientId: "fix", percentage: -1 }] }), "An additive cannot be below 0%.");
  assert.equal(oilRunProblem({ ...ok, concentratePercent: 95, additives: [{ ingredientId: "fix", percentage: 6 }] }), "Oil and additives come to more than 100%.");
  assert.ok(oilRunProblem({ ...ok, volumeMl: NaN }));
});

test("a Production batch's oil is already bottled, a weighed one is not", () => {
  assert.equal(canBottle({ id: "x1" }), true);
  assert.equal(canBottle({ id: "batch-x1" }), false);
  assert.equal(canBottle({ id: "batch-x1", concentrateOnly: true }), true);
});
```

- [ ] **Step 4: Run** `npx tsx --test tests/inspired-oil-stock.test.ts`. Expected: FAIL, missing exports.
- [ ] **Step 5: Implement.** `short` is judged on a line's combined grams. `missingAdditives` counts additives above 0% whose material is absent or deleted.
- [ ] **Step 6: Run again.** Expected: PASS, except the last test in the file ("server actions deduct…"), which Tasks 3 and 4 replace. `tsc` will show errors in callers until Task 5, so do not commit yet.

---

### Task 3: Record and undo a run safely

**Files:**
- Create: `src/lib/oilRuns.ts`
- Modify: `src/app/actions/index.ts` (replace the bodies of `recordOilBottlingRun` and `deleteOilBottlingRun`)
- Test: `tests/oil-runs.test.ts`

**Interfaces:**
- Consumes: Task 2 exports; `applyStockMovements(moves, sign, meta)` and `Movement` from `src/lib/stock.ts`.
- Produces:
  - `type OilRunInput = { inspiredOilId: string; units: number; volumeMl: number; concentratePercent: number; additives: OilAdditive[]; date?: string; code?: string; skipStock?: boolean; includeAlcohol?: boolean }`
  - `recordOilRun(input: OilRunInput): Promise<{ ok: true; id: string; code: string; takenOilMl: number; deductions: Movement[] } | { ok: false; error: string }>`
  - `undoOilRun(runId: string): Promise<{ ok: true } | { ok: false; error: string }>`
  - `setOilLeft(oilId: string, leftMl: number): Promise<{ ok: true } | { ok: false; error: string }>` and action `saveOilLeft(oilId, leftMl)`
  - Actions `recordOilBottlingRun(input: OilRunInput)` and `deleteOilBottlingRun(runId: string)`: `requireSession()`, call the function above, `revalidateAll()`, return its result.

- [ ] **Step 1: Build the fake database** in `tests/oil-runs.test.ts`, following `tests/batch-stock-return.test.ts` (`neonConfig.fetchFunction`). It holds one oil, a runs map and an ingredient stock map, and records every query. Drizzle reads rows as arrays, so build select rows in `Object.keys(getTableColumns(table))` order.
- [ ] **Step 2: Write the tests.** Starting state: oil quantity 100, used 80, 30%; `fix` 10 g; `eth` 500 g.

| Test name | Assertions |
|-----------|------------|
| `a run takes oil, additives and alcohol, and undo gives the same back` | 1 × 50 ml with `fix` 2%: used 95, `fix` 9, `eth` 500 − 34 × 0.81. After undo: 80, 10, 500, and no run left. |
| `a run that empties the oil gives back only what it took` | 2 × 50 ml needs 30 ml: `takenOilMl` 20, used 100. After undo: 80. |
| `undoing twice returns stock once` | Two `undoOilRun(id)` calls through `Promise.all`: one `ok: true`, one `{ ok: false, error: "This run was already undone." }`; stock back to start, not above. |
| `an oil edited below what was used takes nothing and loses nothing` | quantity 50, used 80: `takenOilMl` 0, used still 80. |
| `skipping stock records the run and moves nothing` | Run saved, `takenOilMl` 0, `deductions` `[]`, no `UPDATE "ingredients"` sent. |
| `setting what is left changes only what was used` | `setOilLeft(oil, 35)`: used 65, quantity still 100. −1, 101 and NaN: "Enter an amount from 0 to 100 ml." and no write. |
| `a weighed batch's oil can be bottled` | id `batch-1` with `concentrateOnly` true: `ok: true`. |
| `a refused run writes nothing` | Above 100%, a deleted oil ("Inspired oil not found."), and id `batch-1` ("A batch's bottles are recorded in Production."): `ok: false` and no insert or update sent. |

- [ ] **Step 3: Run** `npx tsx --test tests/oil-runs.test.ts`. Expected: FAIL, module not found.
- [ ] **Step 4: Implement `recordOilRun`** in this order, so stock never moves without a run to undo it: check `oilRunProblem`, the oil and `canBottle`; insert the run with `takenOilMl` 0 and `deductions` `[]`; take the oil; take the materials (`type: "bottling_draw"`, `refType: "oil_run"`, `refId`: the run id); update the run with what was really taken. Take the oil in one statement, keeping the current `FOR UPDATE` subquery but with:

```sql
used_quantity = GREATEST(o.used_quantity, LEAST(o.quantity, o.used_quantity + $need))
```

  A blank code becomes `OIL-{YYYYMMDD}-{3 digits}`; a typed one is trimmed to 60 characters.
- [ ] **Step 5: Implement `undoOilRun`.** Delete the run with `.returning()` first; no row back means it was already undone. Then give back `takenOilMl` (never below 0 used) and call `applyStockMovements(deductions, 1, { type: "reversal", refType: "oil_run", … })`.
- [ ] **Step 6: Replace the action bodies.** Move the oil imports in `actions/index.ts` to the top with the others, and delete the old `OilBottlingInput` type.
- [ ] **Step 7: Run** `npx tsx --test tests/oil-runs.test.ts tests/batch-stock-return.test.ts`. Expected: PASS.

---

### Task 4: Production batches take their alcohol

**Files:**
- Modify: `src/lib/stock.ts` (`computeBatchDraw`), `src/app/actions/index.ts` (`saveBatch`), `src/components/ProductionClient.tsx` (`BatchForm` draw)
- Test: `tests/batch-alcohol.test.ts`; `tests/inspired-oil-stock.test.ts` (remove "server actions deduct…")

**Interfaces:**
- Consumes: `findAlcoholIngredient` from Task 2.
- Produces: in `src/lib/stock.ts`, `withAlcohol(moves: Movement[], alcoholG: number, ingredients: readonly StockIngredientLike[]): Movement[]`; and `computeBatchDraw(formulaId, compoundG, alcoholPricePerG, alcoholG = 0)` in place of the options object.

- [ ] **Step 1: Write the tests:**

```ts
const eth = { id: "eth", name: "Ethanol 96°", type: "solvent", owned: true, stockG: 500, pricePerG: 0.02 };

test("a batch's alcohol is drawn without a cost, so its oil's price stays the compound's", () => {
  const moves = withAlcohol([{ ingredientId: "rose", grams: 5, cost: 50 }], 34.8, [eth]);
  assert.deepEqual(moves, [{ ingredientId: "rose", grams: 5, cost: 50 }, { ingredientId: "eth", grams: 34.8 }]);
  assert.equal(moves.reduce((s, m) => s + (m.cost ?? 0), 0), 50);
});

test("alcohol already in the formula is added to, not skipped", () => {
  assert.deepEqual(withAlcohol([{ ingredientId: "eth", grams: 5, cost: 0.1 }], 30, [eth]), [{ ingredientId: "eth", grams: 35, cost: 0.1 }]);
});

test("no alcohol in the library, or none needed, changes nothing", () => {
  const moves = [{ ingredientId: "rose", grams: 5 }];
  assert.deepEqual(withAlcohol(moves, 30, []), moves);
  assert.deepEqual(withAlcohol(moves, 0, [eth]), moves);
});
```

- [ ] **Step 2: Run** `npx tsx --test tests/batch-alcohol.test.ts`. Expected: FAIL, `withAlcohol` is not exported.
- [ ] **Step 3: Implement** `withAlcohol` and call it at the end of `computeBatchDraw`. `saveBatch` passes `Math.max(0, volumeMl * density * units - compoundG)`. `recordWeighBatch` stays as it is: weigh mode weighs only the compound. It does set `concentrateOnly: true` on the oil it writes, on insert and update; `saveBatch` leaves it at the default.
- [ ] **Step 4: Match the preview.** `BatchForm` uses `findAlcoholIngredient`, adds to an existing row for that material, recomputes `after` and `short`, and sorts short rows first as `stockDraw` does. With no alcohol found and `alcoholG > 0`, show under the table, in 11px muted text: `No alcohol in Materials, so {n} g of alcohol is not taken from stock.`
- [ ] **Step 5: Run** `npx tsx --test tests/batch-alcohol.test.ts tests/batch-stock-return.test.ts tests/inspired-oils.test.ts`. Expected: PASS.

---

### Task 5: The bottling card

**Files:**
- Create: `src/components/OilBottling.tsx`
- Modify: `src/components/InspiredOilsClient.tsx` (already very long, so the card moves out), `src/components/MaterialModal.tsx`
- Test: `tests/oil-bottling-card.test.ts`

**Interfaces:**
- Consumes: Task 2 exports; actions from Task 3.
- Produces: `OilBottling({ oil, runs, ingredients, volumeMl, concentratePercent, additives })`, where `oil` is the **saved** oil, so unsaved edits to quantity never change the amount left. `OilRun` moves to this file and is exported.

- [ ] **Step 1: Write the source tests**, in the style of `tests/sheet-controls.test.ts`:

```ts
test("the open window follows the refreshed oil", () => {
  assert.match(client, /const selectedOil = [^\n]*oils\.find\(\(o\) => o\.id === selectedOilId\)/);
  assert.ok(!client.includes("useState<InspiredOil | null>(null);\n  const [selectedOil,"));
});
test("a batch's own oil has no bottling card", () => assert.match(client, /canBottle\(oil\) && \(?\s*<OilBottling/));
test("a short run waits for a yes", () => assert.match(card, /disabled=\{[^}]*needsYes/));
test("bottling draws are coloured like batch draws", () => assert.match(modal, /t\.type === "batch_draw" \|\| t\.type === "bottling_draw"/));
```

- [ ] **Step 2: Run** `npx tsx --test tests/oil-bottling-card.test.ts`. Expected: FAIL.
- [ ] **Step 3: Keep the id, not the oil.** Replace the `selectedOil` state with `selectedOilId: string | null` and derive `selectedOil` from `oils`. The new-oil form already has `creating`; drop the unused `selectedOil && !selectedOil.id` branch only if nothing sets an oil without an id.
- [ ] **Step 4: Move the card** to `OilBottling.tsx` and change:
  - Title `Record bottling`; button `Record and take from stock`, or `Record only` when stock is skipped.
  - `needsYes = !skipStock && draw.shortCount > 0 && !accepted`. The tick box reads `Set the {n} short to zero`; clear it whenever units, volume, concentrate or additives change.
  - `oilRunProblem(...)` shows as danger text and disables the button.
  - Notes when they apply: `No alcohol in Materials, so {n} ml is not taken from stock.` and `{n} additive(s) are no longer in Materials and are not taken.`
  - Beside the amount left, `Correct`: opens one number field, `ml left now`, with `Save`; calls `saveOilLeft`.
  - Units accepts typing freely; do not force it back to 1 while it is being edited.
  - `catch` around both actions shows `That did not save. Check your connection and try again.`
  - Undo message: `{code} undone. What it took is back in stock.`
- [ ] **Step 5: Colour `bottling_draw`** in `MaterialModal.tsx` like `batch_draw`.
- [ ] **Step 6: Run everything:** `npm test` (0 failures), `npx tsc --noEmit -p .` (no output), `npx eslint src tests` (47 problems), `graphify update .`.
- [ ] **Step 7: Look at it** on `localhost:3001` with every non-GET request blocked: the oil window at 1440 and 390 px in Graphite, Frost and Atlas; a short run; a batch-made oil; the Production form. Expected: no sideways page scroll, no console errors, and the window still 960 px wide.
- [ ] **Step 8: Commit** Tasks 2 to 5 together: `feat: bottling an inspired oil takes its oil, additives and alcohol from stock, and undo gives them back`

---

### Task 6: Prove it on real data and release

**Files:** none.

- [ ] **Step 1: Owner adds the alcohol** in Materials: type solvent, owned, a name such as `Ethanol 96°`, grams in stock, price per gram. Without it no alcohol is taken (D4).
- [ ] **Step 2: Ask the owner** to allow one real test run, naming the oil, and note its amount left and each material's grams first.
- [ ] **Step 3: Record 1 unit, then undo it.** Expected: each amount drops by what the card said, then returns exactly to the noted value. The material history shows `bottling draw` and `reversal`.
- [ ] **Step 4: Ask the owner for approval to release.** Confirm again that the columns and table exist, push the branch, wait for Vercel's preview build to pass, merge into `main`, and check that the live deployment succeeds.
