import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { neonConfig } from "@neondatabase/serverless";
import type { Movement } from "../src/lib/stock";

/** Stands in for the database: holds stock, stops it at zero like the real update, keeps what was written. */
const stock: Record<string, number> = { rose: 2, musk: 10 };
const logged: unknown[][] = [];
let onBatch: Movement[] = [];
const sent: { query: string; params: unknown[] }[] = [];

neonConfig.fetchFunction = async (_url: string, init: { body: string }) => {
  const { query, params } = JSON.parse(init.body) as { query: string; params: string[] };
  sent.push({ query, params });
  let rows: unknown[][] = [];
  if (/UPDATE "ingredients"/.test(query)) {
    for (let i = 0; i < params.length; i += 2) {
      const [id, before] = [params[i], stock[params[i]]];
      if (before === undefined) continue; // a material that no longer exists
      stock[id] = Math.max(0, before + Number(params[i + 1]));
      rows.push([id, stock[id], stock[id] - before]);
    }
  } else if (/insert into "stock_transactions"/.test(query)) logged.push(params);
  else if (/update "batches"/.test(query)) onBatch = JSON.parse(params[0]);
  else rows = [];
  const fields = ["id", "stock_g", "moved"].map((name, i) => ({ name, dataTypeID: i ? 701 : 25 }));
  return new Response(JSON.stringify({ fields, rows, command: "UPDATE", rowCount: rows.length }));
};

test("a batch that ran stock out gives back only what it took", async () => {
  process.env.DATABASE_URL = "postgresql://u:p@db.test/x";
  const { applyStockMovements, drawBatch } = await import("../src/lib/stock");

  await drawBatch("b1", [{ ingredientId: "rose", grams: 5, cost: 50 }, { ingredientId: "musk", grams: 4 }, { ingredientId: "gone", grams: 1 }], "draw");
  assert.deepEqual(stock, { rose: 0, musk: 6 });
  assert.deepEqual(onBatch, [
    { ingredientId: "rose", grams: 5, cost: 50, takenG: 2 },
    { ingredientId: "musk", grams: 4, takenG: 4 },
    { ingredientId: "gone", grams: 1, takenG: 0 },
  ], "the batch keeps what it used, for its cost, beside what stock gave");
  assert.ok(logged[0].some((p) => Number(p) === -2) && !logged[0].some((p) => Number(p) === -5), "the ledger records what moved");

  await applyStockMovements(onBatch, 1);
  assert.deepEqual(stock, { rose: 2, musk: 10 }, "back to where it started, not 5 g of rose");

  // Batches recorded before takenG existed still give back their grams.
  await applyStockMovements([{ ingredientId: "musk", grams: 3 }], 1);
  assert.equal(stock.musk, 13);
});

test("deleting a formula leaves stock alone, so restoring it or deleting its batch cannot count twice", () => {
  const actions = fs.readFileSync(path.join(__dirname, "..", "src", "app", "actions", "index.ts"), "utf8");
  const body = actions.split("export async function deleteFormula(")[1].split("export async function")[0];
  assert.ok(body.includes("deletedAt: new Date()"));
  assert.ok(!body.includes("applyStockMovements"));
});
