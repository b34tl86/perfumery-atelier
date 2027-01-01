import assert from "node:assert/strict";
import test from "node:test";
import fs from "node:fs";
import path from "node:path";

const read = (...p: string[]) => fs.readFileSync(path.join(__dirname, "..", "src", ...p), "utf8");
const css = read("app", "globals.css");
const phone = css.slice(css.indexOf("/* ── Stacked sheet"));

const CELLS = ["sheet-name", "sheet-parts", "sheet-dil", "sheet-pct", "sheet-abs", "sheet-share", "sheet-weigh", "sheet-cost", "sheet-comment", "sheet-actions"];

for (const file of ["FormulaBench.tsx", "AccordBench.tsx"]) {
  test(`${file}: the composition sheet stacks on a phone`, () => {
    const src = read("components", file);
    assert.ok(/<TableWrap[^>]*tableClassName="sheet"/.test(src), "the sheet is marked");
    assert.ok(/<TableWrap[^>]*className="sheet-wrap"/.test(src), "and so is its wrapper");
    const from = src.indexOf('tableClassName="sheet"');
    const sheet = src.slice(from, src.indexOf("</TableWrap>", from));
    for (const cell of CELLS) {
      // Heading, line, accord sub-line and total: a column that is named in one must be named in all.
      const count = sheet.split(`"${cell}`).length - 1 + (sheet.split(`\`${cell}`).length - 1);
      assert.equal(count, 4, `${cell} is named on the heading, the line, the sub-line and the total`);
    }
    assert.ok(!sheet.includes("max-sm:sticky"), "nothing is pinned sideways once the rows stack");
    assert.ok(sheet.includes("sheet-sub") && sheet.includes("sheet-total"), "sub-lines and the total are told apart");
    for (const label of ["Parts for ", "Comment on "]) {
      assert.ok(sheet.includes(label), `with no column heading above it, the input says what it is: ${label}`);
    }
  });
}

test("the stacked layout is for small screens only, and never for paper", () => {
  assert.ok(phone.length > 0 && css.includes("/* ── Stacked sheet"), "the block exists");
  assert.ok(/@media screen and \(width < 40rem\)/.test(phone), "it starts below the same width the rest of the app calls small");
  const outside = css.slice(0, css.indexOf("/* ── Stacked sheet"));
  assert.ok(!/\.sheet[ .,{-]/.test(outside), "no sheet rule applies at desktop width");
});

test("on a phone every control of a line is on screen and big enough to use", () => {
  assert.ok(/\.sheet tbody tr\s*\{[^}]*display: flex[^}]*flex-wrap: wrap/.test(phone), "a line wraps onto its own rows instead of scrolling sideways");
  assert.ok(/\.sheet-wrap\s*\{[^}]*overflow: visible/.test(phone), "the wrapper stops scrolling sideways");
  assert.ok(/\.sheet \.sheet-pct,\s*\.sheet \.sheet-share\s*\{[^}]*display: none/.test(phone), "the two derived columns give way");
  // iOS zooms the page when a focused field is under 16px.
  assert.ok(/\.sheet :is\(input, select\)[^{]*\{[^}]*font-size: 16px/.test(phone), "fields are 16px");
  assert.ok(/min-height: 36px/.test(phone), "and tall enough for a finger");
});

test("the table wrapper can name its table without changing any other table", () => {
  const ui = read("components", "ui.tsx");
  assert.ok(/tableClassName = ""/.test(ui), "the new option is off unless asked for");
});

test("the sheet heading stays in view below the phone's top bar, not under it", () => {
  assert.ok(/--app-bar: \d+px/.test(css), "the bar's height is written down once");
  assert.ok(/\.sheet thead\s*\{[^}]*position: sticky;[^}]*top: calc\(env\(safe-area-inset-top, 0px\) \+ var\(--app-bar\)\)/.test(phone), "the heading sticks just below it");
  assert.ok(read("components", "Sidebar.tsx").includes("min-h-(--app-bar)"), "and the bar itself is held to that height");
});
