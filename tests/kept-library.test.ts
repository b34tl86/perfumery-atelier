import assert from "node:assert/strict";
import test, { beforeEach } from "node:test";
import { neonConfig } from "@neondatabase/serverless";

/*
 * The library is downloaded again only when a row in it changed. The database
 * says whether one did, so a change made by another copy of the app counts too.
 */

process.env.DATABASE_URL = "postgresql://u:p@db.test/x";
const id = require.resolve("server-only");
require.cache[id] = { id, filename: id, loaded: true, exports: {} } as NodeJS.Module;

let marks = { ingredients: "i1", accords: "a1", formulas: "f1" };
let failing = false;
let reads: string[] = [];
neonConfig.fetchFunction = async (_url: string, init: { body: string }) => {
  const { query } = JSON.parse(init.body) as { query: string };
  const answer = (names: string[], rows: string[][]) =>
    new Response(JSON.stringify({ fields: names.map((name) => ({ name, dataTypeID: 25 })), rows, command: "SELECT", rowCount: rows.length }));
  if (/xmin/.test(query)) return answer(["ingredients", "accords", "formulas"], [[marks.ingredients, marks.accords, marks.formulas]]);
  reads.push(/from "(\w+)" order by/.exec(query)![1]);
  if (failing) return new Response(JSON.stringify({ message: "down" }), { status: 400 });
  return answer([], []);
};
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { listIngredients, listAccords, listFormulas } = require("../src/db/queries") as typeof import("../src/db/queries");

const readAll = () => Promise.all([listIngredients(true), listAccords(true), listFormulas(true)]);
beforeEach(() => {
  reads = [];
  failing = false;
});

test("an unchanged library is downloaded once", async () => {
  await readAll();
  assert.deepEqual(reads.sort(), ["accords", "formulas", "ingredients"]);
  await readAll();
  await Promise.all([listIngredients(), listAccords(), listFormulas()]);
  assert.equal(reads.length, 3);
});

test("a change downloads that list again, and only that one", async () => {
  marks = { ...marks, ingredients: "i2" };
  await readAll();
  assert.deepEqual(reads, ["ingredients"]);
});

test("a read that failed is not kept", async () => {
  marks = { ...marks, accords: "a2" };
  failing = true;
  await assert.rejects(listAccords());
  failing = false;
  await listAccords();
  assert.deepEqual(reads, ["accords", "accords"]);
});

test("one page cannot disturb the list kept for the next", async () => {
  const list = await listFormulas(true);
  list.push({} as (typeof list)[number]);
  assert.equal((await listFormulas(true)).length, 0);
});
