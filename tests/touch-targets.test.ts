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

  it("the small controls across the app carry it", () => {
    const tapped = (src: string) => (src.match(/className=(?:"|\{`)tap /g) ?? []).length;
    const expected: [string, number, string][] = [
      ["IngredientsClient.tsx", 3, "stock − and +, select rows"],
      ["LibraryClient.tsx", 2, "row delete, select rows"],
      ["ShoppingClient.tsx", 7, "add supplier, order, received, restore, skip, select rows (cards), select rows (table)"],
      ["InspiredOilsClient.tsx", 5, "select rows, row action, remove additive, quick select, edit identity"],
      ["FormulaBench.tsx", 4, "select rows, swap line, remove line, use the live copy"],
      ["AccordBench.tsx", 2, "select rows, remove line"],
      ["Substitutes.tsx", 1, "alternatives"],
      ["FormulaVisuals.tsx", 1, "family legend"],
      ["FormulaMeta.tsx", 1, "fork"],
    ];
    for (const [file, count, what] of expected) {
      assert.equal(tapped(read("components", file)), count, `${file}: ${what}`);
    }
    // Chart/Data sit in a frame that clips its children, so they grow on touch instead.
    assert.equal((read("components", "FormulaVisuals.tsx").match(/pointer-coarse:min-h-11/g) ?? []).length, 2);
    const ui = read("components", "ui.tsx");
    const linkButton = ui.slice(ui.indexOf("export function LinkButton"), ui.indexOf("export function Empty"));
    assert.ok(/className=(?:"|\{`)tap /.test(linkButton), "every link styled as a button");
  });
});
