import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { ACCENTS, accentOf } from "../src/lib/theme";

const css = fs.readFileSync(path.join(__dirname, "..", "src", "app", "globals.css"), "utf8").replace(/\r\n/g, "\n");
const block = (start: string) => css.slice(css.indexOf(start), css.indexOf("\n}", css.indexOf(start)));
const SCHEMES = { light: "@theme {", dark: '\n[data-scheme="dark"] {', atlas: '\n[data-scheme="atlas"] {' };

type RGB = number[];
const token = (scheme: string, name: string): RGB => {
  const hex = block(scheme).match(new RegExp(`--color-${name}:\\s*#([0-9a-f]{6})`))?.[1];
  assert.ok(hex, `${name} in ${scheme}`);
  return [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16));
};
const over = (top: RGB, under: RGB, alpha: number) => top.map((c, i) => c * alpha + under[i] * (1 - alpha));
const lum = (c: RGB) => {
  const [r, g, b] = c.map((v) => v / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const ratio = (a: RGB, b: RGB) => (Math.max(lum(a), lum(b)) + 0.05) / (Math.min(lum(a), lum(b)) + 0.05);

test("placeholders, danger buttons and the focus ring are readable in every scheme", () => {
  for (const [name, start] of Object.entries(SCHEMES)) {
    const t = (n: string) => token(start, n);
    // Fields sit in the well; the light scheme keeps its machined surfaces in :root.
    const well = (name === "light" ? css : block(start)).match(/--m-well:\s*#([0-9a-f]{6})/)![1];
    const wellRgb = [0, 2, 4].map((i) => parseInt(well.slice(i, i + 2), 16));
    for (const ground of [t("ink-900"), wellRgb]) assert.ok(ratio(t("mute"), ground) >= 4.5, `${name}: placeholder`);
    assert.ok(ratio(t("jade"), t("ink-900")) >= 3, `${name}: focus ring`);
    // The button's own tint at rest and on hover, on a panel and on a selected row.
    for (const ground of ["ink-900", "ink-800"])
      for (const tint of [0.1, 0.15])
        assert.ok(ratio(t("danger"), over(t("danger"), t(ground), tint)) >= 4.5, `${name}: danger ${tint} on ${ground}`);
  }
});

test("every accent in Settings is painted by the stylesheet and carries readable text", () => {
  const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  const onAccent = rgb(css.match(/--m-on-accent: (#[0-9a-f]{6})/)![1]);
  for (const { id, hex } of ACCENTS) {
    // Periwinkle is the default in :root, the others have a rule each.
    const rule = id === "periwinkle" ? "" : `[data-accent="${id}"]`;
    assert.match(css, new RegExp(`${rule.replace(/[[\]]/g, "\\$&")}[^}]*--m-accent: ${hex.toLowerCase()};`), id);
    assert.ok(ratio(onAccent, rgb(hex)) >= 4.5, `${id}: text on the accent`);
  }
  assert.equal(accentOf("nonsense"), "periwinkle");
});

test("a field's focus ring sits outside the layers, where outline-none cannot remove it", () => {
  const base = css.slice(css.indexOf("@layer base {"), css.indexOf("\n}", css.indexOf("@layer base {")));
  assert.ok(!base.includes("outline: none"));
  assert.match(css.replace(base, ""), /\n:is\(input, select, textarea\):focus-visible,[\s\S]*?outline: 2px solid var\(--color-jade\)/);
});
