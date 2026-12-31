import { and, asc, desc, eq, inArray, isNull, notInArray, or, sql, type SQL } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import { lotReturns, shelfValue } from "./finance";
import { accords, batches, bottleMoves, customers, dilutionBottles, formulas, ingredients, inspiredOilRuns, inspiredOils, orderItems, orders, sellingPrices, type BottleMove, type Customer } from "@/db/schema";
import { getSettings, formulaListColumns } from "@/db/queries";
import { failedCheck, lotHolds, lotTable, must } from "./bottleGuards";
import { lotsOf, perfumesOf, type Lot } from "./bottleLots";
import { connectedOf, groupBy, OrderInput, priceId, words, type OrderFull } from "./orders";

/**
 * Orders and bottles in the database, kept free of the session and of page
 * refreshing so they can be exercised directly. The server actions check who
 * is asking and call these.
 *
 * Neon takes several statements as one transaction, but nothing can be decided
 * between them. So the checks are statements too, and one that fails divides by
 * zero, which undoes all of it. Every write to an order locks it and moves its
 * updated_at, so an older copy of it is always noticed.
 */

export type Done = { ok: true } | { ok: false; error: string };
export type OrderRow = OrderFull & { rev: string };
const refuse = (error: string) => ({ ok: false as const, error });
const GONE = "This order no longer exists.";
const CLOSED = "This order is no longer open.";
const only = (n: number) => `Only ${n} ${n === 1 ? "bottle is" : "bottles are"} left in this batch.`;

/** What the stock cost: materials with their diluted bottles, oils, and the bottles left in `lots`. */
export async function readShelf(lots: Lot[]) {
  const db = getDb();
  const [materials, bottles, oils] = await Promise.all([db.select().from(ingredients), db.select().from(dilutionBottles), db.select().from(inspiredOils)]);
  return shelfValue({ ingredients: materials, bottles, oils, lots });
}

export async function readLots(): Promise<Lot[]> {
  const db = getDb();
  const [allBatches, runs, oils, forms, materials, accs, moves, settings] = await Promise.all([
    db.select().from(batches).orderBy(desc(batches.date)),
    db.select().from(inspiredOilRuns).orderBy(desc(inspiredOilRuns.date)),
    db.select().from(inspiredOils),
    db.select(formulaListColumns).from(formulas),
    db.select().from(ingredients),
    db.select().from(accords),
    db.select().from(bottleMoves),
    getSettings(),
  ]);
  return lotsOf({ batches: allBatches, runs, oils, formulas: forms, ingredients: materials, accords: accs, moves, settings });
}

export async function readPerfumes() {
  const db = getDb();
  const [forms, oils] = await Promise.all([db.select(formulaListColumns).from(formulas), db.select().from(inspiredOils)]);
  return perfumesOf({ formulas: forms, oils });
}

/** Newest first. With a customer, only theirs. */
export async function listOrders(only?: { customerId?: string; id?: string }): Promise<OrderRow[]> {
  const db = getDb();
  const [rows, people] = await Promise.all([
    db
      .select({ order: orders, rev: sql<string>`extract(epoch from ${orders.updatedAt})::text` })
      .from(orders)
      .where(and(only?.customerId ? eq(orders.customerId, only.customerId) : undefined, only?.id ? eq(orders.id, only.id) : undefined))
      .orderBy(desc(orders.number)),
    db.select().from(customers),
  ]);
  if (rows.length === 0) return [];
  const items = await db.select().from(orderItems).where(only ? inArray(orderItems.orderId, rows.map((r) => r.order.id)) : undefined).orderBy(asc(orderItems.position));
  const moves = await db.select().from(bottleMoves).where(eq(bottleMoves.reason, "order")).orderBy(asc(bottleMoves.createdAt));
  const who = new Map(people.map((c) => [c.id, c]));
  const of = groupBy(moves, (m) => m.orderItemId);
  const lines = groupBy(items.map((i) => ({ ...i, moves: of.get(i.id) ?? [] })), (i) => i.orderId);
  return rows.map(({ order, rev }) => ({ ...order, rev, customer: who.get(order.customerId ?? "") ?? null, items: lines.get(order.id) ?? [] }));
}
const oneOrder = async (id: string) => (await listOrders({ id }))[0];

export const listCustomers = (): Promise<Customer[]> => getDb().select().from(customers).orderBy(asc(customers.name));
/** Bottles that left without an order. */
export const listOtherMoves = (): Promise<BottleMove[]> => getDb().select().from(bottleMoves).where(isNull(bottleMoves.orderItemId)).orderBy(desc(bottleMoves.date), desc(bottleMoves.createdAt));
export async function listPrices(): Promise<Record<string, number>> {
  return Object.fromEntries((await getDb().select().from(sellingPrices)).map((p) => [p.id, p.priceAed]));
}

