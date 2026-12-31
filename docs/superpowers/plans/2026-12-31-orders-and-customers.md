# Orders and Customers Implementation Plan (#15)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Record a customer's order first, connect the bottles once they are made, and see what each perfume and month earned.

**Architecture:** An order has lines, each for a perfume and size. Bottles come from a *lot*: a Production batch or an inspired-oil bottling run. Every bottle that leaves a lot is a row in `bottle_moves`, so "left" is always worked out (made minus moved), never stored. Pure sums live in `src/lib/`, database work in `src/lib/orderStore.ts`, thin guarded actions in `src/app/actions/orders.ts`.

**Tech Stack:** Next.js 16.5.3, React 19, Drizzle on Neon HTTP, zod, Tailwind v4, `node:test` through tsx.

**Spec:** GitHub issue #15 with its triage comment, the parts of #14 it needs, and the decisions below. The decisions win where they differ.

## Decisions

Answered by the owner on 2026-12-31:

- **O1 Made to order.** An order is saved with no bottles. Bottles are connected later.
- **O2 Count all as left.** Every bottle ever made starts as available. The owner then records what already happened to old ones.
- **O3 VAT not now, but soon.** Orders keep `vat_aed`, always 0. No VAT box or receipt line appears.
- **O4 Backups include everything**, customer contact details too.

Chosen by the plan, for the owner to correct:

- **P1** An order is Open, Delivered or Cancelled. It counts as a sale in the month it is **delivered**, and only once all its bottles are connected, so its cost is always known.
- **P2** Paid is separate from delivered: yes or no, with a date and method. No part payments or deposits.
- **P3** Cancelling puts every connected bottle back and keeps the order in the list. If it was paid, the owner says whether the money was returned.
- **P4** A bottle's cost is frozen when it is connected.
- **P5** Only the owner's account can open Orders. Invited people cannot see customers, prices or profit.
- **P6** Bottles can also leave as gift, tester, damaged, or "sold before Atelier". This also covers the "Done when" list of #14.
- **P7** Deleting a customer erases their details. Their orders stay, without a name.

## Global Constraints

- Branch `feat/orders`, in its own worktree from `origin/main`. Never commit on `main`; leave `AGENTS.md`, `graphify-out/` and `.claude/skills/impeccable/` out of commits.
- Port 3001 uses the **live** database: look only. Test writes go to the sample app on 3002. Never run `db:push` or `drizzle-kit generate`.
- `scripts/add-orders.sql` runs on the live database only after the owner's explicit yes, and before this code is deployed or run on 3001.
- Amounts are stored in AED and shown only with `money()` / `costMoney()` from `src/lib/currency.ts`, so Privacy mode hides them.
- A cost with unpriced materials shows "≥", and its profit "≤".
- Sentence case, no text under 11px, no `uppercase` class, no off-palette colours, `tap` on small buttons (`scent-design` and `touch-targets` tests).
- Every action starts with `await requireOwner()` and is listed in `tests/action-access.test.ts`.
- Several writes go through one `db.batch`. A guard inside it divides by zero to undo everything, as in `undoDelivery`.
- Read the guides in `node_modules/next/dist/docs/` before writing page or action code. Run `graphify update .` after code changes.

## Review Focus

- Two devices connect the last bottle at once: one succeeds, the other is told how many are left (Task 3).
- The same order is sent twice after a lost connection: one order exists (Task 4).
- A batch is made smaller, deleted, or an oil run undone after its bottles left: refused with the reason (Task 3).
- A discount is larger than the order: refused, never a negative total (Task 2).
- A weighed batch is concentrate, not bottles: it never appears as a lot, while its bottling runs do (Task 2).

## File Structure

| File | Responsibility |
|---|---|
| `scripts/add-orders.sql` (create) | Five new, empty tables |
| `src/db/schema.ts`, `src/lib/backup.ts` (modify) | Tables, types, backup list |
| `src/lib/bottleLots.ts` (create) | Lots, bottles left, ready date, cost per bottle |
| `src/lib/orders.ts` (create) | Input shapes, totals, profit, sales summaries |
| `src/lib/orderStore.ts` (create) | Database reads and writes |
| `src/app/actions/orders.ts` (create) | Guarded actions |
| `src/lib/receipt.ts` (create) | Printable receipt |
| `src/app/orders/page.tsx`, `src/app/orders/customers/[id]/page.tsx` (create) | Pages |
| `src/components/OrdersClient.tsx`, `OrderWindow.tsx`, `BottleStock.tsx`, `CustomersPanel.tsx`, `SalesSummary.tsx` (create) | Tabs and the order window |
| `Sidebar.tsx`, `PaletteProvider.tsx`, `MenuWait.tsx`, `ProductionClient.tsx`, `OilBottling.tsx` (modify) | Menu, waiting screen, refusals |

