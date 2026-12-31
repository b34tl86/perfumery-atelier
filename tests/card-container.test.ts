import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

/* Every menu with cards draws them as Shopping does: one container, with raised cards inside it. */
const PAGES = ["ShoppingClient", "ProductionClient", "IngredientsClient", "InspiredOilsClient", "LibraryClient", "EvaluationsList"];

test("cards sit in one container, on every menu with cards", () => {
  for (const page of PAGES) {
    const src = readFileSync(`src/components/${page}.tsx`, "utf8");
    const at = src.search(/data-arriving="" className=("|\{cards \? ")m-cards"/);
    assert.ok(at > 0, page);
    assert.match(src.slice(0, at), /className="ov-card m-section min-w-0"/, `${page}: the container`);
    assert.doesNotMatch(src, /"ov-card m-section min-w-0" : /, `${page}: the container stays in cards view`);
    const card = src.slice(at).match(/<(?:li|article)\b[\s\S]*?className=(?:"|\{`)(.*)/)![1];
    assert.match(card, /^m-lot /, `${page}: the card`);
    assert.match(card, /m-bevel-raised/, `${page}: the card is raised`);
  }
});
