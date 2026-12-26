import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const src = readFileSync("src/components/InspiredOilsClient.tsx", "utf8");

describe("Base Oil Identity", () => {
  it("the button that ends editing saves", () => {
    assert.match(src, /isEditingBase \? \(\s*<Button[^>]*onClick=\{saveConfiguration\}/);
  });
  it("closing or printing asks before dropping changes", () => {
    assert.ok(src.includes("onClose={() => leave(onClose)}"));
    assert.ok(src.includes("onClick={() => leave(onClose)}"));
    assert.ok(src.includes("onClick={() => leave(onPrintLabel)}"));
  });
});

it("a new oil that fails to save keeps the form, says so, and retries as the same oil", () => {
  const add = src.slice(src.indexOf('title="Add Inspired Oil"'), src.indexOf("Save Oil"));
  assert.ok(!add.includes("<form action"), "a form action empties the boxes");
  assert.ok(add.includes('name="id" value={creating}'));
  assert.match(add, /addError && <p role="alert"/);
});
