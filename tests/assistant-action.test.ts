import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

// The real modules need a signed-in request and a database, so stand-ins take their place.
const stub = (path: string, exports: object) => {
  const id = require.resolve(path);
  require.cache[id] = { id, filename: id, loaded: true, exports } as NodeJS.Module;
};
stub("../src/lib/auth", { requireSession: async () => ({}) });
stub("../src/db/queries", {
  getFormula: async () => {
    throw new Error("Failed query: select * from formulas");
  },
});
// Required, not imported: an import would load the action before the stand-ins are in place.
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { askAboutFormula } = require("../src/app/actions/assistant") as typeof import("../src/app/actions/assistant");

const good = { formulaId: "f1", components: [], concentration: 20, turns: [{ role: "user" as const, text: "Why?" }] };
const line = { kind: "ingredient" as const, refId: "a", parts: 1 };
const refused = "That question could not be sent. Reload the page and try again.";
const errorOf = async (input: Parameters<typeof askAboutFormula>[0]) => {
  const result = await askAboutFormula(input);
  return result.ok ? "" : result.error;
};

test("the action asks for a session first and never writes", () => {
  const source = readFileSync(new URL("../src/app/actions/assistant.ts", import.meta.url), "utf8");
  const session = source.indexOf("await requireSession()");
  assert.ok(session >= 0 && session < source.indexOf("safeParse"));
  assert.doesNotMatch(source, /\.(insert|update|delete)\(|revalidate/);
});

test("a line with bad numbers is named", async () => {
  const components = [line, line, { ...line, parts: -1 }];
  assert.equal(await errorOf({ ...good, components }), "Line 3 has parts or a strength the assistant cannot use. Correct it and ask again.");
});

test("any other refusal asks for a reload", async () => {
  assert.equal(await errorOf({ ...good, turns: [] }), refused);
  assert.equal(await errorOf({ ...good, components: Array(301).fill(line) }), refused);
});

test("database text is logged, not shown", async (t) => {
  const log = t.mock.method(console, "error", () => {});
  assert.equal(await errorOf(good), "Could not read the formula. Try again in a minute.");
  assert.deepEqual(log.mock.calls[0].arguments, ["Failed query: select * from formulas"]);
});
