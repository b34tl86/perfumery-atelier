import assert from "node:assert/strict";
import test from "node:test";
import fs from "node:fs";
import path from "node:path";

test("the accord page's header actions wrap instead of pushing the page wider than a phone", () => {
  const src = fs.readFileSync(path.join(__dirname, "..", "src", "components", "AccordBench.tsx"), "utf8");
  const header = src.slice(src.indexOf("{/* ---------------------------------------------------------- header */}"));
  const group = header.match(/<div className="([^"]*ml-auto[^"]*)">/);
  assert.ok(group, "the header has its actions group");
  assert.ok(group![1].split(" ").includes("flex-wrap"), "the actions group wraps");
  assert.ok(group![1].split(" ").includes("min-w-0"), "and may be narrower than its content");
});
