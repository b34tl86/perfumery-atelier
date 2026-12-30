import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { test } from "node:test";
import { toMs } from "../src/lib/motion";

const files = readdirSync("src/components").filter((f) => f.endsWith(".tsx"));
const read = (f: string) => readFileSync(`src/components/${f}`, "utf8");
const css = readFileSync("src/app/globals.css", "utf8");

test("no component asks for an animation the app does not have", () => {
  // The animate-in classes come from a package that is not installed, so they did nothing.
  for (const f of files) assert.doesNotMatch(read(f), /\banimate-in\b|\bslide-in-from-|\bzoom-in-/, f);
});

test("every row of choices slides its highlight", () => {
  for (const f of files) {
    for (const [tag] of read(f).matchAll(/<(?:div|nav)[^>]*className="m-seg[^>]*>/g)) {
      // Text style is three switches that can all be on, not one choice.
      if (!tag.includes('"Text style"')) assert.match(tag, /ref=\{sliding\}/, `${f}: ${tag}`);
    }
  }
});

test("reduced motion sets every shared time to nothing", () => {
  const names = new Set([...css.matchAll(/(--m-dur[a-z-]*):/g)].map((m) => m[1]));
  const still = css.match(/:root \{ (--m-dur-fast: 0ms;[^}]*)\}/)![1];
  for (const n of names) assert.ok(still.includes(`${n}: 0ms`), n);
});

test("each choice's content is its own box, or there is no old one to wipe away", () => {
  assert.match(read("MaterialModal.tsx"), /ref=\{wiping\}>\s*<div key=\{viewTab\}/);
  assert.match(read("ui.tsx"), /ref=\{wiping\}[^>]*>\s*<div key=\{current\?\.id\}/);
});

test("a time is as long in the live build, which writes 250ms as .25s", () => {
  for (const [time, want] of [["250ms", 250], [".25s", 250], ["0.3s", 300], ["0ms", 0], ["0s", 0], ["", 0]] as const) assert.equal(toMs(time), want, time);
});
