import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";
import { issuePending, issueSession, readPending, readSession } from "../src/lib/session";
import { issueNewPhone, newTotpSecret, openSecret, readNewPhone, recoveryCodes, sealSecret, totpCode } from "../src/lib/totp";

/*
 * Turning two-step on and off and moving it to a new phone. The real cookies
 * and checks, with stand-ins for the request and the database. All of it works
 * on whoever is signed in, whatever is sent.
 */

process.env.AUTH_SECRET = "test-only-secret-0123456789abcdef0123456789";
const SECRET = "JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP";
const code = (secret = SECRET) => totpCode(secret, Math.floor(Date.now() / 30_000));
const stub = (name: string, exports: object) => {
  const id = require.resolve(name);
  require.cache[id] = { id, filename: id, loaded: true, exports } as NodeJS.Module;
};
const base = {
  id: "ann", email: "ann@example.invalid", name: "Ann", role: "member", permissions: "{}", passwordHash: "right", sessionVersion: 1, disabledAt: null as Date | null, lastLoginAt: null as Date | null,
  failedAttempts: 0, paused: false, twoStepRequired: false, totpEnabledAt: new Date() as Date | null, totpSecret: SECRET as string | null, totpLastStep: 0, recoveryUsed: 0,
};
let user = { ...base };
let log: string[] = [];
let ip = 0;
const jar = new Map<string, string>();
const SESSION = "atelier_session", PENDING = "atelier_signin", PHONE = "atelier_new_phone";

stub("server-only", {});
stub("next/headers", {
  headers: async () => new Headers({ "x-forwarded-for": `10.0.0.${ip}` }),
  cookies: async () => ({
    get: (name: string) => (jar.has(name) ? { value: jar.get(name) } : undefined),
    set: (name: string, value: string, options: { httpOnly: boolean; path: string; maxAge: number }) => {
      assert.ok(options.httpOnly);
      if (name === PHONE) assert.deepEqual([options.path, options.maxAge], ["/login", 900]);
      jar.set(name, value);
    },
    delete: (cookie: string | { name: string }) => jar.delete(typeof cookie === "string" ? cookie : cookie.name),
  }),
});
stub("next/navigation", { redirect: (to: string) => { throw new Error(`redirect ${to}`); } });
stub("../src/lib/continueSignIn", { continueSignIn: async () => {} });
stub("../src/lib/password", { verifyPassword: async (typed: string, stored: string) => (log.push("password"), typed === stored), hashPassword: async () => "", passwordProblem: () => null, verifyAgainstNothing: async () => false });
// eslint-disable-next-line @typescript-eslint/no-require-imports
stub("../src/lib/totp", { ...(require("../src/lib/totp") as object), openSecret: (sealed: string) => sealed });
const mine = (id: string) => assert.equal(id, "ann", "only whoever is signed in");
stub("../src/lib/users", {
  findUserById: async (id: string) => (id === user.id ? { ...user, lockedUntil: null } : null),
  claimCodeAttempt: async (id: string) => (mine(id), log.push("claim"), !user.paused && (user.failedAttempts++, true)),
  clearFailedAttempts: async (id: string) => (mine(id), log.push("cleared"), void (user.failedAttempts = 0)),
  recordSignIn: async () => (log.push("signed in"), void (user.lastLoginAt = new Date())),
  recordFailedSignIn: async () => void log.push("failed"),
  spendTotpStep: async (_: string, step: number) => (log.push("spent"), step > user.totpLastStep && ((user.totpLastStep = step), true)),
  spendRecovery: async (_: string, i: number) => (log.push("spent recovery"), !(user.recoveryUsed & (1 << i)) && ((user.recoveryUsed |= 1 << i), true)),
  clearTotp: async (id: string) => (mine(id), log.push("off"), Object.assign(user, { totpEnabledAt: null, totpSecret: null, totpLastStep: 0, recoveryUsed: 0 }), ++user.sessionVersion),
  replaceTotp: async (id: string, version: number, secret: string, step: number) =>
    (mine(id), log.push("replaced"), version !== user.sessionVersion || user.disabledAt ? null : (Object.assign(user, { totpSecret: secret, totpEnabledAt: new Date(), totpLastStep: step, recoveryUsed: 0, failedAttempts: 0 }), ++user.sessionVersion)),
  enableTotp: async (id: string, step: number) => (mine(id), log.push("enabled"), Object.assign(user, { totpEnabledAt: new Date(), totpLastStep: step }), ++user.sessionVersion),
  Email: {}, normalEmail: (v: string) => v,
});
type Answer = { ok?: boolean; message?: string; error?: string };
// eslint-disable-next-line @typescript-eslint/no-require-imports
const login = require("../src/app/login/actions") as Record<"startTwoStep" | "stopTwoStep" | "moveAuthenticator", (data: FormData) => Promise<Answer>> & Record<"finishSetup" | "verifyCode", (previous: object, data: FormData) => Promise<Answer>>;
const { startTwoStep, stopTwoStep, moveAuthenticator } = login;
// eslint-disable-next-line @typescript-eslint/no-require-imports
const auth = require("../src/lib/auth") as { newPhoneUser: () => Promise<{ secret: string } | null>; startPending: (u: typeof base) => Promise<void> };

