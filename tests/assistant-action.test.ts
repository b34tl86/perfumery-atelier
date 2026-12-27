import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { parsePermissions } from "../src/lib/permissions";

// The real modules need a signed-in request and a database, so stand-ins take their place.
const stub = (path: string, exports: object) => {
  const id = require.resolve(path);
  require.cache[id] = { id, filename: id, loaded: true, exports } as NodeJS.Module;
};
let session = async () => ({ role: "member", permissions: '{"formulas":"edit"}' });
stub("../src/lib/auth", {
  requireSession: () => session(),
  requireAccess: () => session(),
  permissionsOf: (user: { permissions: string }) => parsePermissions(user.permissions),
});
stub("../src/db/queries", {
  listIngredients: async () => [{ id: "eug", name: "Eugenol" }],
  listAccords: async () => [{ id: "amb", name: "Amber base" }],
  getFormula: async () => {
    throw new Error("Failed query: select * from formulas");
  },
});
// Required, not imported: an import would load the module before the stand-ins are in place.
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { askAboutFormula } = require("../src/lib/askAboutFormula") as typeof import("../src/lib/askAboutFormula");
// eslint-disable-next-line @typescript-eslint/no-require-imports
const route = require("../src/app/api/assistant/route") as typeof import("../src/app/api/assistant/route");

const good = { formulaId: "f1", components: [], concentration: 20, turns: [{ role: "user" as const, text: "Why?" }] };
const line = { kind: "ingredient" as const, refId: "a", parts: 1 };
const refused = "That question could not be sent. Try asking again.";
const errorOf = async (input: Parameters<typeof askAboutFormula>[0]) => {
  const result = await askAboutFormula(input);
  return result.ok ? "" : result.error;
};

test("the question asks for access first and never writes", () => {
  const source = readFileSync(new URL("../src/lib/askAboutFormula.ts", import.meta.url), "utf8");
  assert.doesNotMatch(source, /"use server"/, "a server action would hold up Save while the AI thinks");
  const session = source.indexOf('await requireAccess("formulas", "edit")');
  assert.ok(session >= 0 && session < source.indexOf("safeParse"));
  assert.doesNotMatch(source, /\.(insert|update|delete)\(|revalidate/);
});

test("a line with bad numbers is named", async () => {
  const components = [line, line, { ...line, parts: -1 }];
  assert.equal(await errorOf({ ...good, components }), "Line 3 has parts or a strength the assistant cannot use. Correct it and ask again.");
});

test("a bad line is named by its material, which the sheet shows and a number is not", async () => {
  const bad = (refId: string, kind: "ingredient" | "accord") => errorOf({ ...good, components: [line, { kind, refId, parts: -1 }] });
  const rest = " (line 2) has parts or a strength the assistant cannot use. Correct it and ask again.";
  assert.equal(await bad("eug", "ingredient"), `Eugenol${rest}`);
  assert.equal(await bad("amb", "accord"), `Amber base${rest}`);
});

test("a concentration that cannot be used says so, without asking for a reload", async () => {
  for (const concentration of [0, 0.05, 101, Number.NaN]) {
    assert.equal(await errorOf({ ...good, concentration }), "Set the concentration between 0.1 and 100%, then ask again.", String(concentration));
  }
});

test("a signed-out request is turned away before its body is read", async (t) => {
  const read = t.mock.method(Request.prototype, "json", async () => null);
  const signedIn = session;
  session = async () => {
    throw new Error("redirect to /login");
  };
  t.after(() => (session = signedIn));
  await assert.rejects(route.POST(new Request("http://x.test/api/assistant", { method: "POST" })), /redirect to \/login/);
  assert.equal(read.mock.callCount(), 0);
});

test("somebody who may only read formulas is refused before the body is read", async (t) => {
  const read = t.mock.method(Request.prototype, "json", async () => null);
  const editor = session;
  session = async () => ({ role: "member", permissions: '{"formulas":"view","materials":"full"}' });
  t.after(() => (session = editor));
  const res = await route.POST(new Request("http://x.test/api/assistant", { method: "POST" }));
  assert.equal(res.status, 403);
  assert.equal(read.mock.callCount(), 0);
  assert.equal(JSON.parse(await res.text()).ok, false);
});

test("any other refusal says to ask again", async () => {
  assert.equal(await errorOf({ ...good, turns: [] }), refused);
  assert.equal(await errorOf({ ...good, components: Array(301).fill(line) }), refused);
});

test("database text is logged, not shown", async (t) => {
  const log = t.mock.method(console, "error", () => {});
  assert.equal(await errorOf(good), "Could not read the formula. Try again in a minute.");
  assert.deepEqual(log.mock.calls[0].arguments, ["Failed query: select * from formulas"]);
});

const post = async (body: string) => (await route.POST(new Request("http://x.test/api/assistant", { method: "POST", body }))).json();

test("the route answers a POST only, within the time the server allows", () => {
  assert.equal(route.maxDuration, 60);
  assert.equal("GET" in route, false);
});

test("the route passes the question on, and refuses a body that is not JSON", async () => {
  assert.deepEqual(await post("not json"), { ok: false, error: refused });
  assert.deepEqual(await post(JSON.stringify({ ...good, components: [line, { ...line, parts: -1 }] })), {
    ok: false,
    error: "Line 2 has parts or a strength the assistant cannot use. Correct it and ask again.",
  });
});
