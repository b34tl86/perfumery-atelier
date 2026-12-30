# Delivery Details Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Receiving an order records what really arrived, with its price, supplier, lot and expiry, and keeps the missing part on order.

**Architecture:** The delivery's details go in one new nullable column, `stock_transactions.delivery`, on the line the delivery already writes. `receiveOrder` takes an object and writes the stock, the material and the history line in one transaction; a new `undoDelivery` reverses exactly that line. One window, `ReceiveWindow`, serves a single row, several selected rows and the material window.

**Tech Stack:** Next.js 16.5 server actions, React 19, Drizzle over Neon HTTP (`db.batch` is the only transaction), zod, `node:test` through `tsx`.

**Spec:** GitHub issue #9, `gh issue view 9`, and the decisions below, which the owner reviews with this plan.

## Decisions

| # | Decision | Why |
|---|---|---|
| D1 | Full lot tracking (#8) is not built here. Each delivery keeps its own lot and expiry in the stock history, ready for #8 to use. | #8 changes every batch and stock figure; it needs its own plan. |
| D2 | The material's own lot and expiry change only when its stock was 0 or the box was empty. Otherwise they stay, and the window says so. | It holds one lot. Replacing it would mislabel what is still in the bottle. |
| D3 | "Price paid" is the total for that delivery, in the currency on screen. The price per gram is shown beside it. | That is what an invoice says. |
| D4 | "Use as the material's price" starts unticked and needs `materials edit`. Ticked, the supplier it came from becomes the preferred one, at that price per gram, and is added if it was not listed. | The material's price is always its preferred supplier's. |
| D5 | When less arrives than expected, "Keep the other X g on order" starts ticked. Unticked closes the order. | A part delivery should not lose the rest. |
| D6 | Bulk Receive opens the same window with a row for each material, amounts filled in. It is still one confirm. | A parcel usually holds several materials. |
| D7 | Undo takes back the grams, and also the lot, expiry, price and owned mark, each only if nobody changed it since. | Undo is offered for the whole visit, not only 10 seconds. |

## Global Constraints

- Work on branch `feat/delivery-details`, from `main` after `feat/edit-batch` is merged. Commit there; push, merge and deploy only with the owner's yes.
- `scripts/add-delivery-details.sql` runs on the live database **only after the owner's explicit yes**, and **before** this code runs on `localhost:3001` or is deployed: both use the live database, and reading any material's stock history needs the column. Until then use the sandbox on port 3002. Never run `db:push` on live. Never use port 3000.
- No new dependency.
- Every action checks access on its first line: `receiveOrder` and `undoDelivery` need `materials edit | shopping edit`. The price part is checked again on the server for `materials edit`.
- Refusals are returned as words, never thrown.
- Screen text: sentence case, plain words, nothing under 11px, theme tokens only. Money is stored in AED and shown through `src/lib/currency.ts`.
- Leave `AGENTS.md`, `graphify-out/` and `.claude/skills/impeccable/` out of commits. Run `graphify update .` after code changes.
- Each task ends with `npx tsc --noEmit`, `npm test` and `npx eslint src tests` run in parallel: no type error, no failing test, no lint problem that `main` does not have.

## Review Focus

1. **The answer is lost and Confirm is pressed again:** the delivery is counted once (Task 2).
2. **A batch draws the material while the window is open:** the delivery is added to the stock there now, not to the figure on screen (Task 2).
3. **Undo after some was used, or pressed twice:** stock stops at 0 and comes off once (Task 2).
4. **Bulk Receive where one row fails:** the others are received, the failed row stays open with its reason, and a second Confirm does not repeat the others (Task 3).
5. **A shopping-only person ticks the price by a forged request:** the delivery is refused and no price changes (Task 2).

---

### Task 1: Rules for a delivery

**Files:**
- Create: `src/lib/delivery.ts`, `tests/delivery.test.ts`, `scripts/add-delivery-details.sql`
- Modify: `src/db/schema.ts` (`stockTransactions`), `src/lib/shoppingList.ts`

**Interfaces (Produces):**
- `schema.ts`: `delivery: jsonb("delivery").$type<DeliveryRecord>()`, nullable
- `delivery.ts`:
  - `DeliveryInput`, a zod object: `transactionId` uuid, `ingredientId` string, `grams` above 0 and at most 1,000,000, `paid` AED at least 0 or null, `supplier` trimmed, at most 120 or null, `lot` trimmed, at most 80 or null, `expiry` a real `YYYY-MM-DD` day or null, `updatePrice` boolean. Blank text becomes null.
  - `type DeliveryRecord = { paid: number | null; supplier: string | null; lot: string | null; expiry: string | null; changed?: { [field: string]: { was: unknown; now: unknown } }; undone?: true }`
  - `lotAfter(m: { stockG: number; lotNumber: string | null; expiryDate: string | null }, d: { lot: string | null; expiry: string | null }): { lotNumber: string | null; expiryDate: string | null }` (D2; a value not entered never clears one)
  - `priceAfter(m: Pick<Ingredient, "suppliers" | "supplier" | "pricePerG" | "priceCurrency" | "priceOriginal">, d: { supplier: string | null; pricePerG: number })`, returning the same five fields (D4). The offer is found by name, ignoring case; no supplier means the preferred one. It gets `pricePerG`, `sourceCurrency: "AED"`, `sourceAmount: pricePerG * (packSizeG || 1)` and `preferred: true`; all others get `preferred: false` and keep everything else. With no supplier and no offers, only the price fields change.
- `shoppingList.ts`: `afterDelivery(line: ShoppingLine | undefined, d: { expectedG: number; grams: number; keepRest: boolean; supplier: string | null }): Partial<ShoppingLine>`

**`afterDelivery`:** rest = `expectedG − grams`. Under 0.005 g, or not kept: `NOT_ORDERED`, plus `NOT_PLANNED` when `planType` is `material`. Otherwise `ordered: true`, `orderedG: rest`, `orderedOn` and `orderedFrom` as they were (`orderedFrom` falls back to `supplier`), and `planG: rest` when `planType` is `material`, so it also stays in the plan list.

**The script**, with a header comment in the style of `scripts/add-batch-done.sql`:

```sql
ALTER TABLE "stock_transactions" ADD COLUMN IF NOT EXISTS "delivery" jsonb;
```

- [ ] **Step 1: Write the failing tests** in `tests/delivery.test.ts`:
  - `"the material's lot changes only when its bottle was empty or had none"`: stock 5 with lot A keeps A; stock 0 takes B; stock 5 with no lot takes B; stock 0 and nothing entered keeps A. The same for expiry.
  - `"the price paid becomes the preferred supplier's"`: offers X (preferred, 25 g pack, 2/g) and Y (3/g); 1.5/g from `"y"` gives Y preferred at 1.5, X not preferred and otherwise unchanged, `supplier` Y, `pricePerG` 1.5. From X: `sourceAmount` 37.5. From new Z: three offers, Z preferred. No supplier: X.
  - `"a price paid reads the same in the material editor"`: `toDraft` of the material after `priceAfter` for X shows 1.5 per gram
  - `"a part delivery leaves the rest on order"`: ordered 100, got 40, kept: `orderedG` 60, same `orderedOn` and `orderedFrom`; not kept: `NOT_ORDERED`; got 100 or 120: `NOT_ORDERED`; picked for 100 and not marked ordered, got 40: `ordered` true, `orderedG` 60, `planG` 60; 0.1 + 0.2 against 0.3 leaves nothing
  - `"a delivery needs real figures"`: refuses grams 0, -1, NaN, Infinity; expiry `2027-02-30`; paid -1. Blank lot becomes null.
  - `"the script only adds the column"`: matches the line above
- [ ] **Step 2: Run** `npx tsx --test tests/delivery.test.ts`. Expected: FAIL, cannot find `../src/lib/delivery`.
- [ ] **Step 3: Implement** the functions, the column and the script.
- [ ] **Step 4: Run** the three checks. Expected: PASS.
- [ ] **Step 5: Commit** `feat: rules and a place for delivery details (#9)`.

### Task 2: Receiving and undoing

**Files:**
- Modify: `src/app/actions/index.ts` (`receiveOrder`, new `undoDelivery`)
- Test: `tests/receive-delivery.test.ts` (new), `tests/other-module-writes.test.ts`, `tests/action-access.test.ts`

**Interfaces:**
- Consumes: `DeliveryInput`, `DeliveryRecord`, `lotAfter`, `priceAfter`
- Produces: `receiveOrder(input: unknown): Promise<{ ok: true; newStock: number } | { ok: false; error: string }>` and `undoDelivery(transactionId: string): Promise<{ ok: true } | { ok: false; error: string }>`

**`receiveOrder`:** parse; bad input returns `Enter the grams that arrived, and check the price and date.` A line with this `transactionId` already there returns `ok` with today's stock and writes nothing. A missing or deleted material returns `This material no longer exists.` `updatePrice` without `materials edit` returns `You can receive this, but not change its price.`; without a price above 0 it returns `Enter the price paid to use it as the material's price.` Then one `db.batch`: add with `stock_g = stock_g + grams` in SQL, `owned: true` and any changed lot, expiry or price fields; insert the history line under `transactionId`, type `delivery`, `refType` `order`, note `Supplier order received`, its balance read from the row in the same transaction. `changed` holds only fields that really changed, `owned` included. The line's primary key stops two at once.

**`undoDelivery`:** lock the line; if it is missing, not a delivery or `undone`, return `This delivery was already undone.` In one `db.batch`, each statement conditional on the line not being undone yet: take the grams off (never below 0), put back each `changed` field whose value is still `now` (compared as jsonb in SQL), write a `correction` line `Delivery undone` with what really moved, then set `undone`.

- [ ] **Step 1: Write the failing tests** in `tests/receive-delivery.test.ts`, with a database stand-in like the one in `batch-stock-atomic.test.ts`:
  - `"the amount that arrived is added, with its price, supplier and lot kept"`: stock 5 plus 40 is 45; the line's `delivery` is `{ paid: 60, supplier: "X", lot: "B7", expiry: "2027-06-01" }` plus `changed`
  - `"the same delivery sent twice counts once"`
  - `"stock taken meanwhile is still taken"`: the stand-in lowers stock between the read and the write; the result is lower stock plus the grams
  - `"undo puts back stock, lot, price and the wishlist mark"`, and a second undo is refused with stock unchanged
  - `"undo leaves alone what was changed since"`: the price is edited after the delivery and stays edited
  - `"undo stops at zero"`: 40 in, 30 used of 45, undo leaves 0 and the correction line says -15
  - `"someone without materials edit cannot change the price"`: refused, nothing written; without the tick it is received
  - update the amount test in `other-module-writes.test.ts` to the new input; add `undoDelivery: "materials edit | shopping edit"` to `action-access.test.ts`
- [ ] **Step 2: Run** `npx tsx --test tests/receive-delivery.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement** both. Until Task 3, have the three existing callers send `{ transactionId: crypto.randomUUID(), ingredientId, grams, paid: null, supplier: null, lot: null, expiry: null, updatePrice: false }`.
- [ ] **Step 4: Run** the three checks. Expected: PASS.
- [ ] **Step 5: Commit** `feat: a delivery keeps its price, supplier and lot, and can be undone whole (#9)`.

### Task 3: The Receive window

**Files:**
- Create: `src/components/ReceiveWindow.tsx`
- Modify: `src/components/ShoppingClient.tsx`, `src/components/MaterialModal.tsx`
- Test: `tests/delivery.test.ts`

**Interfaces:**
- Consumes: `receiveOrder`, `undoDelivery`, `afterDelivery`, `lotAfter`
- Produces: `ReceiveWindow({ items, onReceived, onClose }: { items: { material: Ingredient; expectedG: number; supplier: string | null; keepsRest: boolean }[]; onReceived: (done: Received[]) => void; onClose: () => void })` with `type Received = { material: Ingredient; transactionId: string; grams: number; keepRest: boolean; supplier: string | null; newStock: number }`

**On screen:**
- Title `Receive <material>` or `Receive <n> materials`. One item shows every field. With several, each row shows its name and grams, and a **Details** line opens the rest.
- Fields: Grams received (filled with the expected amount and focused), Price paid (`MoneyInput`, blank, `<price> per gram` beside it), Supplier (text with the material's suppliers as suggestions, filled in), Lot number, Expiry date.
- Tick, only with `materials edit` and a price above 0: `Use <x> per gram as the material's price (now <y>)`.
- Tick when grams are below the expected amount and `keepsRest`: `Keep the other <x> on order`, ticked.
- When a lot or expiry is entered that the material will not take (D2): `You still have <x> of the earlier lot, so the material keeps its lot and expiry. This delivery's are kept in its stock history.`
- One **Confirm received** button, `Saving…` while it runs; Enter confirms. Each row makes its `transactionId` once, when the window opens. Rows are sent one after another. If all succeed the window closes; if some fail, those stay with their reason and only they are sent again. No answer: `No answer from the app. Press Confirm again: it will not be counted twice.`

**Wiring:**
- Shopping's Received button and bulk Receive open the window with `arrivingG(n)`, the chosen supplier and `keepsRest: true`. `onReceived` applies `afterDelivery` through `change`, and `did` offers an undo that calls `undoDelivery` for each and puts the list back. Toast: `Received 40 g of X · 60 g still on order`, or as now when nothing is left. If an undo is refused, its error replaces the toast. Remove `takeBack`, `arrived` and `receivingIds`.
- The material window's inline delivery box is replaced by the same window, `keepsRest: false`, expected amount as its box starts today.
- The stock history table shows, under a delivery's note, the parts it has: `X · lot B7 · expires 2027-06-01 · AED 60 paid`, and `undone` when it was.

- [ ] **Step 1: Write the failing tests** in `tests/delivery.test.ts`, reading the source as the neighbouring screen tests do: Shopping and the material window both render `ReceiveWindow` and neither calls `receiveOrder`; the price tick is behind `can("materials", "edit")`; `takeBack` is gone.
- [ ] **Step 2: Run** `npx tsx --test tests/delivery.test.ts`. Expected: FAIL.
- [ ] **Step 3: Read** `.claude/skills/impeccable/reference/craft-floor.md`, then implement.
- [ ] **Step 4: Run** the three checks. Expected: PASS.
- [ ] **Step 5: Try it in the sandbox on 3002** (run the script there first), at 1280 px and 390 px: a normal delivery is two presses; 40 of 100 g leaves 60 g on the order list after a reload; the price tick changes the material's price; undo puts everything back; three materials at once.
- [ ] **Step 6: Commit** `feat: enter what really arrived when receiving (#9)`.

### Task 4: Going live

- [ ] **Step 1:** Show the owner the one-line script and ask for a yes to run it on the live database.
- [ ] **Step 2:** Run it, then confirm with a read-only query that `stock_transactions.delivery` exists and the row count is as before.
- [ ] **Step 3:** Only then show the feature on `localhost:3001`, and ask before pushing, merging or deploying.
