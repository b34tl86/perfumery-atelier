import assert from "node:assert/strict";
import test from "node:test";
import * as schema from "../src/db/schema";
import { flat, matches, sqlFile } from "./sql-matches";

test("the script makes the same tables for orders as the schema", () => {
  matches("add-orders.sql", [schema.customers, schema.orders, schema.orderItems, schema.bottleMoves, schema.sellingPrices]);
});

test("a customer can go without their orders, and an order takes its lines and bottle records along", () => {
  const text = flat(sqlFile("add-orders.sql"));
  assert.match(text, /"customer_id" text REFERENCES "customers"\("id"\) ON DELETE SET NULL/);
  assert.match(text, /"order_id" text NOT NULL REFERENCES "orders"\("id"\) ON DELETE CASCADE/);
  assert.match(text, /"order_item_id" text REFERENCES "order_items"\("id"\) ON DELETE CASCADE/);
});
