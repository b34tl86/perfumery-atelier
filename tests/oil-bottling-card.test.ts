import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";

const component = (file: string) => {
  const full = path.join(__dirname, "..", "src", "components", file);
  return fs.existsSync(full) ? fs.readFileSync(full, "utf8").replace(/\r\n/g, "\n") : "";
};
const client = component("InspiredOilsClient.tsx");
const card = component("OilBottling.tsx");

test("the open window follows the refreshed oil, so a second run starts from what is left", () => {
  assert.match(client, /const selectedOil = [^\n]*oils\.find\(\(o\) => o\.id === selectedOilId\)/);
  assert.match(card, /oil: \{ id: string; quantity: number; usedQuantity\?: number/, "the card counts from the saved oil, not from unsaved edits");
});

test("an oil its batch already bottled has no bottling card", () => {
  assert.match(client, /canBottle\([^)]*\) \? \(?\s*<OilBottling/);
});

test("a short run waits for a yes, and a changed run asks again", () => {
  assert.match(card, /disabled=\{[^}]*needsYes/);
  assert.match(card, /const needsYes = !skipStock && draw\.shortCount > 0 && acceptedFor !== runKey;/);
});

test("the card says what will not be taken", () => {
  assert.match(card, /No alcohol in Materials/);
  assert.match(card, /no longer in Materials/);
});

test("bottling draws are coloured like batch draws in a material's history", () => {
  assert.match(component("MaterialModal.tsx"), /t\.type === "batch_draw" \|\| t\.type === "bottling_draw"/);
});

test("the identity card shows what is left, only for an oil whose bottling is counted", () => {
  assert.match(client, /Batch vol<\/span>[\s\S]{0,300}canBottle\([^)]*\) && \([\s\S]{0,120}Remaining<\/span>[\s\S]{0,300}n2\(remainingOilMl\(oil\)\)\} ml/);
});

test("a material's history says in full what it was used for", () => {
  const note = component("MaterialModal.tsx").match(/<td className="([^"]*)"[^>]*>\s*\{t\.note \|\|/);
  assert.ok(note && !/truncate|nowrap/.test(note[1]), "the note is not cut off");
});
