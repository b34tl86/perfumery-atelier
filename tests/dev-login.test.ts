import assert from "node:assert/strict";
import test from "node:test";
import { devLoginEnabled } from "../src/lib/session";

const env = process.env as Record<string, string | undefined>;

test("the local dev sign-in is only ever on under next dev with the opt-in", () => {
  const saved = { ...env };
  env.AUTH_SECRET = "x".repeat(32);
  env.ATELIER_DEV_LOGIN = "1";
  env.NODE_ENV = "development";
  assert.equal(devLoginEnabled(), true);
  env.NODE_ENV = "production";
  assert.equal(devLoginEnabled(), false, "never in a production build");
  env.NODE_ENV = "development";
  env.ATELIER_DEV_LOGIN = undefined;
  assert.equal(devLoginEnabled(), false, "never without the opt-in");
  Object.assign(env, saved);
});
