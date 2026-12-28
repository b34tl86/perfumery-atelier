import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { unstable_doesMiddlewareMatch } from "next/experimental/testing/server";
import { config } from "../src/proxy";
import { qrSvg } from "../src/lib/qr";
import { nextStep, safeNext } from "../src/lib/signInStep";

const read = (...p: string[]) => fs.readFileSync(path.join(__dirname, "..", "src", ...p), "utf8");
const actions = read("app", "login", "actions.ts");
const auth = read("lib", "auth.ts");
const continueSource = read("lib", "continueSignIn.ts");

/** The text of one top-level function, up to the brace that closes it. */
function body(source: string, name: string): string {
  const start = source.search(new RegExp(`(function|const) ${name}\\b`));
  assert.ok(start > -1, `${name} exists`);
  return source.slice(start, source.indexOf("\n}", start));
}

/** Every piece of text is there, each after the one before. */
function inOrder(text: string, parts: string[]) {
  let from = 0;
  for (const part of parts) {
    const at = text.indexOf(part, from);
    assert.ok(at > -1, `${part} comes next`);
    from = at + part.length;
  }
}

test("who is asked for a code", () => {
  const on = new Date();
  assert.equal(nextStep({ role: "member", totpEnabledAt: on, twoStepRequired: false }), "verify", "whoever has it on is always asked");
  assert.equal(nextStep({ role: "member", totpEnabledAt: null, twoStepRequired: true }), "setup");
  assert.equal(nextStep({ role: "member", totpEnabledAt: null, twoStepRequired: false }), "done");
  assert.equal(nextStep({ role: "owner", totpEnabledAt: null, twoStepRequired: false }), "setup", "never optional for the superadmin");
  assert.equal(nextStep({ role: "owner", totpEnabledAt: on, twoStepRequired: true }), "verify");
});

test("after signing in, only a page of this app opens, and never a sign-in page", () => {
  const good = ["/", "/formulas", "/formulas?id=1", "/formulas/a%20b?next=//evil.example&q=a%2Fb"];
  for (const path of good) assert.equal(safeNext(path), path);
  const bad = [
    "/x/..//evil.example",
    "/.//evil.example/a",
    "/.\\/evil.example",
    "/x/..\\\\evil.example",
    "/%2e//evil.example",
    "", "formulas", "//evil.example", "/\\evil.example", "/\t/evil.example", "https://evil.example", "/login", "/login/verify?next=/", "/login/setup", "/invite", "/register", "/reset",
  ];
  for (const path of bad) assert.equal(safeNext(path), "/", JSON.stringify(path));
  for (const path of [...good, ...bad]) {
    assert.equal(new URL(safeNext(path), "https://atelier.example/login").origin, "https://atelier.example", JSON.stringify(path));
  }
});

test("a right password never starts a session by itself", () => {
  for (const name of ["signIn", "register", "resetPassword"]) {
    const text = body(actions, name);
    assert.ok(text.includes("continueSignIn("), `${name} goes on to the second step`);
    assert.ok(!text.includes("startSession("), `${name} starts no session`);
    assert.ok(!text.includes("recordSignIn("), `${name} does not reset the failure count`);
  }
  inOrder(body(continueSource, "continueSignIn"), [
    "user.disabledAt",
    'redirect("/login")',
    'step === "done"',
    "recordSignIn(",
    "startSession(",
    "redirect(",
    "ensureTotpSecret(",
    "startPending(",
  ]);
});

test("a switched-off account is told the same as a wrong password", () => {
  assert.match(body(actions, "signIn"), /if \(!\(await verifyPassword\([^)]*\)\) \|\| user\.disabledAt\) \{\s*await recordFailedSignIn/);
});

test("a code is counted before it is matched, and is used up before the session starts", () => {
  const verify = body(actions, "verifyCode");
  inOrder(verify, ["pendingUser()", "totpEnabledAt", "claimCodeAttempt(", '"wait"', "spendCode(", '"wrong"', "recordSignIn(", "startSession(", "redirect(safeNext("]);
  inOrder(body(actions, "spendCode"), ["matchTotp(", "spendTotpStep(", "matchRecovery(", "spendRecovery("]);
  assert.ok(!verify.includes("recordFailedSignIn("), "a wrong code is not counted twice");
  const setup = body(actions, "finishSetup");
  inOrder(setup, ["pendingUser()", "totpEnabledAt", "lockedUntil", "matchTotp(", "enableTotp(", "recordFailedSignIn(", "recordSignIn(", "startSession(", "redirect(safeNext("]);
  assert.ok(!setup.includes("matchRecovery"), "a recovery code does not prove the authenticator works");
});

test("the pending step is tied to the account as it is now", () => {
  const pending = body(auth, "pendingUser");
  assert.ok(pending.includes("readPending("));
  assert.ok(pending.includes("user.sessionVersion !== claims.sessionVersion"));
  assert.ok(pending.includes("user.disabledAt"));
  assert.ok(body(auth, "startSession").includes("delete({ name: PENDING_COOKIE, path: PENDING_PATH })"));
  assert.ok(body(auth, "startPending").includes("cookieOptions(PENDING_PATH, PENDING_MAX_AGE_S)"));
  const options = body(auth, "cookieOptions");
  for (const part of ["httpOnly: true", 'secure: process.env.NODE_ENV === "production"', 'sameSite: "lax"']) assert.ok(options.includes(part), part);
  const current = body(auth, "currentUser");
  assert.ok(current.includes("user.disabledAt") && current.includes('nextStep(user) === "setup"'));
});

test("resetting with the setup code is the superadmin's only, and says so to nobody", () => {
  const reset = body(actions, "resetPassword");
  // The password's own faults come first, or only the superadmin's email would ever show them.
  inOrder(reset, ["setupCodeMatches(", "passwordProblem(", "error=mismatch", "findUserByEmail(", 'role !== "owner"', "setPassword(", "clearTotp(", "continueSignIn("]);
  assert.ok(!reset.includes("error=email"));
});

test("signed-out visitors reach the sign-in pages and nothing beside them", () => {
  const guarded = (url: string) => unstable_doesMiddlewareMatch({ config, nextConfig: {}, url });
  for (const url of ["/login", "/login/verify", "/login/setup", "/invite", "/register", "/reset", "/lamp/desk-off.jpg", "/lamp/chain.png"]) assert.equal(guarded(url), false, url);
  for (const url of ["/", "/settings", "/login/other", "/login/verify/more", "/login/setup2", "/invite/other", "/invited", "/lamp", "/lamp/x/y.jpg"]) assert.equal(guarded(url), true, url);
});

test("the QR code is one drawing with a clear edge", () => {
  const svg = qrSvg("otpauth://totp/x");
  assert.ok(svg.startsWith("<svg"));
  assert.ok(svg.includes('viewBox="0 0 '));
  assert.ok(!svg.includes("otpauth"), "the text is only in the squares");
});