---

### Task 1: Tables, types and backup

**Files:** Create `scripts/add-orders.sql`, `tests/orders-schema.test.ts`. Modify `src/db/schema.ts`, `src/lib/backup.ts`, `tests/backup.test.ts`.

**Interfaces — Produces:** Drizzle tables, and the types `Customer`, `Order`, `OrderItem`, `BottleMove`, `SellingPrice`:

| Table | Columns (all `not null` unless marked `?`) |
|---|---|
| `customers` | `id` text pk, `name`, `phone?`, `email?`, `address?`, `notes?`, `created_at` |
| `orders` | `id` text pk, `number` integer unique, `date` text, `customer_id?` → customers `on delete set null`, `channel` text, `status` text default `'open'`, `delivered_on?`, `paid_on?`, `payment_method?`, `refunded_on?`, `discount_aed`, `shipping_aed`, `vat_aed` (double, default 0), `notes?`, `created_at`, `updated_at` |
| `order_items` | `id` text pk, `order_id` → orders `on delete cascade`, `perfume_kind` (`formula` \| `oil`), `perfume_id`, `label`, `volume_ml` double, `qty` integer, `unit_price_aed` double |
| `bottle_moves` | `id` text pk, `lot_kind` (`batch` \| `oil_run`), `lot_id`, `reason` (`order` \| `gift` \| `tester` \| `damaged` \| `sold_before`), `units` integer, `order_item_id?` → order_items `on delete cascade`, `unit_cost_aed` double, `unpriced` integer default 0, `date` text, `note?`, `created_at` |
| `selling_prices` | `id` text pk (`formula:<id>:<ml>` or `oil:<id>:<ml>`), `price_aed` double, `updated_at` |

Channels: `direct`, `instagram`, `whatsapp`, `market`, `wholesale`. Dates are `YYYY-MM-DD` text, as in `batches`. Index `bottle_moves (lot_kind, lot_id)`, `order_items (order_id)`, `orders (customer_id)`.

- [ ] **Step 1: Write the failing tests.** In `orders-schema.test.ts`: every column of the five tables appears in the SQL file (compare `getTableColumns`), and every statement there matches `/^(CREATE TABLE|CREATE INDEX) IF NOT EXISTS/`. In `backup.test.ts`: the five names are in `BACKUP_TABLES`, with `customers` before `orders` before `orderItems` before `bottleMoves`.
- [ ] **Step 2: Run** `npx tsx --test tests/orders-schema.test.ts tests/backup.test.ts`. Expected: FAIL, tables missing.
- [ ] **Step 3: Add the tables, the SQL and the backup entries.** Labels: Customers, Orders, Order lines, Bottle records, Selling prices. The SQL opens with the same kind of comment as `add-shopping-lines.sql`.
- [ ] **Step 4: Run the same tests.** Expected: PASS.
- [ ] **Step 5: Commit** `feat: tables for customers, orders and bottles (#15)`.

### Task 2: The sums

**Files:** Create `src/lib/bottleLots.ts`, `src/lib/orders.ts`, `tests/bottle-lots.test.ts`, `tests/orders.test.ts`.

**Interfaces — Produces:**

```ts
// bottleLots.ts
export type LotKind = "batch" | "oil_run";
export type Lot = { kind: LotKind; id: string; code: string; perfumeKind: "formula" | "oil"; perfumeId: string; name: string;
  volumeMl: number; made: number; left: number; readyOn: string | null; unitCostAed: number; unpriced: number };
export function lotsOf(input: { batches: Batch[]; runs: InspiredOilRun[]; oils: InspiredOil[]; formulas: Formula[]; ingredients: Ingredient[];
  accords: Accord[]; moves: BottleMove[]; settings: Pick<Settings, "alcoholPricePerG" | "maturationDays" | "macerationDays"> }): Lot[];
export function oilRunCost(run: InspiredOilRun, oil: InspiredOil, alcoholPricePerG: number, alcoholInDraw: boolean): { unitCostAed: number; unpriced: number };
/** Same perfume and size first, then the rest; lots with none left are dropped. */
export function lotsFor(item: Pick<OrderItem, "perfumeKind" | "perfumeId" | "volumeMl">, lots: Lot[]): { matching: Lot[]; others: Lot[] };

// orders.ts
export const OrderInput: z.ZodType; // id uuid, rev string|null, date, customerId|null, channel, discountAed, shippingAed, notes, items[1..50]
export type OrderFull = Order & { customer: Customer | null; items: (OrderItem & { moves: BottleMove[] })[] };
export function orderTotals(o: OrderFull): { subtotal: number; discount: number; shipping: number; total: number;
  cost: number | null; unpriced: number; profit: number | null; bottles: number; connected: number };
export type SalesRow = { key: string; label: string; bottles: number; revenue: number; cost: number; unpriced: number; profit: number };
export function salesBy(orders: OrderFull[], by: "month" | "perfume" | "channel"): SalesRow[];
```

