import assert from "node:assert/strict";
import test, { beforeEach } from "node:test";
import { DAY, db, FORMULA, id, reset, sent } from "./order-stand-in";
import { cancel, deliver, eraseCustomer, listOrders, pay, writeCustomer, writeOrder, writePrice } from "../src/lib/orderStore";

beforeEach(reset);
const line = (over = {}) => ({ id: id(1), perfumeKind: "formula", perfumeId: FORMULA, volumeMl: 50, qty: 2, unitPriceAed: 250, ...over });
const order = (over = {}) => ({ id: id(9), rev: null as string | null, date: DAY, customerId: null as string | null, channel: "direct", discountAed: 0, shippingAed: 0, notes: null, items: [line()], ...over });
const bottles = (units: number) => ({ id: id(5), lot_kind: "batch", lot_id: "b1", reason: "order", units, order_item_id: id(1), unit_cost_aed: 40, unpriced: 0, date: DAY, note: null });
const refused = (res: { ok: boolean; error?: string }, words: RegExp) => {
  assert.equal(res.ok, false);
  assert.match(res.error!, words);
};
/** An order in the database already, with some bottles connected. */
const saved = (connected = 0, over = {}) => {
  db.orders = [{ id: id(9), number: 7, date: DAY, customer_id: null, channel: "direct", status: "open", discount_aed: 0, shipping_aed: 0, vat_aed: 0, rev: "100.5", ...over }];
  db.order_items = [{ id: id(1), order_id: id(9), position: 0, perfume_kind: "formula", perfume_id: FORMULA, label: "Amber Night", volume_ml: 50, qty: 2, unit_price_aed: 250 }];
  db.bottle_moves = connected ? [bottles(connected)] : [];
};

test("an order is saved with no bottles, under the next number", async () => {
  sent.answers = [[/^insert into "orders"/, [["8"]]]];
  assert.deepEqual(await writeOrder(order()), { ok: true, number: 8 });
  const [batch] = sent.batches;
  assert.match(batch[0].query, /MAX\(o\.number\), 0\) \+ 1/);
  assert.match(batch[1].query, /^insert into "order_items"/);
  assert.ok(batch[1].params.includes("Amber Night"), "the name is the server's, not the screen's");
  assert.ok(!batch.some((s) => /bottle_moves/.test(s.query)));
});

test("the same order sent twice is one order", async () => {
  saved();
  assert.deepEqual(await writeOrder(order()), { ok: true, number: 7 });
  assert.equal(sent.batches.length, 0);
});

test("a new order corrected after a lost answer keeps the correction", async () => {
  saved();
  assert.deepEqual(await writeOrder(order({ notes: "Ring twice" })), { ok: true, number: 7 });
  const [batch] = sent.batches;
  assert.ok(batch.some((s) => /^update "orders"/.test(s.query) && s.params.includes("Ring twice")));
  assert.equal(batch[1].params[1], "100.5", "over the copy that was saved, not a newer one");
});

test("an edit that is in already is not refused when it is sent again", async () => {
  saved(0, { notes: "Ring twice" });
  assert.deepEqual(await writeOrder(order({ rev: "99", notes: "Ring twice" })), { ok: true, number: 7 });
  assert.equal(sent.batches.length, 0);
});

test("a number taken meanwhile is tried again", async () => {
  sent.failures = ['duplicate key value violates unique constraint "orders_number_unique"'];
  sent.answers = [[/^insert into "orders"/, [["9"]]]];
  assert.deepEqual(await writeOrder(order()), { ok: true, number: 9 });
  assert.equal(sent.batches.length, 2);
});

test("an older copy cannot replace a newer one", async () => {
  saved();
  sent.failures = ["division by zero"];
  refused(await writeOrder(order({ rev: "99", notes: "Mine" })), /changed while you had it open/);
  const [lock, check, ...writes] = sent.batches[0];
  assert.match(lock.query, /for update$/);
  assert.match(check.query, /updated_at.*= \$2/);
  assert.equal(check.params[1], "99");
  assert.ok(writes.length >= 3 && !writes.some((s) => /CASE WHEN/.test(s.query)), "checked before anything is written");
});

