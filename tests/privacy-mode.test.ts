import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";

const read = (...p: string[]) => fs.readFileSync(path.join(__dirname, "..", "src", ...p), "utf8");

test("Privacy Mode never moves what React drew, or React fails when it takes it away again", () => {
  const source = read("components", "PrivacyProvider.tsx");
  assert.doesNotMatch(source, /replaceChild|appendChild|insertBefore|removeChild|createElement|replaceWith|surroundContents|(?<!classList)\.(append|prepend|before|after|remove)\(|innerHTML|textContent =/);
  assert.match(source, /CSS\.highlights\.set\("amount", /);
  assert.match(source, /toggleAttribute\("data-amount", around\.has\(/, "without highlights: marked, and unmarked when the amount goes");
});

test("both ways of hiding an amount are drawn, and neither stops a click", () => {
  const css = read("app", "globals.css");
  assert.match(css, /::highlight\(amount\) \{\s*color: transparent;/);
  const rule = /body\.privacy-mode \[data-amount\] \{([^}]*)\}/.exec(css)?.[1] ?? "";
  assert.match(rule, /filter: blur/);
  assert.doesNotMatch(rule, /pointer-events/, "the mark may be on a button or a link");
});

test("selecting an amount does not show it", () => {
  assert.match(read("app", "globals.css"), /body\.privacy-mode ::selection \{\s*color: currentColor;/, "the page's own selection colour would");
});