Rules the types do not say:
- A batch where `isWeighed(batch, itsOil)` is true is not a lot. A run of oil `batch-<id>` belongs to that batch's formula; any other run belongs to its oil.
- Batch cost is `batchCosting(...).costing.unitCost`. Oil run cost per bottle is `((oilUsedMl × price ÷ quantity + drawn costs + alcohol) ÷ units + bottleCost + boxCost + laborCost) × (1 + overheadPercent ÷ 100)`. Alcohol is `alcoholUsedMl × ALCOHOL_G_PER_ML × alcoholPricePerG`, added only when `alcoholInDraw` is false. An oil with no price counts as unpriced. So does a run with no draw whose oil and alcohol do not fill its bottles, because its additives are unknown.
- `readyOn` uses the existing `readyOn()` for a batch, and is null for an oil run or a batch marked done.
- `cost` and `profit` are null until every bottle is connected. `profit = total − cost`.
- `salesBy` uses delivered orders only, by `deliveredOn`. By perfume, the discount is shared in proportion to line value and delivery charges are left out. By month and channel they are included. Newest month first, otherwise highest profit first.

- [ ] **Step 1: Write the failing tests.**
  - `a batch of 10 with 3 sold and 1 gifted has 6 left`
  - `bottles with no record all count as left`
  - `a weighed batch is not a lot, and its bottling run is, under the formula`
  - `an oil run costs its oil, alcohol, packaging and overhead`: 100 ml bought for 200 AED, 2 × 50 ml at 30%, 70 ml alcohol at 0.01, packaging 5, overhead 10% → `(60 + 0.567) / 2 + 5 = 35.2835`, × 1.1 = `38.81185`
  - `alcohol already in the draw is not added twice`
  - `an order of 2 × 250 with 50 off and 20 delivery totals 470`; at cost 60 each, profit is 350
  - `profit is unknown until every bottle is connected`
  - `a discount above the subtotal is refused`; so are qty 0, qty 1.5, a price below 0 and no items
  - `an open, cancelled or undelivered order is not a sale`
  - `perfume rows share the discount by value`: lines 300 and 100 with 40 off → 270 and 90
- [ ] **Step 2: Run** `npx tsx --test tests/bottle-lots.test.ts tests/orders.test.ts`. Expected: FAIL, modules missing.
- [ ] **Step 3: Implement both files.** No database or framework imports.
- [ ] **Step 4: Run again.** Expected: PASS.
- [ ] **Step 5: Commit** `feat: sums for bottles left, order totals and sales (#15)`.

### Task 3: Bottles leaving and coming back

**Files:** Create `src/lib/orderStore.ts`, `src/app/actions/orders.ts`, `tests/bottle-moves.test.ts`. Modify `src/app/actions/index.ts` (`updateBatch`, `removeBatch` and its callers), `src/lib/oilRuns.ts` (`undoOilRun`), `ProductionClient.tsx`, `OilBottling.tsx`, `tests/action-access.test.ts`.

**Interfaces — Produces:**

```ts
type Done = { ok: true } | { ok: false; error: string };
// orderStore.ts
export async function readLots(): Promise<Lot[]>;
export async function moveBottles(m: { id: string; lotKind: LotKind; lotId: string; reason: BottleMove["reason"]; units: number; orderItemId: string | null; date: string; note: string | null }): Promise<Done>;
export const lotKeepsAtLeast = (kind: LotKind, id: string, units: SQL | number): SQL; // divides by zero when more than `units` already left
// actions/orders.ts, all owner only
export async function connectBottles(input: { id: string; orderItemId: string; lotKind: LotKind; lotId: string; units: number }): Promise<Done>;
export async function recordBottles(input: { id: string; lotKind: LotKind; lotId: string; reason: "gift" | "tester" | "damaged" | "sold_before"; units: number; date: string; note: string | null }): Promise<Done>;
export async function undoBottles(id: string): Promise<Done>;
```

