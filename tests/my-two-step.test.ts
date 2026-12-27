import assert from "node:assert/strict";
import test from "node:test";
import { recoveryCodes, totpCode } from "../src/lib/totp";

/*
 * Turning two-step on and off and moving it to a new phone, called with
 * stand-ins for the request and the database. All three work on whoever is
 * signed in, whatever is sent.
 */

const SECRET = "JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP";
const code = () => totpCode(SECRET, Math.floor(Date.now() / 30_000));
const stub = (name: string, exports: object) => {
  const id = require.resolve(name);
  require.cache[id] = { id, filename: id, loaded: true, exports } as NodeJS.Module;
};
const base = { id: "ann", email: "ann@example.invalid", role: "member", passwordHash: "right", lockedUntil: null as Date | null, totpEnabledAt: new Date() as Date | null, twoStepRequired: false, totpSecret: SECRET, sessionVersion: 1 };
let user = { ...base };
let signedIn = true;
let log: string[] = [];
let attempts = true;
let unused = true;
let ip = 0;
const note = (name: string, answer?: unknown) => async (arg?: { id: string } | string) => {
  log.push(name);
  if (arg) assert.equal(typeof arg === "string" ? arg : arg.id, "ann", `${name} works on whoever is signed in`);
  return answer;
};
stub("server-only", {});
stub("next/headers", { headers: async () => new Headers({ "x-forwarded-for": `10.0.0.${ip}` }), cookies: async () => ({ delete: () => log.push("session deleted"), get: () => undefined }) });
stub("next/navigation", { redirect: (to: string) => { throw new Error(`redirect ${to}`); } });
stub("../src/lib/auth", { currentUser: async () => (signedIn ? { id: "ann" } : null), pendingUser: async () => null, startSession: note("session"), startPending: note("pending") });
stub("../src/lib/continueSignIn", { continueSignIn: note("continue") });
stub("../src/lib/password", { verifyPassword: async (typed: string, stored: string) => (log.push("password"), typed === stored), hashPassword: async () => "", passwordProblem: () => null, verifyAgainstNothing: async () => false });
// eslint-disable-next-line @typescript-eslint/no-require-imports
stub("../src/lib/totp", { ...(require("../src/lib/totp") as object), openSecret: (sealed: string) => sealed });
stub("../src/lib/users", {
  findUserById: async () => user, claimCodeAttempt: note("claim", undefined), recordSignIn: note("cleared"), clearTotp: note("off", 2), ensureTotpSecret: note("secret", SECRET),
  spendTotpStep: async () => (log.push("spent"), unused), spendRecovery: async () => (log.push("spent recovery"), unused), recordFailedSignIn: note("failed"),
  Email: {}, normalEmail: (v: string) => v,
});
// eslint-disable-next-line @typescript-eslint/no-require-imports
const users = require("../src/lib/users") as { claimCodeAttempt: () => Promise<boolean> };
users.claimCodeAttempt = async () => (log.push("claim"), attempts);
type Action = (data?: FormData) => Promise<{ ok: boolean; message: string }>;
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { startTwoStep, stopTwoStep, moveAuthenticator } = require("../src/app/login/actions") as Record<string, Action>;

const form = (password: string, typed: string) => {
  const data = new FormData();
  data.set("currentPassword", password);
  data.set("code", typed);
  data.set("id", "somebody-else");
  return data;
};
const start = (over: Partial<typeof base> = {}) => {
  user = { ...base, ...over };
  [signedIn, attempts, unused, log] = [true, true, true, []];
  ip++;
};

test("nobody signed in gets anywhere", async () => {
  for (const action of [startTwoStep, stopTwoStep, moveAuthenticator]) {
    start();
    signedIn = false;
    await assert.rejects(action(form("right", code())), /redirect \/login$/);
    assert.deepEqual(log, []);
  }
});

test("turning two-step off needs the password and a code, counted first and used up", async () => {
  start();
  assert.equal((await stopTwoStep(form("right", code()))).ok, true);
  assert.deepEqual(log, ["claim", "password", "spent", "cleared", "off", "session"]);
  start();
  assert.equal((await stopTwoStep(form("right", recoveryCodes(SECRET)[2]))).ok, true);
  assert.ok(log.includes("spent recovery"));
});

test("moving to a new phone leaves nothing signed in until setup is finished", async () => {
  for (const typed of [code(), recoveryCodes(SECRET)[0]]) {
    start({ role: "owner", twoStepRequired: true });
    await assert.rejects(moveAuthenticator(form("right", typed)), /redirect \/login\/setup$/);
    assert.deepEqual(log.slice(-4), ["off", "secret", "pending", "session deleted"]);
    assert.ok(!log.includes("session"));
  }
});

test("wrong guesses change nothing, and are counted before they are looked at", async () => {
  for (const action of [stopTwoStep, moveAuthenticator]) {
    start();
    assert.equal((await action(form("wrong", code()))).ok, false);
    assert.deepEqual(log, ["claim", "password"], "a wrong password uses no code up");
    start();
    assert.equal((await action(form("right", "000"))).ok, false);
    assert.deepEqual(log, ["claim", "password"]);
    start();
    unused = false;
    assert.equal((await action(form("right", code()))).ok, false, "a code that was used already");
    assert.ok(!log.includes("off") && !log.includes("cleared"));
    start();
    attempts = false;
    assert.match((await action(form("right", code()))).message, /Wait fifteen minutes/);
    assert.deepEqual(log, ["claim"], "a paused account is refused before anything is checked");
  }
});

test("two-step cannot be turned off where it is required, nor for the superadmin", async () => {
  for (const over of [{ twoStepRequired: true }, { role: "owner" }]) {
    start(over);
    const answer = await stopTwoStep(form("right", code()));
    assert.equal(answer.ok, false);
    assert.match(answer.message, /required/);
    assert.deepEqual(log, []);
  }
});

test("turning it on starts setup, and does nothing for somebody who has it", async () => {
  start({ totpEnabledAt: null });
  await assert.rejects(startTwoStep(), /redirect \/login\/setup$/);
  assert.deepEqual(log, ["secret", "pending"]);
  start();
  await assert.rejects(startTwoStep(), /redirect \/settings$/);
  assert.deepEqual(log, [], "the secret in use is never shown again");
  for (const action of [stopTwoStep, moveAuthenticator]) {
    start({ totpEnabledAt: null });
    assert.equal((await action(form("right", code()))).ok, false);
    assert.deepEqual(log, []);
  }
});