const orderOfItem = (itemId: string) => sql`(SELECT i.order_id FROM ${orderItems} AS i WHERE i.id = ${itemId})`;
const touch = (where: SQL | undefined) => getDb().update(orders).set({ updatedAt: sql`clock_timestamp()` }).where(where);

export const MoveInput = z.strictObject({
  /** Made on the screen, so the same record sent again counts once. */
  id: z.uuid(),
  lotKind: z.enum(["batch", "oil_run"]),
  lotId: z.string().min(1).max(100),
  reason: z.enum(["order", "gift", "tester", "damaged", "sold_before"]),
  units: z.number().int().min(1).max(10_000),
  orderItemId: z.uuid().nullable(),
  date: z.iso.date(),
  note: words(500),
}).refine((m) => (m.reason === "order") === (m.orderItemId !== null));

/** Takes bottles out of a lot, at what one costs today. Never more than are left, or than the order's line asks for. */
export async function moveBottles(input: unknown): Promise<Done> {
  const read = MoveInput.safeParse(input);
  if (!read.success) return refuse("Enter a whole number of bottles, 1 or more, and a date.");
  const m = read.data;
  const db = getDb();
  const done = async () => (await db.select({ id: bottleMoves.id }).from(bottleMoves).where(eq(bottleMoves.id, m.id))).length > 0;
  if (await done()) return { ok: true };

  /** Why it cannot be, in words, or null. */
  const problem = async () => {
    const lot = (await readLots()).find((l) => l.kind === m.lotKind && l.id === m.lotId);
    if (!lot) return { lot, error: "This batch no longer exists." };
    if (m.orderItemId) {
      const [row] = await db.select({ orderId: orderItems.orderId }).from(orderItems).where(eq(orderItems.id, m.orderItemId));
      const order = row && (await oneOrder(row.orderId));
      const line = order?.items.find((i) => i.id === m.orderItemId);
      if (!line) return { lot, error: "This line is no longer on the order." };
      if (order.status !== "open") return { lot, error: CLOSED };
      const missing = line.qty - connectedOf(line);
      if (missing <= 0) return { lot, error: "This line already has all its bottles." };
      if (m.units > missing) return { lot, error: `This line needs only ${missing} more.` };
    }
    return { lot, error: m.units > lot.left ? only(lot.left) : null };
  };

  const { lot, error } = await problem();
  if (!lot || error) return refuse(error ?? GONE);
  const row = { ...m, unitCostAed: lot.unitCostAed, unpriced: lot.unpriced };
  const table = lotTable(m.lotKind);
  const lockLot = db.select({ id: table.id }).from(table).where(eq(table.id, m.lotId)).for("update");
  const take = db.insert(bottleMoves).values(row);
  try {
    if (m.orderItemId) {
      const itemId = m.orderItemId;
      await db.batch([
        touch(eq(orders.id, orderOfItem(itemId))),
        lockLot,
        take,
        must(sql`EXISTS (SELECT 1 FROM ${orderItems} AS i JOIN ${orders} AS o ON o.id = i.order_id WHERE i.id = ${itemId} AND o.status = 'open'
          AND i.qty >= (SELECT SUM(m.units) FROM ${bottleMoves} AS m WHERE m.order_item_id = i.id))`),
        lotHolds(m.lotKind, m.lotId),
      ]);
    } else await db.batch([lockLot, take, lotHolds(m.lotKind, m.lotId)]);
  } catch (err) {
    // Sent twice at once: the record's key let only one through.
    if (await done()) return { ok: true };
    if (failedCheck(err)) return refuse((await problem()).error ?? "Something changed meanwhile. Please try again.");
    throw err;
  }
  return { ok: true };
}

/** Puts one record's bottles back. Those of an order only while it is open. */
export async function undoMove(id: string): Promise<Done> {
  const db = getDb();
  const [move] = await db.select().from(bottleMoves).where(eq(bottleMoves.id, String(id)));
  if (!move) return { ok: true };
  if (!move.orderItemId) {
    await db.delete(bottleMoves).where(eq(bottleMoves.id, move.id));
    return { ok: true };
  }
  const order = orderOfItem(move.orderItemId);
  const [, gone] = await db.batch([
    touch(eq(orders.id, order)),
    db
      .delete(bottleMoves)
      .where(and(eq(bottleMoves.id, move.id), sql`EXISTS (SELECT 1 FROM ${orders} AS o WHERE o.id = ${order} AND o.status = 'open')`))
      .returning({ id: bottleMoves.id }),
  ]);
  if (gone.length) return { ok: true };
  const [still] = await db.select({ id: bottleMoves.id }).from(bottleMoves).where(eq(bottleMoves.id, move.id));
  return still ? refuse(CLOSED) : { ok: true };
}