const form = (password: string, typed: string) => {
  const data = new FormData();
  data.set("currentPassword", password);
  data.set("code", typed);
  data.set("id", "somebody-else");
  return data;
};
const finish = (typed: string) => login.finishSetup({}, form("", typed));
const start = (over: Partial<typeof base> = {}) => {
  user = { ...base, ...over };
  log = [];
  jar.clear();
  jar.set(SESSION, issueSession({ userId: "ann", sessionVersion: user.sessionVersion })!);
  ip++;
};
const OFF = { totpEnabledAt: null, totpSecret: null };
const account = () => { const { totpSecret, totpEnabledAt, recoveryUsed, sessionVersion } = user; return { totpSecret, totpEnabledAt, recoveryUsed, sessionVersion }; };
/** Starts a move, or turning it on, and gives the new secret the setup page shows. */
const begin = async (over: Partial<typeof base> = {}) => {
  start(over);
  await assert.rejects(user.totpEnabledAt ? moveAuthenticator(form("right", code())) : startTwoStep(form("right", "")), /redirect \/login\/setup$/);
  return (await auth.newPhoneUser())!.secret;
};

test("nobody signed in gets anywhere", async () => {
  for (const action of [startTwoStep, stopTwoStep, moveAuthenticator]) {
    start();
    jar.delete(SESSION);
    await assert.rejects(action(form("right", code())), /redirect \/login$/);
    assert.deepEqual(log, []);
  }
});

test("turning two-step off needs the password and a code, counted first and used up", async () => {
  start();
  assert.equal((await stopTwoStep(form("right", code()))).ok, true);
  assert.deepEqual(log, ["claim", "password", "spent", "cleared", "off"]);
  assert.equal(readSession(jar.get(SESSION))?.sessionVersion, 2, "still signed in here");
  assert.equal(user.lastLoginAt, null, "this is not a sign-in");
  start();
  assert.equal((await stopTwoStep(form("right", recoveryCodes(SECRET)[2]))).ok, true);
  assert.ok(log.includes("spent recovery"));
});

test("wrong guesses change nothing, and are counted before they are looked at", async () => {
  for (const action of [startTwoStep, stopTwoStep, moveAuthenticator]) {
    const over = action === startTwoStep ? OFF : {};
    start(over);
    const before = account();
    assert.equal((await action(form("wrong", code()))).ok, false);
    assert.deepEqual(log, ["claim", "password"], "a wrong password uses no code up");
    assert.equal(user.failedAttempts, 1);
    assert.ok(!jar.has(PHONE));
    start({ ...over, paused: true });
    assert.match((await action(form("right", code()))).message!, /Wait fifteen minutes/);
    assert.deepEqual(log, ["claim"], "a paused account is refused before anything is checked");
    if (action !== startTwoStep) {
      start();
      assert.equal((await action(form("right", "000"))).ok, false);
      assert.deepEqual(log, ["claim", "password"]);
      start({ totpLastStep: Number.MAX_SAFE_INTEGER });
      assert.equal((await action(form("right", code()))).ok, false, "a code that was used already");
      assert.ok(!log.includes("cleared") && !jar.has(PHONE));
    }
    assert.deepEqual({ ...account(), totpEnabledAt: before.totpEnabledAt }, before);
  }
});

test("two-step cannot be turned off where it is required, nor for the superadmin", async () => {
  for (const over of [{ twoStepRequired: true }, { role: "owner" }]) {
    start(over);
    const answer = await stopTwoStep(form("right", code()));
    assert.equal(answer.ok, false);
    assert.match(answer.message!, /required/);
    assert.deepEqual(log, []);
  }
});

test("turning it on starts setup, and does nothing for somebody who has it", async () => {
  await begin(OFF);
  assert.deepEqual(log, ["claim", "password", "cleared"]);
  assert.deepEqual(account(), { ...OFF, recoveryUsed: 0, sessionVersion: 1 }, "nothing is stored yet");
  start();
  await assert.rejects(startTwoStep(form("right", "")), /redirect \/settings$/);
  assert.deepEqual(log, [], "the secret in use is never shown again");
  for (const action of [stopTwoStep, moveAuthenticator]) {
    start(OFF);
    assert.equal((await action(form("right", code()))).ok, false);
    assert.deepEqual(log, []);
  }
});

test("every start makes a new secret", async () => {
  const seen = [await begin(OFF), await begin(OFF), await begin(), await begin(), SECRET];
  assert.equal(new Set(seen).size, 5);
});

test("a move that is given up changes nothing: still signed in, and the old codes work", async () => {
  for (const typed of [code(), recoveryCodes(SECRET)[0]]) {
    start({ role: "owner", twoStepRequired: true });
    const { totpEnabledAt } = user;
    await assert.rejects(moveAuthenticator(form("right", typed)), /redirect \/login\/setup$/);
    assert.deepEqual([user.totpSecret, user.totpEnabledAt, user.sessionVersion], [SECRET, totpEnabledAt, 1]);
    assert.ok(readSession(jar.get(SESSION)));
    await auth.startPending(user);
    assert.ok(!jar.has(PHONE), "signing in afresh gives the move up");
    await assert.rejects(login.verifyCode({}, form("", recoveryCodes(SECRET)[5])), /redirect \/$/);
  }
});

