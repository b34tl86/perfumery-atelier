import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const read = (...p: string[]) => fs.readFileSync(path.join(__dirname, "..", "src", ...p), "utf8");

describe("Touch targets", () => {
  it("the tap class gives a control a 44px touch area, on touch screens only", () => {
    const css = read("app", "globals.css");
    // There may be other touch rules; the one that matters here is the block holding .tap.
    const block = [...css.matchAll(/@media \(pointer: coarse\) \{([\s\S]*?)\n\}/g)].find((m) => m[1].includes(".tap"));
    assert.ok(block, "globals.css has a (pointer: coarse) block for .tap");
    assert.match(block![1], /\.tap::after/);
    assert.match(block![1], /max\(100%, 44px\)/, "the touch area is at least 44px each way");
    // Outside that block nothing about .tap may change layout for a mouse.
    assert.ok(!css.replace(block![0], "").includes(".tap"), "no .tap rules outside the touch block");
  });

  it("the small row controls on Materials, Formulas and Shopping carry it", () => {
    const tapped = (src: string) => (src.match(/className=(?:"|\{`)tap /g) ?? []).length;
    assert.equal(tapped(read("components", "IngredientsClient.tsx")), 2, "stock − and + on Materials");
    assert.ok(tapped(read("components", "LibraryClient.tsx")) >= 1, "row delete on Formulas and Accords");
    assert.equal(tapped(read("components", "ShoppingClient.tsx")), 5, "add supplier, order, received, restore, skip");
  });
});