test("an order that is not open cannot be edited", async () => {
  for (const status of ["delivered", "cancelled"]) {
    saved(0, { status });
    refused(await writeOrder(order({ rev: "100.5", notes: "Mine" })), /no longer open/);
  }
});

test("a line with bottles cannot be removed, changed or go below them", async () => {
  saved(2);
  const edit = (items: object[]) => writeOrder(order({ rev: "100.5", items }));
  refused(await edit([line({ qty: 1 })]), /has 2 bottles connected/);
  refused(await edit([line({ volumeMl: 30 })]), /before you change it/);
  refused(await edit([line({ id: id(2) })]), /before you remove it/);
  assert.equal(sent.batches.length, 0);
  assert.ok((await edit([line({ unitPriceAed: 300 })])).ok, "its price may change");
});

test("wrong amounts are refused before the database is asked", async () => {
  refused(await writeOrder(order({ discountAed: 501 })), /discount is more/);
  refused(await writeOrder(order({ items: [line(), line()] })), /same line/);
  refused(await writeOrder(order({ items: [line({ qty: 1.5 })] })), /Check the date/);
  assert.equal(sent.all.length, 0);
});

test("delivery is refused while a bottle is missing", async () => {
  saved();
  refused(await deliver(id(9), DAY), /^Connect 2 more bottles first\.$/);
  const [lock, write] = sent.batches[0];
  assert.match(lock.query, /for update$/);
  assert.match(write.query, /NOT EXISTS [\s\S]*i\.qty > /, "the database counts again");
});

test("a delivered order can be opened again without counting bottles", async () => {
  saved(2, { status: "delivered", delivered_on: DAY });
  sent.answers = [[/^update "orders"/, [[id(9)]]]];
  assert.deepEqual(await deliver(id(9), null), { ok: true });
  assert.doesNotMatch(sent.batches[0][1].query, /bottle_moves/);
});

test("cancelling removes every bottle record and keeps the order", async () => {
  saved(2);
  sent.answers = [[/^update "orders"/, [[id(9)]]]];
  assert.deepEqual(await cancel(id(9), null), { ok: true });
  const [lock, bottlesBack, close] = sent.batches[0];
  assert.match(lock.query, /for update$/);
  assert.match(bottlesBack.query, /^delete from "bottle_moves"/);
  assert.ok(close.params.includes("cancelled"));
  assert.ok(!sent.all.some((s) => /^delete from "orders"/.test(s.query)));
});

test("a refund date is kept only for an order that was paid", async () => {
  saved();
  sent.answers = [[/^update "orders"/, [[id(9)]]]];
  await cancel(id(9), DAY);
  assert.match(sent.batches[0][2].query, /CASE WHEN "orders"\."paid_on" IS NULL THEN NULL/);
});

test("a cancelled order cannot be marked paid, and a payment needs its day", async () => {
  saved(0, { status: "cancelled" });
  refused(await pay(id(9), { date: DAY, method: "Cash" }), /cancelled/);
  refused(await pay(id(9), { date: "", method: "Cash" }), /Enter the day/);
});

test("deleting a customer leaves their orders without a name", async () => {
  saved(0, { customer_id: "gone" });
  await eraseCustomer("c1");
  assert.deepEqual(sent.all.map((s) => s.query.slice(0, 23)), ['delete from "customers"']);
  assert.equal((await listOrders())[0].customer, null);
  refused(await writeCustomer({ id: id(3), name: " ", phone: null, email: null, address: null, notes: null }), /Enter a name/);
});

test("a new price does not change an order already saved", async () => {
  assert.deepEqual(await writePrice({ kind: "formula", id: FORMULA, volumeMl: 50, priceAed: 300 }), { ok: true });
  assert.equal(sent.all.length, 1);
  assert.match(sent.all[0].query, /^insert into "selling_prices"/);
  refused(await writePrice({ kind: "formula", id: FORMULA, volumeMl: 50, priceAed: 0 }), /above 0/);
});
