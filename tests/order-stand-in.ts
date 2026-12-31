import { neonConfig } from "@neondatabase/serverless";

/**
 * Stands in for the database in the order tests. It answers reads from the rows
 * below and writes down what it is sent; it does not carry writes out. So these
 * tests hold what is asked of the database and in what order, not what Postgres
 * makes of it. Import it before the code under test.
 */
process.env.DATABASE_URL = "postgresql://u:p@db.test/x";
const stub = (name: string, exports: object) => {
  const file = require.resolve(name);
  require.cache[file] = { id: file, filename: file, loaded: true, exports } as NodeJS.Module;
};
stub("server-only", {});
stub("next/cache", { revalidatePath: () => {}, unstable_cache: (fn: unknown) => fn });

type Statement = { query: string; params: string[] };
type Row = Record<string, unknown>;
export const DAY = "2026-12-31";
export const FORMULA = "f1";
export const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

export const db: Record<string, Row[]> = {};
export const sent = {
  /** Every write, and every request of several statements. */
  all: [] as Statement[],
  batches: [] as Statement[][],
  /** What the database says to the next requests of several statements, instead of doing them. */
  failures: [] as string[],
  /** Runs just before such a refusal: what somebody else did meanwhile. */
  meanwhile: () => {},
  /** Rows a write hands back. */
  answers: [] as [RegExp, string[][]][],
};
export function reset() {
  for (const k of Object.keys(db)) delete db[k];
  const day = "2026-12-01 00:00:00+00";
  db.formulas = [{ id: FORMULA, name: "Amber Night", components: [], created_at: day, updated_at: day }];
  db.batches = [{ id: "b1", formula_id: FORMULA, code: "LOT-1", date: "2026-12-01", units: 3, volume_ml: 50, packaging_cost: 30, deductions: [], created_at: day }];
  Object.assign(sent, { all: [], batches: [], failures: [], meanwhile: () => {}, answers: [] });
}

const text = (v: unknown) => (v == null ? null : typeof v === "object" ? JSON.stringify(v) : typeof v === "boolean" ? (v ? "t" : "f") : String(v));

function read({ query: whole, params }: Statement): (string | null)[][] {
  // The version of a row is worked out in the query; here it is the row's "rev".
  const query = whole.replace(/(concat_ws|extract)\(.*\)(::text)?(?= from "\w+")/, '"rev"');
  const [, columns, table] = /^select ([\s\S]*?) from "(\w+)"/.exec(query)!;
  const names = columns.split(", ").map((c) => /"(\w+)"$/.exec(c)![1]);
  const where = query.split(" where ")[1]?.split(" order by ")[0] ?? "";
  const is = [...where.matchAll(/"(\w+)" = \$(\d+)/g)];
  const among = /"(\w+)" in \(([^)]*)\)/.exec(where);
  return (db[table] ?? [])
    .filter((r) => is.every(([, c, n]) => String(r[c]) === String(params[Number(n) - 1])))
    .filter((r) => !among || among[2].split(", ").some((p) => String(r[among[1]]) === String(params[Number(p.slice(1)) - 1])))
    .map((r) => names.map((n) => text(r[n])));
}
function answer(s: Statement) {
  const write = !/^select/i.test(s.query);
  if (write) sent.all.push(s);
  const rows = write || /^SELECT 1 \//.test(s.query) ? (sent.answers.find(([re]) => re.test(s.query))?.[1] ?? []) : read(s);
  return { fields: (rows[0] ?? []).map((_, i) => ({ name: `c${i}`, dataTypeID: 25 })), rows, command: "", rowCount: rows.length };
}

neonConfig.fetchFunction = async (_url: string, init: { body: string }) => {
  const body = JSON.parse(init.body) as Statement & { queries?: Statement[] };
  if (!body.queries) return new Response(JSON.stringify(answer(body)));
  sent.batches.push(body.queries);
  const message = sent.failures.shift();
  if (message) {
    sent.meanwhile();
    return new Response(JSON.stringify({ message }), { status: 400 });
  }
  return new Response(JSON.stringify({ results: body.queries.map(answer) }));
};
