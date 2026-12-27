import assert from "node:assert/strict";
import test from "node:test";
import { neonConfig } from "@neondatabase/serverless";
import { analyseFormula, stockDraw } from "../src/lib/calc";
import { splitDraw } from "../src/lib/dilutionBottles";
import type { Component, Ingredient } from "../src/db/schema";

const bottle = (ingredientId: string, percent: number, stockG: number) => ({ ingredientId, percent, stockG });

test("a batch uses the diluted bottle first and takes no neat for it", () => {
  assert.deepEqual(splitDraw([{ ingredientId: "iso", dilution: 10, grams: 5 }], [bottle("iso", 10, 10)]), [{ ingredientId: "iso", grams: 0.5, dilution: 10 }]);
});

test("a bottle that runs short leaves only the missing part to the neat stock", () => {
  assert.deepEqual(splitDraw([{ ingredientId: "iso", dilution: 10, grams: 5 }], [bottle("iso", 10, 3)]), [
    { ingredientId: "iso", grams: 0.2 },
    { ingredientId: "iso", grams: 0.3, dilution: 10 },
  ].map((m) => ({ ...m, grams: Number(m.grams.toFixed(10)) })));
});

test("without a bottle, or with an empty one, or at another strength, everything is neat as before", () => {
  for (const bottles of [[], [bottle("iso", 10, 0)], [bottle("iso", 1, 50)], [bottle("rose", 10, 50)]])
    assert.deepEqual(splitDraw([{ ingredientId: "iso", dilution: 10, grams: 5 }], bottles), [{ ingredientId: "iso", grams: 0.5 }]);
});

test("two lines at one strength share one bottle, and a neat line stays neat", () => {
  const moves = splitDraw(
    [{ ingredientId: "iso", dilution: 10, grams: 4 }, { ingredientId: "iso", dilution: 100, grams: 2 }, { ingredientId: "iso", dilution: 10, grams: 4 }],
    [bottle("iso", 10, 6)],
  );
  assert.deepEqual(moves.map((m) => [m.dilution ?? "neat", Number(m.grams.toFixed(9))]), [["neat", 2.2], [10, 0.6]]);
});

test("the batch form's stock check counts the bottle, so it does not call neat short", () => {
  const iso = { id: "iso", name: "Iso", stockG: 0.1, dilution: 100, pricePerG: 1, note: "heart", family: "woody", impact: 5, ifraLimit: null } as unknown as Ingredient;
  const analysis = analyseFormula([{ refId: "iso", parts: 1, kind: "ingredient", dilution: 10 } as unknown as Component], [iso], [], { concentration: 100 });
  const [without] = stockDraw(analysis, 5);
  assert.equal(without.short, true);
  const [row] = stockDraw(analysis, 5, undefined, [bottle("iso", 10, 10)]);
  assert.deepEqual([row.needed, row.short, row.bottles], [0, false, [{ percent: 10, grams: 5 }]]);
});

/** Stands in for the database: neat stock and bottles, both stopping at zero. */
const neat: Record<string, number> = { iso: 10 };
const bottles: Record<string, number> = { "iso:10": 5 };
let requests = 0;
neonConfig.fetchFunction = async (_url: string, init: { body: string }) => {
  requests++;
  const body = JSON.parse(init.body) as { query: string; params: string[]; queries?: { query: string; params: string[] }[] };
  const run = ({ query, params }: { query: string; params: string[] }) => {
    const isBottle = /UPDATE "dilution_bottles"/.test(query);
    const rows: unknown[][] = [];
    if (isBottle || /UPDATE "ingredients"/.test(query)) {
      const book = isBottle ? bottles : neat;
      for (let i = 0; i + 1 < params.length; i += 2) {
        const before = book[params[i]];
        if (before === undefined) continue;
        book[params[i]] = Math.max(0, before + Number(params[i + 1]));
        rows.push([params[i], book[params[i]], book[params[i]] - before]);
      }
    }
    return { command: "UPDATE", rowCount: rows.length, rows, fields: ["id", "stock_g", "moved"].map((name, i) => ({ name, dataTypeID: i ? 701 : 25 })) };
  };
  return new Response(JSON.stringify(body.queries ? { results: body.queries.map(run) } : run(body)));
};

test("a draw moves the bottle in its own grams, and giving it back restores both exactly", async () => {
  process.env.DATABASE_URL = "postgresql://u:p@db.test/x";
  const { getDb } = await import("../src/db");
  const { stockMoves } = await import("../src/lib/stock");
  const moves = [{ ingredientId: "iso", grams: 0.2 }, { ingredientId: "iso", grams: 0.5, dilution: 10, cost: 3 }];
  const send = (sign: 1 | -1) => {
    const [first, ...rest] = stockMoves(moves, sign);
    return getDb().batch([first, ...rest]);
  };
  await send(-1);
  assert.equal(requests, 1, "both in one transaction");
  assert.deepEqual([neat.iso, bottles["iso:10"]], [9.8, 0]);
  await send(1);
  assert.deepEqual([neat.iso, bottles["iso:10"]], [10, 5]);
});
