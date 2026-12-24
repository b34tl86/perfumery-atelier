import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

test("the action asks for a session first and never writes", () => {
  const source = readFileSync(new URL("../src/app/actions/assistant.ts", import.meta.url), "utf8");
  const session = source.indexOf("await requireSession()");
  assert.ok(session >= 0 && session < source.indexOf("safeParse"));
  assert.doesNotMatch(source, /\.(insert|update|delete)\(|revalidate/);
});
