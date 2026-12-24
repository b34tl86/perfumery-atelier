import assert from "node:assert/strict";
import test from "node:test";
import fs from "node:fs";
import path from "node:path";
import { GOOD_SCENTS, goodScentsTerm } from "../src/lib/goodScents";

const read = (...p: string[]) => fs.readFileSync(path.join(__dirname, "..", ...p), "utf8");

test("the search uses the CAS number when it is a real one, and the name otherwise", () => {
  assert.equal(goodScentsTerm({ name: "Triplal", cas: " 68039-49-6 " }), "68039-49-6");
  assert.equal(goodScentsTerm({ name: " Triplal ", cas: "68039-49-7" }), "Triplal");
  assert.equal(goodScentsTerm({ name: "Triplal", cas: "" }), "Triplal");
});

test("the browser is allowed to send the search to that site, and the app may read a page from it", () => {
  assert.ok(read("next.config.ts").includes(`form-action 'self' ${GOOD_SCENTS};`));
  assert.ok(read("src", "lib", "supplierSource.ts").includes(`"${new URL(GOOD_SCENTS).hostname.replace("www.", "")}"`));
});
