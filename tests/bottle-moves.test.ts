import assert from "node:assert/strict";
import test, { beforeEach } from "node:test";
import { DAY, db, FORMULA, id, reset, sent } from "./order-stand-in";
import { moveBottles, readLots, undoMove } from "../src/lib/orderStore";

beforeEach(reset);
const gift = (over = {}) => ({ id: id(4), lotKind: "batch", lotId: "b1", reason: "gift", units: 1, orderItemId: null, date: DAY, note: null, ...over });
const forOrder = (over = {}) => gift({ reason: "order", orderItemId: id(1), ...over });
const left = (units: number, over = {}) => ({ id: id(6), lot_kind: "batch", lot_id: "b1", reason: "gift", units, order_item_id: null, unit_cost_aed: 10, unpriced: 0, date: DAY, note: null, ...over });
const openOrder = (status = "open", qty = 2) => {
  db.orders = [{ id: id(9), number: 1, date: DAY, customer_id: null, channel: "direct", status, discount_aed: 0, shipping_aed: 0, vat_aed: 0, rev: "1" }];
  db.order_items = [{ id: id(1), order_id: id(9), position: 0, perfume_kind: "formula", perfume_id: FORMULA, label: "Amber Night", volume_ml: 50, qty, unit_price_aed: 250 }];
};
const refused = (res: { ok: boolean; error?: string }, words: string) => assert.deepEqual(res, { ok: false, error: words });

test("more bottles than are left are refused and nothing is written", async () => {
  db.bottle_moves = [left(1)];
  refused(await moveBottles(gift({ units: 3 })), "Only 2 bottles are left in this batch.");
  refused(await moveBottles(gift({ units: 0 })), "Enter a whole number of bottles, 1 or more, and a date.");
  assert.equal(sent.all.length, 0);
});

test("a bottle taken by somebody else meanwhile is found out", async () => {
  sent.failures = ["division by zero"];
  sent.meanwhile = () => (db.bottle_moves = [left(3)]);
  refused(await moveBottles(gift()), "Only 0 bottles are left in this batch.");
});

test("the lot is locked before it is counted", async () => {
  assert.deepEqual(await moveBottles(gift()), { ok: true });
  const [lock, take, count] = sent.batches[0].map((s) => s.query);
  assert.match(lock, /^select .* from "batches" .* for update$/);
  assert.match(take, /^insert into "bottle_moves"/);
  assert.match(count, /^SELECT 1 \/ \(CASE WHEN [\s\S]*l\.units >= [\s\S]*SUM\(m\.units\)/);
});

test("the same record sent twice counts once", async () => {
  db.bottle_moves = [left(3, { id: id(4) })];
  assert.deepEqual(await moveBottles(gift()), { ok: true });
  assert.equal(sent.all.length, 0);
  db.bottle_moves = [];
  sent.failures = ['duplicate key value violates unique constraint "bottle_moves_pkey"'];
  sent.meanwhile = () => (db.bottle_moves = [left(1, { id: id(4) })]);
  assert.deepEqual(await moveBottles(gift()), { ok: true }, "both at once");
});

test("the cost is frozen on the record when the bottle leaves", async () => {
  const cost = (await readLots())[0].unitCostAed;
  assert.ok(cost > 0);
  await moveBottles(gift());
  assert.ok(sent.all[0].params.map(Number).includes(cost));
});

test("a line never gets more bottles than were ordered", async () => {
  openOrder();
  refused(await moveBottles(forOrder({ units: 3 })), "This line needs only 2 more.");
  db.bottle_moves = [left(2, { reason: "order", order_item_id: id(1) })];
  refused(await moveBottles(forOrder()), "This line already has all its bottles.");
  db.bottle_moves = [];
  assert.deepEqual(await moveBottles(forOrder()), { ok: true });
  const queries = sent.batches[0].map((s) => s.query);
  assert.match(queries[0], /^update "orders" set "updated_at"/, "the order is held first");
  assert.match(queries[3], /o\.status = 'open'[\s\S]*i\.qty >= /);
});

test("a bottle on a delivered order cannot be taken back by itself", async () => {
  openOrder("delivered");
  db.bottle_moves = [left(1, { reason: "order", order_item_id: id(1) })];
  refused(await undoMove(id(6)), "This order is no longer open.");
  assert.match(sent.batches[0][1].query, /^delete from "bottle_moves" [\s\S]*o\.status = 'open'/);
  refused(await moveBottles(forOrder()), "This order is no longer open.");
});
