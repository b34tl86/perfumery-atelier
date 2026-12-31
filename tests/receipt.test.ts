import assert from "node:assert/strict";
import test from "node:test";
import type { OrderFull } from "../src/lib/orders";
import { receiptHtml } from "../src/lib/receipt";

const at = new Date("2026-12-30T00:00:00Z");
const move = { id: "m", lotKind: "batch" as const, lotId: "b", reason: "order" as const, units: 2, orderItemId: "i", unitCostAed: 61.25, unpriced: 0, date: "2026-12-30", note: "LOT-1001", createdAt: at };
const order = (over: Partial<OrderFull> = {}): OrderFull => ({
  id: "o", number: 7, date: "2026-12-30", customerId: "c", channel: "instagram", status: "delivered", deliveredOn: "2026-12-31", paidOn: "2026-12-30", paymentMethod: "Cash", refundedOn: null,
  discountAed: 50, shippingAed: 20, vatAed: 0, notes: "Ring first", createdAt: at, updatedAt: at,
  customer: { id: "c", name: "Noura", phone: "050", email: null, address: null, notes: "Prefers rose", createdAt: at },
  items: [{ id: "i", orderId: "o", position: 0, perfumeKind: "formula", perfumeId: "f", label: "Fougère Study", volumeMl: 50, qty: 2, unitPriceAed: 250, moves: [move] }],
  ...over,
});
const house = { name: "Test House" };

test("a receipt lists the lines, discount, delivery and total, and says Paid or Not paid", () => {
  const html = receiptHtml(order(), house);
  for (const part of ["Test House", "#0007", "30 December 2026", "Noura", "Fougère Study, 50 ml", "AED 250.00", "AED 500.00", "Discount", "AED 50.00", "Delivery", "AED 20.00", "AED 470.00", "Paid"]) assert.ok(html.includes(part), part);
  assert.doesNotMatch(html, /Not paid/);
  assert.match(receiptHtml(order({ paidOn: null, paymentMethod: null }), house), /Not paid/);
  const plain = receiptHtml(order({ discountAed: 0, shippingAed: 0, customer: null }), house);
  assert.doesNotMatch(plain, /Discount|Delivery/);
});

test("a cancelled order's receipt says so", () => {
  assert.match(receiptHtml(order({ status: "cancelled", refundedOn: "2026-12-31" }), house), /Cancelled/);
});

test("a receipt has no VAT line while VAT is 0, and one when it is not", () => {
  assert.doesNotMatch(receiptHtml(order(), house), /VAT/);
  assert.match(receiptHtml(order({ vatAed: 23.5 }), house), /VAT[\s\S]*AED 23\.50/);
});

test("a receipt never shows cost, profit, a batch code or a private note", () => {
  assert.doesNotMatch(receiptHtml(order(), house), /61\.25|122\.50|cost|profit|LOT-1001|Ring first|Prefers rose/i);
});

test("a name with <script> is written as text", () => {
  const bad = "<script>alert(1)</script>";
  const o = order();
  const html = receiptHtml({ ...o, customer: { ...o.customer!, name: bad }, items: [{ ...o.items[0], label: bad }] }, { name: bad, logoUrl: 'x" onerror="alert(1)' });
  assert.ok(!html.includes(bad));
  assert.ok(!html.includes('x" onerror'));
});
