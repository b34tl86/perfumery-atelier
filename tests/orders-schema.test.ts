import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { getTableName } from "drizzle-orm";
import { getTableConfig, type PgTable } from "drizzle-orm/pg-core";
import * as schema from "../src/db/schema";

/* The live database gets its tables from the script, not from the schema, so the two must say the same. */
const sqlFile = (name: string) => fs.readFileSync(path.join(__dirname, "..", "scripts", name), "utf8").replace(/^--.*$/gm, "");
const flat = (s: string) => s.replace(/\s+/g, " ");

export function matches(file: string, tables: PgTable[]) {
  const text = sqlFile(file);
  for (const s of text.split(";").map((s) => s.trim()).filter(Boolean)) assert.match(s, /^CREATE (TABLE|INDEX) IF NOT EXISTS /, "only adds, and can be run twice");
  for (const table of tables) {
    const name = getTableName(table);
    const body = flat(text).match(new RegExp(`CREATE TABLE IF NOT EXISTS "${name}" \\((.*?)\\);`))?.[1] ?? "";
    const { columns, indexes } = getTableConfig(table);
    for (const c of columns) {
      const line = body.match(new RegExp(`"${c.name}" (.*?)(?:, "|$)`))?.[1] ?? "";
      assert.ok(line.startsWith(c.getSQLType()), `${name}.${c.name} is ${c.getSQLType()}: "${line}"`);
      assert.equal(/NOT NULL/.test(line), c.notNull, `${name}.${c.name} may ${c.notNull ? "not " : ""}be empty`);
      assert.equal(/DEFAULT/.test(line), c.hasDefault, `${name}.${c.name} default`);
      assert.equal(/UNIQUE/.test(line), c.isUnique, `${name}.${c.name} unique`);
    }
    assert.equal(body.split(/, "/).length, columns.length, `${name} has no other column`);
    for (const i of indexes) assert.ok(text.includes(`"${i.config.name}"`), `${i.config.name}`);
  }
}

test("the script makes the same tables for orders as the schema", () => {
  matches("add-orders.sql", [schema.customers, schema.orders, schema.orderItems, schema.bottleMoves, schema.sellingPrices]);
});

test("a customer can go without their orders, and an order takes its lines and bottle records along", () => {
  const text = flat(sqlFile("add-orders.sql"));
  assert.match(text, /"customer_id" text REFERENCES "customers"\("id"\) ON DELETE SET NULL/);
  assert.match(text, /"order_id" text NOT NULL REFERENCES "orders"\("id"\) ON DELETE CASCADE/);
  assert.match(text, /"order_item_id" text REFERENCES "order_items"\("id"\) ON DELETE CASCADE/);
});
