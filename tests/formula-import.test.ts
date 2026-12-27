import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { NEW, fileKind, lineState, mergePages, planImport, toImportLine, totalAgrees, type ImportLine } from "../src/lib/formulaImport";
import { parseFormulaText } from "../src/lib/parseFormula";

const read = (...p: string[]) => fs.readFileSync(path.join(__dirname, "..", "src", ...p), "utf8");
const line = (over: Partial<ImportLine>): ImportLine => ({ key: "k", name: "Bergamot", parts: 10, dilution: 100, refId: "i1", confidence: "exact", ...over });

test("a photo is known by its name when it comes without a type, and a Word file is refused rather than read as text", () => {
  assert.equal(fileKind("IMG_1.HEIC", ""), "image");
  assert.equal(fileKind("scan", "image/png"), "image");
  assert.equal(fileKind("a.pdf", ""), "pdf");
  assert.equal(fileKind("a.csv", "application/vnd.ms-excel"), "text");
  assert.equal(fileKind("a.docx", "application/vnd.openxmlformats-officedocument.wordprocessingml.document"), null);
  assert.equal(fileKind("a.xlsx", ""), null);
});

test("a guessed match and a line without an amount wait for the owner", () => {
  assert.equal(lineState(line({})), "matched");
  assert.equal(lineState(line({ confidence: "close" })), "check");
  assert.equal(lineState(line({ confidence: "weak", confirmed: true })), "matched");
  assert.equal(lineState(line({ refId: NEW, confidence: "none" })), "new");
  assert.equal(lineState(line({ refId: "" })), "unset");
  assert.equal(lineState(line({ parts: 0, confirmed: true })), "amount");
  assert.equal(lineState(line({ parts: NaN })), "amount");
});

test("the total on the sheet is read and compared, and is never taken for a material", () => {
  const doc = parseFormulaText("Bergamot 18\nHedione 40.5\nTotal 58.5");
  assert.deepEqual([doc.lines.length, doc.total, doc.skipped.length], [2, 58.5, 0]);
  assert.equal(parseFormulaText("| Material | Parts |\n|---|---|\n| Hedione | 40 |\n| **Total** | **40** |").total, 40);
  assert.equal(parseFormulaText("Hedione 40\nTotal 100%").total, undefined, "a percentage is not a number of parts");
  const lines = [line({ parts: 18 }), line({ parts: 40.5 })];
  assert.deepEqual([totalAgrees(lines, 58.5), totalAgrees(lines, 60), totalAgrees(lines, undefined)], [true, false, null]);
});

test("a new material on two lines is created once, and unfinished lines are not saved", () => {
  let n = 0;
  const { materials, components } = planImport([line({}), line({ refId: NEW, name: "Zzyx", dilution: 10 }), line({ refId: NEW, name: " zzyx " }), line({ parts: 0 }), line({ refId: "" })], () => `new${++n}`);
  assert.deepEqual(materials.map((m) => [m.id, m.name, m.dilution]), [["new1", "Zzyx", 10]]);
  assert.deepEqual(components.map((c) => c.refId), ["i1", "new1", "new1"]);
});

test("a scan asks every AI in turn and returns its error, and a save is all or nothing", () => {
  const scan = read("app", "actions", "extract.ts");
  assert.ok(scan.includes("askEach(candidates"), "one AI that does not answer is not the end");
  assert.ok(!/throw new Error/.test(scan), "a thrown message is blanked out on the live site");
  const save = read("app", "actions", "index.ts");
  const from = save.indexOf("export async function importComposition(");
  const body = save.slice(from, save.indexOf("\n}\n", from));
  assert.ok(body.includes("await requireAccess(moduleOf(input.target)") && body.includes("db.batch(["));
});

test("a strength no bottle can have is set to neat or stops the line", () => {
  assert.equal(toImportLine({ name: "Zzyx", parts: 1, dilution: 0 }, [], "k").dilution, 100);
  assert.equal(lineState(line({ dilution: 0 })), "amount");
  assert.equal(lineState(line({ dilution: 101 })), "amount");
});

test("every import screen shrinks photos and shows the scan's own error", () => {
  for (const f of ["ImportClient.tsx", "MaterialImport.tsx", "ShoppingImport.tsx"]) assert.ok(read("components", f).includes("scanFile("), f);
});

test("several photos become one formula, and lines two screenshots share count once", () => {
  const line = (name: string, parts: number) => ({ name, parts, dilution: 100 });
  const page = (lines: ReturnType<typeof line>[], more = {}) => ({ lines, skipped: [], unreadable: [], ...more });
  const all = mergePages([
    page([line("Bergamot", 18), line("Hedione", 40), line("Iso E Super", 5)], { name: "Chypre", total: 63 }),
    page([line("hedione", 40), line("Iso E Super", 5), line("Oakmoss", 4)], { name: "Page two", unreadable: ["smudge"] }),
    page([line("Hedione", 40)], { total: 107 }),
  ]);
  assert.deepEqual(all.lines.map((l) => l.name), ["Bergamot", "Hedione", "Iso E Super", "Oakmoss", "Hedione"], "only an overlap where pages meet is dropped");
  assert.equal(all.skipped.length, 2, "and it is shown, not dropped in silence");
  assert.equal(all.name, "Chypre");
  assert.equal(all.total, 107);
  assert.deepEqual(all.unreadable, ["smudge"]);
  assert.equal(mergePages([page([line("A", 1)]), page([line("B", 1)])]).skipped.length, 0);
});