test("the first right code from the new phone replaces the old one, and the old codes stop", async () => {
  for (const over of [{ recoveryUsed: 5 }, { role: "owner" }, OFF]) {
    const secret = await begin(over);
    log = [];
    assert.deepEqual(await finish(code(SECRET)), { error: "wrong" }, "the old phone does not finish it");
    assert.deepEqual(await finish(recoveryCodes(secret)[0]), { error: "wrong" }, "nor a recovery code");
    assert.deepEqual(log, ["claim", "claim"], "each counted, and nothing changed");
    await assert.rejects(finish(code(secret)), /redirect \/settings$/);
    assert.deepEqual([user.totpSecret, user.recoveryUsed, user.sessionVersion, user.failedAttempts], [secret, 0, 2, 0]);
    assert.ok(user.totpEnabledAt && user.totpLastStep > 0);
    assert.deepEqual([...jar.keys()], [SESSION], "the cookie is gone");
    assert.equal(readSession(jar.get(SESSION))?.sessionVersion, 2);
    assert.equal(user.lastLoginAt, null);
    await auth.startPending(user);
    assert.deepEqual(await login.verifyCode({}, form("", recoveryCodes(SECRET)[5])), { error: "wrong" });
    assert.deepEqual(await login.verifyCode({}, form("", code(secret))), { error: "wrong" }, "the code that finished it is used up");
  }
});

test("guesses while finishing are counted first and paused", async () => {
  const secret = await begin();
  user.paused = true;
  log = [];
  assert.deepEqual(await finish(code(secret)), { error: "wait" });
  assert.deepEqual(log, ["claim"]);
});

test("a password alone never sees or finishes a move", async () => {
  const secret = await begin();
  jar.set(PENDING, issuePending({ userId: "ann", sessionVersion: 1 })!);
  jar.delete(SESSION);
  assert.equal(await auth.newPhoneUser(), null);
  await assert.rejects(finish(code(secret)), /redirect \/login\/verify$/);
  assert.equal(user.totpSecret, SECRET);
  jar.delete(PENDING);
  assert.deepEqual(await finish(code(secret)), { error: "expired" });
});

test("anything that changes the account in between makes the move useless", async () => {
  for (const change of [{ sessionVersion: 2 }, { disabledAt: new Date() }, { id: "gone" }]) {
    const secret = await begin();
    Object.assign(user, change);
    assert.equal(await auth.newPhoneUser(), null);
    assert.deepEqual(await finish(code(secret)), { error: "expired" });
    // Signed in again since, with the cookie still there.
    if (change.sessionVersion) jar.set(SESSION, issueSession({ userId: "ann", sessionVersion: 2 })!);
    assert.deepEqual(await finish(code(secret)), { error: "expired" });
    assert.equal(user.totpSecret, SECRET);
  }
});

test("of two finishes at once, one wins", async () => {
  const secret = await begin();
  const saved = new Map(jar);
  const results = await Promise.allSettled([finish(code(secret)), finish(code(secret))]);
  assert.equal(results.filter((r) => r.status === "rejected" && /redirect \/settings/.test(String(r.reason))).length, 1);
  assert.equal(user.sessionVersion, 2);
  saved.forEach((v, k) => jar.set(k, v));
  assert.deepEqual(await finish(code(secret)), { error: "expired" }, "nor a second time later");
});

test("the new phone's cookie is for one account, as it is, for 15 minutes, and is nothing else", () => {
  const claims = { userId: "ann", sessionVersion: 1 };
  const now = Date.now();
  const secret = newTotpSecret();
  const token = issueNewPhone(claims, secret, now);
  assert.ok(!token.includes(secret));
  assert.equal(readNewPhone(token, claims, now + 899_000), secret);
  assert.equal(readNewPhone(token, claims, now + 900_000), null);
  assert.equal(readNewPhone(token, { ...claims, userId: "bob" }, now), null);
  assert.equal(readNewPhone(token, { ...claims, sessionVersion: 2 }, now), null);
  assert.equal(readSession(token, now), null);
  assert.equal(readPending(token, now), null);
  assert.equal(openSecret(token), null, "nor a stored secret");
  for (const other of [undefined, "", "x", issueSession(claims, now)!, issuePending(claims, now)!, sealSecret(secret), `${token.slice(0, -1)}${token.endsWith("A") ? "B" : "A"}`]) assert.equal(readNewPhone(other, claims, now), null);
});

test("going on to setup is not shown as a lost connection", () => {
  const panel = readFileSync(join(__dirname, "..", "src", "components", "TwoStepPanel.tsx"), "utf8");
  assert.match(panel, /\.catch\(\(err\) => \{[^}]*unstable_rethrow\(err\);[^}]*could not be reached/);
});
