import assert from "node:assert/strict";
import test from "node:test";

const id = require.resolve("server-only");
require.cache[id] = { id, filename: id, loaded: true, exports: {} } as NodeJS.Module;
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { DEFAULT_SETTINGS, toClientSettings } = require("../src/db/queries") as typeof import("../src/db/queries");

test("the browser gets no provider key and no profile detail", () => {
  const secret = { googleApiKey: "s", openaiApiKey: "s", anthropicApiKey: "s", profileName: "s", profileEmail: "s", profilePhone: "s" };
  const sent = toClientSettings({ ...DEFAULT_SETTINGS, ...secret, houseName: "House" });
  assert.deepEqual(Object.keys(secret).filter((k) => sent[k as keyof typeof secret] !== ""), []);
  assert.equal(sent.houseName, "House");
});
