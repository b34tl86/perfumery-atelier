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
