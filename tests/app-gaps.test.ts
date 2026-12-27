import assert from "node:assert/strict";
import test from "node:test";
import fs from "node:fs";
import path from "node:path";

/** A source file's text, with Windows line endings folded so patterns match on any machine. */
const read = (...p: string[]) => fs.readFileSync(path.join(__dirname, "..", "src", ...p), "utf8").replace(/\r\n/g, "\n");

test("the UI playground is not served in production", () => {
  const page = read("app", "ui-playground", "page.tsx");
  assert.ok(page.includes('process.env.NODE_ENV === "production"') && page.includes("notFound()"));
});

test("a failed page shows a plain message and a retry, never the raw error", () => {
  const err = read("app", "error.tsx");
  assert.ok(err.startsWith('"use client"'));
  assert.ok(err.includes("retry()"), "Try again re-fetches the page");
  assert.ok(!/error\.message/.test(err), "no raw error text on screen");
  assert.ok(err.includes("error.digest"), "the digest is shown so a log line can be found");
});

test("unknown routes and records have a not-found page, and pages show progress while loading", () => {
  assert.ok(read("app", "not-found.tsx").includes('href="/"'), "a way back to the Bench");
  assert.ok(read("app", "loading.tsx").length > 0);
  for (const p of [["formulas", "[id]", "page.tsx"], ["accords", "[id]", "page.tsx"]])
    assert.ok(read("app", ...p).includes("notFound()"), `${p.join("/")} sends unknown ids to not-found`);
});

test("the figures strip wraps into two columns on a phone instead of scrolling", () => {
  const ui = read("components", "ui.tsx");
  const strip = ui.slice(ui.indexOf("export function MetricStrip"), ui.indexOf("export function InspectorTabs"));
  assert.ok(strip.includes("grid-cols-2") && strip.includes("lg:grid-cols-4") && !/sm:(flex|grid-cols)/.test(strip), "two columns up to tablet width, one row from lg");
  assert.ok(!strip.includes("overflow-x-auto"), "nothing is cut off at the edge");
});

test("an oil can name the formula that recreates it, and None stores null", () => {
  assert.ok(/formulaId: text\("formula_id"\)/.test(read("db", "schema.ts")));
  const actions = read("app", "actions", "index.ts");
  assert.ok(/formulaId:[^\n]*\|\| null|formulaId:[^\n]*nullable/.test(actions), "an empty select value is saved as null");
});

test("accords have a compare page, and it tolerates ids that do not exist", () => {
  const file = path.join(__dirname, "..", "src", "app", "accords", "compare", "page.tsx");
  assert.ok(fs.existsSync(file), "the page exists");
  const page = read("app", "accords", "compare", "page.tsx");
  assert.ok(page.includes('requireAccess("accords", "view")') && page.includes('basePath="/accords/compare"'));
  assert.ok(page.includes("concentration: 100"), "an accord is compared neat, as on its bench");
  const client = read("components", "CompareClient.tsx");
  assert.ok(client.includes("router.replace(`${basePath}?"), "pickers stay on the page they belong to");
  assert.ok(!client.includes("/formulas/compare?"), "no hard-coded formula route");
});

test("a recreation's cost per gram is read from the same data as the Bench", () => {
  const page = read("app", "inspired-oils", "page.tsx");
  assert.ok(page.includes("getBenchData()"), "costs resolve deleted materials and accords, as on the Bench");
});

test("saving an oil leaves a link to a deleted formula alone unless the picker was changed", () => {
  const client = read("components", "InspiredOilsClient.tsx");
  assert.ok(/if \(formulaId !== savedFormulaId.current\) fd\.append\("formulaId", formulaId\)/.test(client));
});

test("the Compare nav item lights on the accord compare page too", () => {
  assert.ok(read("components", "Sidebar.tsx").includes('pathname.startsWith("/accords/compare")'));
});

test("with no parent, side A defaults to another item, never B itself", () => {
  const client = read("components", "CompareClient.tsx");
  assert.ok(client.includes("formulas.find((f) => f.id !== bId)?.id"));
  assert.ok(!client.includes("formulas[1]"));
});

test("a new inspired oil can be linked to its formula when it is created", () => {
  assert.equal(read("components", "InspiredOilsClient.tsx").split('name="formulaId"').length - 1, 2, "create and edit forms both carry the picker");
});

test("overlays use a token, not a raw hex colour", () => {
  for (const f of ["Sidebar.tsx", "ui.tsx"]) assert.ok(!read("components", f).includes("bg-[#"), f);
});
