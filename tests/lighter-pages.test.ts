import assert from "node:assert/strict";
import test from "node:test";
import fs from "node:fs";
import path from "node:path";

const read = (...p: string[]) => fs.readFileSync(path.join(__dirname, "..", "src", ...p), "utf8").replace(/\r\n/g, "\n");
const queries = read("db", "queries.ts");
const fn = (name: string) => {
  const from = queries.indexOf(`export async function ${name}(`);
  assert.ok(from >= 0, `${name} exists`);
  return queries.slice(from, queries.indexOf("\n}\n", from));
};

test("a list of formulas does not carry their pictures", () => {
  const list = fn("listFormulas");
  assert.ok(!/\.select\(\)/.test(list), "the list names its columns");
  assert.ok(list.split("select(formulaListColumns)").length - 1 === 2, "live and deleted lists alike leave the picture out");
  assert.ok(/const \{ imageUrl[^}]*\.\.\.\w+ \} = getTableColumns\(formulas\)/.test(queries), "every column but the picture");
});

test("the one formula being opened still has its picture, so saving its details keeps it", () => {
  assert.ok(/\.select\(\{ \.\.\.formulaListColumns, imageUrl: formulaPicture \}\)\.from\(formulas\)\.where\(eq\(formulas\.id, id\)\)/.test(fn("getFormula")), "a single formula is read whole");
  const meta = read("components", "FormulaMeta.tsx");
  assert.ok(/\bformula: Formula;/.test(meta), "the details panel is given the whole formula");
  assert.ok(/formulas: FormulaSummary\[\];/.test(meta), "and only summaries of the others");
  assert.ok(meta.includes('name="imageUrl"'), "the picture is still sent back when details are saved");
});

test("nothing reads a picture off a list item", () => {
  const dir = path.join(__dirname, "..", "src");
  const walk = (d: string): string[] =>
    fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : /\.tsx?$/.test(e.name) ? [path.join(d, e.name)] : []));
  const users = walk(dir).filter((f) => fs.readFileSync(f, "utf8").includes("imageUrl")).map((f) => path.relative(dir, f).split(path.sep).join("/")).sort();
  assert.deepEqual(users, ["components/FormulaMeta.tsx", "db/queries.ts", "db/schema.ts", "lib/backup.ts", "lib/formulaMeta.ts"], "a new use of imageUrl must be checked against the lists");
});

test("the layout and the page share one read of the bench per request", () => {
  assert.ok(/export const getBenchData = cache\(async/.test(queries), "the bench read is remembered for the request");
});