`moveBottles` works out the lot's cost on the server, then sends one batch: lock the lot's row `for update`, insert with `on conflict do nothing`, check that the lot is not below 0. For an order it also locks the order and checks it is open and the line is not given more than `qty`.

Messages: "Only 2 bottles are left in this batch." · "This line already has all its bottles." · "This order is no longer open." · "Bottles from this batch are already recorded as used. Take those records back first."

- [ ] **Step 1: Write the failing tests**, with a stand-in for the database as in `tests/oil-runs.test.ts`.
  - `more bottles than are left are refused and nothing is written`
  - `the lot is locked before it is counted`
  - `the same record sent twice counts once`
  - `the cost is frozen`: after a price change, the saved move keeps its cost
  - `a line never gets more bottles than were ordered`
  - `a batch cannot be made smaller than what left it, nor deleted, nor an oil run undone`
  - `a bottle on a delivered order cannot be taken back by itself`
- [ ] **Step 2: Run** `npx tsx --test tests/bottle-moves.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement**, putting `lotKeepsAtLeast` in the batches of `updateBatch` (new units), `removeBatch` and `undoOilRun` (0). `deleteBatchDirect` returns `Done`, and Production shows a refusal instead of removing the row. The form version, `deleteBatch`, throws the same words.
- [ ] **Step 4: Run** `npx tsx --test tests/bottle-moves.test.ts tests/action-access.test.ts tests/batch-edit.test.ts tests/batch-stock-atomic.test.ts tests/batch-stock-return.test.ts tests/oil-runs.test.ts`. Expected: PASS.
- [ ] **Step 5: Commit** `feat: bottles leave a batch once, and never more than it made (#15)`.

### Task 4: Orders, payments, customers and prices

**Files:** Modify `src/lib/orderStore.ts`, `src/app/actions/orders.ts`, `tests/action-access.test.ts`. Create `tests/order-actions.test.ts`.

**Interfaces — Consumes:** `OrderInput`, `OrderFull`, `Done`. **Produces:**

```ts
export async function listOrders(customerId?: string): Promise<(OrderFull & { rev: string })[]>;     // newest first
export async function saveOrder(input: unknown): Promise<{ ok: true; number: number } | { ok: false; error: string }>;
export async function setDelivered(orderId: string, date: string | null): Promise<Done>;              // null reopens it
export async function setPaid(orderId: string, paid: { date: string; method: string } | null): Promise<Done>;
export async function cancelOrder(orderId: string, refundedOn: string | null): Promise<Done>;
export async function saveCustomer(input: unknown): Promise<{ ok: true; id: string } | { ok: false; error: string }>;
export async function deleteCustomer(id: string): Promise<Done>;
export async function saveSellingPrice(input: { kind: "formula" | "oil"; id: string; volumeMl: number; priceAed: number | null }): Promise<Done>; // null clears it
```

`number` is `max(number) + 1`, set inside the insert and tried once more if the unique key refuses it. Shown as `#0001`. `rev` is `updated_at` as text from the database, as in `recordVersion.ts`; every order write moves it. A line that has bottles cannot be removed, change perfume or size, or go below its connected count. Only open orders can be edited.

- [ ] **Step 1: Write the failing tests.**
  - `an order is saved with no bottles`
  - `the same order sent twice is one order`
  - `an older copy cannot replace a newer one`
  - `delivery is refused while a bottle is missing`: "Connect 2 more bottles first."
  - `cancelling removes every bottle record and keeps the order`
  - `a refund date is kept only for an order that was paid`
  - `a line with bottles cannot be removed or go below them`
  - `deleting a customer leaves their orders without a name`
  - `a new price does not change an order already saved`
- [ ] **Step 2: Run** `npx tsx --test tests/order-actions.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement.** Each action revalidates `/orders` and `/production`.
- [ ] **Step 4: Run** the same file and `tests/action-access.test.ts`. Expected: PASS.
- [ ] **Step 5: Commit** `feat: save, deliver, pay and cancel an order (#15)`.

### Task 5: The Orders page

**Files:** Create `src/app/orders/page.tsx`, `OrdersClient.tsx`, `OrderWindow.tsx`, `BottleStock.tsx`, `tests/orders-page.test.ts`. Modify `Sidebar.tsx`, `PaletteProvider.tsx`, `MenuWait.tsx`, `bench-prefs.tsx`, `src/app/layout.tsx`, `tests/page-access.test.ts`.

**Interfaces — Produces:** `useIsOwner(): boolean` from `bench-prefs.tsx`, given by the layout through a new `owner` prop on `BenchPrefsProvider`. Menu items gain `ownerOnly?: true`, palette pages `owner?: true`. A sidebar group "Sell" sits after "Make" and holds Orders.

What the owner sees:
- **Orders tab:** a list with number, date, customer, perfumes, total, bottles ("1 of 3 connected"), Paid or Unpaid, and status. Filters: Open (first), Delivered, Cancelled, All, plus Unpaid. Search by customer, perfume or number.
- **Order window:** customer (choose or type a new name), date, channel, lines (perfume, size, quantity, price filled from Selling prices), discount, delivery charge, notes and a live total. For a saved order, each line has "Connect bottles", listing matching lots first with bottles left and "Ready 14 Jan" when still macerating. A lot that is not ready can be chosen after a warning.
- Buttons: Mark delivered, Mark paid, Print receipt, Cancel order. Cancelling says how many bottles go back.
- **Bottles tab:** each perfume and size by lot, with made, left, ready date and value at cost, a total, and "Record bottles" for gift, tester, damaged or sold before Atelier. Each past record shows its date, reason and note, with Undo.
- **Prices tab:** one price per perfume and size.

- [ ] **Step 1: Write the failing tests.** Rendered with `renderToStaticMarkup`: the four filters exist; an unconnected order shows "0 of 2 connected" and no profit; a macerating lot shows its ready date; amounts match `hasMoney`. Source checks: the page guard is `requireOwner()`; a non-owner gets no Orders item in the sidebar or palette; `/orders` has a waiting screen.
- [ ] **Step 2: Run** `npx tsx --test tests/orders-page.test.ts tests/page-access.test.ts tests/menu-wait.test.ts`. Expected: FAIL.
- [ ] **Step 3: Build the page** from the existing `PageHeader`, `TableWrap`, `Modal`, `MoneyInput`, `NumberInput` and `Empty`, inside the same `ov-card m-section` container as the other menus.
- [ ] **Step 4: Run** the same tests plus `scent-design`, `touch-targets`, `button-layout` and `card-container`. Expected: PASS.
- [ ] **Step 5: Commit** `feat: the Orders page (#15)`.

### Task 6: Customers, sales summary and receipt

**Files:** Create `CustomersPanel.tsx`, `SalesSummary.tsx`, `src/app/orders/customers/[id]/page.tsx`, `src/lib/receipt.ts`, `tests/receipt.test.ts`. Modify `OrdersClient.tsx`, `PRODUCT.md`, `tests/page-access.test.ts`, `tests/orders-page.test.ts`.

**Interfaces — Produces:** `receiptHtml(order: OrderFull, house: { name: string; fontUrl?: string; logoUrl?: string }): string`, opened with `openPrintWindow`.

- [ ] **Step 1: Write the failing tests.**
  - `a receipt lists the lines, discount, delivery and total, and says Paid or Not paid`
  - `a receipt has no VAT line while VAT is 0, and one when it is not`
  - `a receipt never shows cost, profit or a batch code`
  - `a name with <script> is written as text`
  - `a customer's page lists everything they bought`, cancelled orders marked, with the total spent on delivered orders
  - the tab's title is "Customer — Atelier", never the person's name
- [ ] **Step 2: Run** `npx tsx --test tests/receipt.test.ts tests/orders-page.test.ts tests/page-access.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement.** The Customers tab lists name, contact, orders and last order; deleting asks first and says the details cannot be recovered in the app. The Sales tab shows `salesBy` by month and by perfume. In `PRODUCT.md`, replace the "Undecided" line with: "**Selling:** the owner records made-to-order sales, customers and bottle stock in Orders. No online shop, payments or VAT yet."
- [ ] **Step 4: Run** the same tests. Expected: PASS.
- [ ] **Step 5: Commit** `feat: customers, sales summary and receipts (#15)`.

### Task 7: Check it with sample data

- [ ] **Step 1:** Run `npm test`, `npm run typecheck`, `npm run lint` and `npm run build`. Expected: all tests pass, no type errors, no new lint problems, build succeeds.
- [ ] **Step 2:** In the sample app on 3002, run `scripts/add-orders.sql` twice. Expected: no error, and row counts of existing tables unchanged.
- [ ] **Step 3:** In the browser at 1280 and 390 px: new customer → order 2 bottles → delivery refused → connect 1 → connect 1 → paid → delivered → receipt → profit in Sales → cancel → both bottles back. Expected: each step as described, no page errors, no sideways scroll, and figures hidden in Privacy mode.
- [ ] **Step 4:** Show the owner on 3002 before any push. The live database, push, merge and deploy each wait for the owner's yes.
