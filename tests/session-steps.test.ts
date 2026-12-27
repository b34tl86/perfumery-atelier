import assert from "node:assert/strict";
import test from "node:test";
import { issuePending, issueSession, readPending, readSession } from "../src/lib/session";

process.env.AUTH_SECRET = "test-only-secret-0123456789abcdef0123456789";
const claims = { userId: "u1", sessionVersion: 1 };
const now = Date.UTC(2026, 11, 27);

test("a pending sign-in lasts 15 minutes and is not a session", () => {
  assert.deepEqual(readPending(issuePending(claims, now), now), claims);
  assert.equal(readPending(issuePending(claims, now), now + 901_000), null);
  assert.equal(readSession(issuePending(claims, now), now), null, "a right password alone is not a session");
  assert.equal(readPending(issueSession(claims, now), now), null);
});

test("sessions from before two-step end", () => {
  assert.ok(issueSession(claims, now)!.startsWith("v3."));
});
