import assert from "node:assert/strict";
import test from "node:test";
import fs from "node:fs";
import path from "node:path";

const read = (...p: string[]) => fs.readFileSync(path.join(__dirname, "..", "src", ...p), "utf8");

/*
 * The root layout wraps every page, the sign-in page included. Anything it
 * renders reaches a visitor who has not signed in, so anything in it that
 * reads the database must check for a session first.
 */
test("the command palette reads nothing for a signed-out visitor", () => {
  const src = read("components", "PaletteProvider.tsx");
  const body = src.slice(src.indexOf("export async function PaletteProvider"));
  const gate = body.indexOf("if (!user) return null;");
  const load = body.indexOf("getBenchData()");
  assert.ok(gate > -1, "PaletteProvider checks for a session");
  assert.ok(load > -1 && gate < load, "and does so before it loads formula, accord and material names");
});

test("everything the root layout loads is behind the session check", () => {
  const layout = read("app", "layout.tsx");
  const body = layout.slice(layout.indexOf("export default async function RootLayout"));
  const gate = body.indexOf("if (user) {");
  for (const call of [...body.matchAll(/await (get[A-Z]\w*|list[A-Z]\w*)\(/g)]) {
    assert.ok(gate > -1 && call.index! > gate, `${call[1]} runs only after the session check`);
  }
});
