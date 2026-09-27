/**
 * One-off: restates every stored price from per kilogram to per gram, and adds
 * the maker column.
 *
 * Columns are renamed in place and values divided — nothing is dropped, so no
 * data is at risk. It is idempotent: once price_per_kg is gone the conversion
 * is skipped rather than run twice, because dividing twice would be silent and
 * would corrupt every cost in the bench.
 *
 *   npx dotenv -e .env.local -- node scripts/to-per-gram.mjs
 */
import { neon } from "@neondatabase/serverless";

const sql = neon(process.env.DATABASE_URL);

const has = async (table, column) => {
  const rows = await sql`
    SELECT 1 FROM information_schema.columns
     WHERE table_name = ${table} AND column_name = ${column}`;
  return rows.length > 0;
};

// Additive and safe to repeat, so it runs before the guard below.
await sql`ALTER TABLE ingredients ADD COLUMN IF NOT EXISTS maker text`;

if (!(await has("ingredients", "price_per_kg"))) {
  console.log("Prices are already per gram — nothing to convert.");
  process.exit(0);
}

await sql`ALTER TABLE ingredients RENAME COLUMN price_per_kg TO price_per_g`;
await sql`UPDATE ingredients SET price_per_g = price_per_g / 1000`;
await sql`UPDATE ingredients SET price_original = price_original / 1000 WHERE price_original IS NOT NULL`;

// Supplier offers live in JSON, so they are rewritten row by row.
const rows = await sql`SELECT id, suppliers FROM ingredients`;
let offers = 0;
for (const row of rows) {
  const list = Array.isArray(row.suppliers) ? row.suppliers : [];
  if (list.length === 0) continue;
  const next = list.map((o) => {
    const { pricePerKg, ...rest } = o;
    offers++;
    return {
      ...rest,
      pricePerG: (pricePerKg ?? o.pricePerG ?? 0) / 1000,
      ...(o.sourceAmount != null ? { sourceAmount: o.sourceAmount / 1000 } : {}),
    };
  });
  await sql`UPDATE ingredients SET suppliers = ${JSON.stringify(next)}::jsonb WHERE id = ${row.id}`;
}

await sql`ALTER TABLE settings RENAME COLUMN alcohol_price_per_kg TO alcohol_price_per_g`;
await sql`UPDATE settings SET alcohol_price_per_g = alcohol_price_per_g / 1000`;
await sql`ALTER TABLE settings ALTER COLUMN alcohol_price_per_g SET DEFAULT 0.012`;

const [c] = await sql`
  SELECT count(*)::int AS n, round(avg(price_per_g)::numeric, 4) AS avg FROM ingredients`;
console.log(`Converted ${c.n} materials (mean ${c.avg} AED/g) and ${offers} supplier offers.`);
