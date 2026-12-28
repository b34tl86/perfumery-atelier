import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { scrollJump } from "../src/lib/scrollJump";

const page = (top: number, height = 3000, view = 1000) => ({ top, height, view });

test("the button points down in the first half of the page and up in the second", () => {
  assert.deepEqual(scrollJump([page(0)]), { show: true, progress: 0, down: true });
  assert.equal(scrollJump([page(999)]).down, true);
  assert.equal(scrollJump([page(1000)]).down, false);
  assert.deepEqual(scrollJump([page(2000)]), { show: true, progress: 1, down: false });
});

test("a page with little or nothing to scroll has no button", () => {
  assert.equal(scrollJump([page(0, 1000)]).show, false);
  assert.equal(scrollJump([page(0, 1199)]).show, false);
  assert.equal(scrollJump([]).show, false);
});

test("a table in its own box counts together with the page", () => {
  assert.equal(scrollJump([page(0, 1000), page(0, 3000, 800)]).show, true, "even when the page itself does not scroll");
  assert.equal(scrollJump([page(200, 1200), page(0, 2800, 1000)]).progress, 0.1);
  assert.equal(scrollJump([page(200, 1200), page(1800, 2800, 1000)]).progress, 1);
});

test("bouncing past either end on a phone stays inside the ring", () => {
  assert.equal(scrollJump([page(-80)]).progress, 0);
  assert.equal(scrollJump([page(2080)]).progress, 1);
});

test("the button is on every page, and finds the tables that scroll in their own box", () => {
  const read = (f: string) => fs.readFileSync(path.join(__dirname, "..", "src", "components", f), "utf8");
  assert.match(read("Shell.tsx"), /\{children\}\s*<ScrollJump \/>\s*<\/main>/);
  assert.match(read("ui.tsx"), /<div data-table-box className=/);
  assert.match(read("ScrollJump.tsx"), /\[data-table-box\]/);
  assert.match(read("ScrollJump.tsx"), /prefers-reduced-motion/);
});

test("the bar at the bottom of Import leaves the corner to the button", () => {
  const src = fs.readFileSync(path.join(__dirname, "..", "src", "components", "ImportClient.tsx"), "utf8");
  assert.match(src, /className="sticky bottom-0 [^"]*\bpr-14\b/);
});
