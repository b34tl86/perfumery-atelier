// Read-only. Prints row counts and a content checksum for the tables that hold
// the bench's work, so a change can be proven not to have altered them.
// With --export <dir> it also writes each table to a JSON file.
//   node --env-file=.env.local scripts/data-fingerprint.mjs [--export .backup/2026-10-08]
import { neon } from "@neondatabase/serverless";
import { mkdirSync, writeFileSync } from "node:fs";

const TABLES = ["formulas", "accords", "ingredients", "batches", "evaluations", "accord_evaluations", "inspired_oils", "stock_transactions"];
const sql = neon(process.env.DATABASE_URL);
const at = process.argv.indexOf("--export");
const dir = at > -1 ? process.argv[at + 1] : null;
if (dir) mkdirSync(dir, { recursive: true });

for (const table of TABLES) {
  const [row] = await sql.query(
    `select count(*)::int as rows, coalesce(md5(string_agg(md5(t::text), '' order by t.id)), '-') as checksum from "${table}" t`,
  );
  console.log(`${table.padEnd(20)} ${String(row.rows).padStart(6)} rows  ${row.checksum}`);
  if (dir) writeFileSync(`${dir}/${table}.json`, JSON.stringify(await sql.query(`select * from "${table}" order by id`), null, 1));
}