/** Whether an order is what was sent, to the last line. */
const holds = (was: OrderRow, head: Omit<OrderInput, "id" | "rev" | "items">, items: OrderInput["items"]) =>
  Object.entries(head).every(([k, v]) => was[k as keyof typeof head] === v) &&
  was.items.length === items.length &&
  items.every((i, n) => Object.entries(i).every(([k, v]) => was.items[n][k as keyof typeof i] === v));

/** What each batch and bottling run sold and brought back. For the owner only. */
export async function readReturns() {
  const [lots, all] = await Promise.all([readLots(), listOrders()]);
  return lotReturns(lots, all);
}

/** Saves a new order, or an open one again. Bottles that are connected already hold their line. */
export async function writeOrder(input: unknown): Promise<{ ok: true; number: number } | { ok: false; error: string }> {
  const read = OrderInput.safeParse(input);
  if (!read.success) return refuse(read.error.issues.find((i) => i.code === "custom")?.message ?? "Check the date, the bottles and the amounts.");
  const { id, rev, items, ...head } = read.data;
  const db = getDb();
  const was = await oneOrder(id);
  // Sent again after a lost answer: it is in already. A new one that was corrected meanwhile goes over the copy that got in.
  if (was && holds(was, head, items)) return { ok: true, number: was.number };
  if (!was && rev !== null) return refuse(GONE);
  if (was && was.status !== "open") return refuse(CLOSED);

  const names = new Map((await readPerfumes()).map((p) => [`${p.kind}:${p.id}`, p.title]));
  const lines: (typeof orderItems.$inferInsert)[] = [];
  for (const [position, i] of items.entries()) {
    const before = was?.items.find((w) => w.id === i.id);
    const same = before?.perfumeKind === i.perfumeKind && before.perfumeId === i.perfumeId;
    const label = same ? before.label : names.get(`${i.perfumeKind}:${i.perfumeId}`);
    if (!label) return refuse("One of the perfumes no longer exists. Choose another.");
    const connected = before ? connectedOf(before) : 0;
    if (connected && (!same || before!.volumeMl !== i.volumeMl)) return refuse(`${before!.label} has bottles connected. Take them back before you change it.`);
    if (i.qty < connected) return refuse(`${before!.label} has ${connected} bottles connected. Take some back first.`);
    lines.push({ ...i, orderId: id, position, label });
  }
  const dropped = was?.items.find((w) => connectedOf(w) && !items.some((i) => i.id === w.id));
  if (dropped) return refuse(`${dropped.label} has bottles connected. Take them back before you remove it.`);
  if (head.customerId && !(await db.select({ id: customers.id }).from(customers).where(eq(customers.id, head.customerId))).length) return refuse("This customer no longer exists. Choose another.");

  if (was) {
    const kept = lines.map((l) => l.id);
    try {
      await db.batch([
        db.select({ id: orders.id }).from(orders).where(eq(orders.id, id)).for("update"),
        must(sql`EXISTS (SELECT 1 FROM ${orders} AS o WHERE o.id = ${id} AND o.status = 'open' AND extract(epoch from o.updated_at)::text = ${rev ?? was.rev})`),
        db.delete(orderItems).where(and(eq(orderItems.orderId, id), notInArray(orderItems.id, kept))),
        ...lines.map(({ id: key, orderId, ...set }) => db.insert(orderItems).values({ id: key, orderId, ...set }).onConflictDoUpdate({ target: orderItems.id, set, setWhere: eq(orderItems.orderId, id) })),
        db.update(orders).set({ ...head, updatedAt: sql`clock_timestamp()` }).where(eq(orders.id, id)),
      ]);
    } catch (err) {
      if (failedCheck(err)) return refuse("This order was changed while you had it open. Reload to see it, then make your change again.");
      throw err;
    }
    return { ok: true, number: was.number };
  }
  for (let tries = 0; ; tries++) {
    try {
      const [[saved]] = await db.batch([
        db.insert(orders).values({ id, ...head, number: sql`(SELECT COALESCE(MAX(o.number), 0) + 1 FROM ${orders} AS o)` }).returning({ number: orders.number }),
        db.insert(orderItems).values(lines),
      ]);
      return { ok: true, number: saved.number };
    } catch (err) {
      // The same order twice at once, or two new ones that took the same number.
      const there = await oneOrder(id);
      if (there) return { ok: true, number: there.number };
      if (tries >= 2 || !/orders_number/.test(`${err} ${(err as Error).cause ?? ""}`)) throw err;
    }
  }
}

const day = z.iso.date();
const lockOrder = (id: string) => getDb().select({ id: orders.id }).from(orders).where(eq(orders.id, id)).for("update");

