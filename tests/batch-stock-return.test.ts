import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { neonConfig } from "@neondatabase/serverless";
import type { Movement } from "../src/lib/stock";

/** Stands in for the database: holds stock and stops it at zero like the real update. */
const stock: Record<string, number> = { rose: 2, musk: 10 };
const sent: string[] = [];

neonConfig.fetchFunction = async (_url: string, init: { body: string }) => {
  const { queries } = JSON.parse(init.body) as { queries: { query: string; params: string[] }[] };
  const results = queries.map(({ query, params }) => {
    sent.push(query);
    if (/UPDATE "ingredients"/.test(query)) {
      for (let i = 0; i < params.length; i += 2) if (params[i] in stock) stock[params[i]] = Math.max(0, stock[params[i]] + Number(params[i + 1]));
    }
    return { fields: [], rows: [], command: "UPDATE", rowCount: 0 };
  });
  return new Response(JSON.stringify({ results }));
};

// What the batch keeps as takenG is checked through the actions, in batch-stock-atomic.test.ts.
test("a batch that ran stock out gives back only what it took", async () => {
  process.env.DATABASE_URL = "postgresql://u:p@db.test/x";
  const { getDb } = await import("../src/db");
  const { batchDraw, stockMoves } = await import("../src/lib/stock");
  const send = ([first, ...rest]: ReturnType<typeof stockMoves>) => getDb().batch([first, ...rest]);
  const used: Movement[] = [{ ingredientId: "rose", grams: 5, cost: 50 }, { ingredientId: "musk", grams: 4 }, { ingredientId: "gone", grams: 1 }];

  await send(batchDraw("b1", used, "draw"));
  assert.deepEqual(stock, { rose: 0, musk: 6 });
  assert.match(sent[0], /RETURNING[^)]*AS moved[\s\S]*INSERT INTO "stock_transactions"[\s\S]*moved, stock_g,[\s\S]*FROM moved/, "the ledger records what moved, in the same statement");
  assert.match(sent[1], /UPDATE "batches"[\s\S]*'takenG'[\s\S]*"stock_transactions"/, "and the batch keeps what the ledger says, in the same transaction");

  await send(stockMoves(used.map((m, i) => ({ ...m, takenG: [2, 4, 0][i] })), 1));
  assert.deepEqual(stock, { rose: 2, musk: 10 }, "back to where it started, not 5 g of rose");

  // Batches recorded before takenG existed still give back their grams.
  await send(stockMoves([{ ingredientId: "musk", grams: 3 }], 1));
  assert.equal(stock.musk, 13);
});

test("deleting a formula leaves stock alone, so restoring it or deleting its batch cannot count twice", () => {
  const actions = fs.readFileSync(path.join(__dirname, "..", "src", "app", "actions", "index.ts"), "utf8");
  const body = actions.split("export async function deleteFormula(")[1].split("export async function")[0];
  assert.ok(body.includes("deletedAt: new Date()"));
  assert.ok(!/stockMoves|returnBatch|removeBatch/.test(body));
});
