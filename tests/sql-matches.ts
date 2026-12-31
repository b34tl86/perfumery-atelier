import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { getTableName } from "drizzle-orm";
import { getTableConfig, type PgTable } from "drizzle-orm/pg-core";

/* The live database gets its tables from the script, not from the schema, so the two must say the same. */
export const sqlFile = (name: string) => fs.readFileSync(path.join(__dirname, "..", "scripts", name), "utf8").replace(/^--.*$/gm, "");
export const flat = (s: string) => s.replace(/\s+/g, " ");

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
