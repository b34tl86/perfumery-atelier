import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { shownNumber } from "../src/lib/format";

const dir = path.join(__dirname, "..", "src", "components");

test("a number box can be emptied, and shows what is being typed", () => {
  assert.equal(shownNumber("", 0), "", "the zero does not come back while typing");
  assert.equal(shownNumber("0.", 0), "0.");
  assert.equal(shownNumber("05", 5), "05");
  assert.equal(shownNumber(null, 0), "0", "left empty, it says 0 again");
  assert.equal(shownNumber("12", 1), "1", "a value set from elsewhere wins");
});

test("no number box writes its zero back over an empty one", () => {
  for (const f of fs.readdirSync(dir).filter((f) => f.endsWith(".tsx"))) {
    const src = fs.readFileSync(path.join(dir, f), "utf8");
    for (const tag of src.split(/<input\b/).slice(1).map((t) => t.split(/\/>/)[0]))
      if (/type="number"/.test(tag) && /\bvalue=/.test(tag) && /Number\(e\.target\.value\)/.test(tag))
        assert.match(tag, /e\.target\.value === ""/, `${f}: use NumberInput`);
  }
});

test("retyping a dilution still holds the neat amount", () => {
  for (const f of ["FormulaBench.tsx", "AccordBench.tsx"])
    assert.match(fs.readFileSync(path.join(dir, f), "utf8"), /value > 0 \? value : last\.current/, f);
});

test("a planned item stays while its amount is retyped; only its × takes it out", () => {
  const src = fs.readFileSync(path.join(dir, "ShoppingClient.tsx"), "utf8");
  assert.match(src, /const plannedIds = new Set\(Object\.keys\(plan\)\.filter\(\(id\) => list\[id\]\.planG !== null\)\);/, "an emptied box is 0 and stays; only a tag has no grams");
});
