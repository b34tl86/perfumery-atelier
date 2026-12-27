import assert from "node:assert/strict";
import test from "node:test";
import {
  authConfigured,
  issueSession,
  readSession,
  setupCodeConfigured,
  setupCodeMatches,
} from "../src/lib/session";
import { hashPassword, passwordProblem, verifyAgainstNothing, verifyPassword } from "../src/lib/password";

const SECRET = "test-only-secret-0123456789abcdef0123456789";
const CODE = "test-only-setup-code";
const configure = (secret?: string, code?: string) => {
  if (secret === undefined) delete process.env.AUTH_SECRET;
  else process.env.AUTH_SECRET = secret;
  if (code === undefined) delete process.env.ATELIER_SETUP_CODE;
  else process.env.ATELIER_SETUP_CODE = code;
};
const claims = { userId: "mabc123xyz", sessionVersion: 3 };

test("no session can be issued or read without a long enough secret", () => {
  configure();
  assert.equal(authConfigured(), false);
  assert.equal(issueSession(claims), null);
  configure("short");
  assert.equal(authConfigured(), false);
  assert.equal(issueSession(claims), null);
  configure(SECRET);
  const token = issueSession(claims)!;
  configure();
  assert.equal(readSession(token), null);
});

test("a session carries its user and version until it expires", () => {
  configure(SECRET);
  const now = Date.UTC(2026, 9, 8);
  const token = issueSession(claims, now)!;
  assert.deepEqual(readSession(token, now), claims);
  assert.equal(readSession(token, now + 31 * 24 * 60 * 60 * 1000), null);
});

test("a session cannot be altered or forged", () => {
  configure(SECRET);
  const now = Date.UTC(2026, 9, 8);
  const parts = issueSession(claims, now)!.split(".");
  const swap = (i: number, v: string) => parts.map((p, j) => (j === i ? v : p)).join(".");
  assert.equal(readSession(swap(1, "someoneelse"), now), null);
  assert.equal(readSession(swap(2, "4"), now), null);
  assert.equal(readSession(swap(3, String(Number(parts[3]) + 1)), now), null);
  assert.equal(readSession(swap(5, parts[5].slice(0, -2) + "AA"), now), null);
  assert.equal(readSession(parts.slice(0, 5).join("."), now), null);
  for (const junk of [undefined, null, "", "v3.a.1.9999999999.AAAA.AAAA", "v2.a.1.9999999999.AAAA.AAAA", "v1.9999999999.AAAA.AAAA", "x".repeat(500)]) {
    assert.equal(readSession(junk, now), null);
  }
  configure(`${SECRET}-rotated`);
  assert.equal(readSession(parts.join("."), now), null);
  assert.equal(issueSession({ userId: "has.dot", sessionVersion: 1 }), null);
});

test("the setup code must be configured, long enough, and exact", () => {
  configure(SECRET);
  assert.equal(setupCodeConfigured(), false);
  assert.equal(setupCodeMatches(""), false);
  configure(SECRET, "short");
  assert.equal(setupCodeConfigured(), false);
  assert.equal(setupCodeMatches("short"), false);
  configure(SECRET, CODE);
  assert.equal(setupCodeMatches(CODE), true);
  assert.equal(setupCodeMatches(`${CODE} `), false);
  configure(undefined, CODE);
  assert.equal(setupCodeMatches(CODE), false);
});

test("passwords are stored as salted scrypt and only the right one verifies", async () => {
  const a = await hashPassword("correct horse battery staple");
  const b = await hashPassword("correct horse battery staple");
  assert.match(a, /^scrypt\$131072\$8\$1\$[\w-]{22}\$[\w-]{43}$/);
  assert.notEqual(a, b);
  assert.equal(await verifyPassword("correct horse battery staple", a), true);
  assert.equal(await verifyPassword("correct horse battery stapl", a), false);
  assert.equal(await verifyPassword("", a), false);
  assert.equal(await verifyAgainstNothing("anything"), false);
});

test("a malformed stored password never verifies", async () => {
  for (const stored of ["", "plain", "scrypt$1$8$1$c2FsdA$aGFzaA", "scrypt$1073741824$8$1$c2FsdA$aGFzaGhhc2hoYXNoaGFzaA", "bcrypt$131072$8$1$c2FsdA$aGFzaA"]) {
    assert.equal(await verifyPassword("anything", stored), false);
  }
});

test("the password rule is length, not symbols", () => {
  assert.equal(passwordProblem("short", "a@b.co"), "short");
  assert.equal(passwordProblem("x".repeat(129), "a@b.co"), "long");
  assert.equal(passwordProblem("Owner@Example.com", "owner@example.com"), "same");
  assert.equal(passwordProblem("twelve chars", "a@b.co"), null);
  assert.equal(passwordProblem("four random plain words", "a@b.co"), null);
});