/** Hands the order over on a day, once every bottle is connected; null opens it again. */
export async function deliver(id: string, date: string | null): Promise<Done> {
  if (date !== null && !day.safeParse(date).success) return refuse("Enter the day it was delivered.");
  const db = getDb();
  const missing = sql`EXISTS (SELECT 1 FROM ${orderItems} AS i WHERE i.order_id = ${id} AND i.qty > (SELECT COALESCE(SUM(m.units), 0) FROM ${bottleMoves} AS m WHERE m.order_item_id = i.id))`;
  const set = { status: date ? ("delivered" as const) : ("open" as const), deliveredOn: date, updatedAt: sql`clock_timestamp()` };
  const [, saved] = await db.batch([
    lockOrder(id),
    db.update(orders).set(set).where(and(eq(orders.id, id), inArray(orders.status, ["open", "delivered"]), date ? sql`NOT ${missing}` : undefined)).returning({ id: orders.id }),
  ]);
  if (saved.length) return { ok: true };
  const order = await oneOrder(id);
  if (!order) return refuse(GONE);
  if (order.status === "cancelled") return refuse("This order was cancelled.");
  const more = order.items.reduce((sum, i) => sum + Math.max(0, i.qty - connectedOf(i)), 0);
  return refuse(`Connect ${more} more ${more === 1 ? "bottle" : "bottles"} first.`);
}

export async function pay(id: string, paid: { date: string; method: string } | null): Promise<Done> {
  const read = z.strictObject({ date: day, method: z.string().trim().min(1).max(60) }).nullable().safeParse(paid);
  if (!read.success) return refuse("Enter the day and how it was paid.");
  const saved = await getDb()
    .update(orders)
    .set({ paidOn: read.data?.date ?? null, paymentMethod: read.data?.method ?? null, updatedAt: sql`clock_timestamp()` })
    .where(and(eq(orders.id, id), or(eq(orders.status, "open"), eq(orders.status, "delivered"))))
    .returning({ id: orders.id });
  if (saved.length) return { ok: true };
  return refuse((await oneOrder(id)) ? "This order was cancelled." : GONE);
}

/** Puts every bottle back and keeps the order. For one that was paid, the day the money went back can be given now or later. */
export async function cancel(id: string, refundedOn: string | null): Promise<Done> {
  if (refundedOn !== null && !day.safeParse(refundedOn).success) return refuse("Enter the day the money was returned.");
  const db = getDb();
  const [, , saved] = await db.batch([
    lockOrder(id),
    db.delete(bottleMoves).where(inArray(bottleMoves.orderItemId, db.select({ id: orderItems.id }).from(orderItems).where(eq(orderItems.orderId, id)))),
    db
      .update(orders)
      .set({ status: "cancelled", deliveredOn: null, refundedOn: sql`CASE WHEN ${orders.paidOn} IS NULL THEN NULL ELSE COALESCE(${refundedOn}::text, ${orders.refundedOn}) END`, updatedAt: sql`clock_timestamp()` })
      .where(eq(orders.id, id))
      .returning({ id: orders.id }),
  ]);
  return saved.length ? { ok: true } : refuse(GONE);
}

const CustomerInput = z.strictObject({ id: z.uuid(), name: z.string().trim().min(1).max(200), phone: words(60), email: words(200), address: words(500), notes: words(2000) });
export async function writeCustomer(input: unknown): Promise<{ ok: true; id: string } | { ok: false; error: string }> {
  const read = CustomerInput.safeParse(input);
  if (!read.success) return refuse("Enter a name. The other boxes may be empty.");
  const { id, ...set } = read.data;
  await getDb().insert(customers).values({ id, ...set }).onConflictDoUpdate({ target: customers.id, set });
  return { ok: true, id };
}
/** Erases who they are. Their orders stay, without a name. */
export async function eraseCustomer(id: string): Promise<Done> {
  await getDb().delete(customers).where(eq(customers.id, String(id)));
  return { ok: true };
}

const PriceInput = z.strictObject({ kind: z.enum(["formula", "oil"]), id: z.string().min(1).max(100), volumeMl: z.number().positive().max(100_000), priceAed: z.number().positive().max(100_000_000).nullable() });
export async function writePrice(input: unknown): Promise<Done> {
  const read = PriceInput.safeParse(input);
  if (!read.success) return refuse("Enter a size and a price above 0.");
  const { kind, id, volumeMl, priceAed } = read.data;
  const key = priceId(kind, id, volumeMl);
  const db = getDb();
  if (priceAed === null) await db.delete(sellingPrices).where(eq(sellingPrices.id, key));
  else await db.insert(sellingPrices).values({ id: key, priceAed }).onConflictDoUpdate({ target: sellingPrices.id, set: { priceAed, updatedAt: new Date() } });
  return { ok: true };
}
