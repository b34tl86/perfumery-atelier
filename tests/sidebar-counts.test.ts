import assert from "node:assert/strict";
import test from "node:test";
import fs from "node:fs";
import path from "node:path";

const read = (...p: string[]) => fs.readFileSync(path.join(__dirname, "..", "src", ...p), "utf8");

test("every library in the sidebar shows how many items it holds", () => {
  const sidebar = read("components", "Sidebar.tsx");
  const entry = (href: string) => sidebar.match(new RegExp(`\\{ href: "${href}",[^}]*\\}`))?.[0] ?? "";
  for (const [href, key] of [["/ingredients", "materials"], ["/formulas", "formulas"], ["/accords", "accords"], ["/inspired-oils", "inspiredOils"]]) {
    assert.ok(entry(href).includes(`count: "${key}"`), `${href} shows the ${key} count`);
  }
  assert.match(sidebar, /inspiredOils: number;/, "the count is part of what the sidebar receives");
});

test("Shopping shows the number to buy as a plain count, with no highlight", () => {
  const sidebar = read("components", "Sidebar.tsx");
  assert.match(sidebar, /href: "\/shopping",[^}]*count: "toBuy" \}/);
  assert.doesNotMatch(sidebar, /m-glow-badge|outOfStock/);
});

test("the sidebar's inspired oils count leaves out deleted oils, as the page does", () => {
  const queries = read("db", "queries.ts");
  const nav = queries.slice(queries.indexOf("export async function getNavCounts"), queries.indexOf("/** Everything the dashboard"));
  assert.match(nav, /from\(inspiredOils\)\.where\(isNull\(inspiredOils\.deletedAt\)\)/);
  assert.match(nav, /inspiredOils: /);
  assert.match(read("app", "layout.tsx"), /inspiredOils: 0/, "the empty state has it too, so a signed-out render does not break");
});
