// Checks accounts and one-time links against a real database, which must be a
// separate Neon branch and never the live one. Put its address in .env.check
// as CHECK_DATABASE_URL, or in the environment, then run from the project folder:
//   npx tsx --conditions=react-server scripts/check-accounts.ts
//
// It applies scripts/add-invited-users.sql, works on throwaway accounts at
// example.invalid, and removes them at the end. There can be only one owner, so
// what changes an owner is checked on one made in a throwaway schema. It prints no address, token or
// secret: an unexpected error is reported by its name and code only, because
// database errors can carry the address and the values sent.
import { randomBytes } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { parseEnv } from "node:util";
import { neon } from "@neondatabase/serverless";

class CheckFailed extends Error {}

const LIVE_FILES = [".env.local", "../perfumery-atelier/.env.local"];

const readEnv = (file: string) => (existsSync(file) ? parseEnv(readFileSync(file, "utf8")) : {});

/** The database's own name, the first part of the host, the same with and without "-pooler". */
function endpoint(url: string | undefined): string | null {
  try {
    const name = new URL(url ?? "").hostname.toLowerCase().split(".")[0].replace(/-pooler$/, "");
    return name || null;
  } catch {
    return null;
  }
}

/** The address to test on, once it is certain that it is not the live one. */
function safeAddress(): string {
  const url = process.env.CHECK_DATABASE_URL || readEnv(".env.check").CHECK_DATABASE_URL;
  const target = endpoint(url);
  if (!url || !target) throw new CheckFailed("CHECK_DATABASE_URL is missing or is not an address. Nothing was run.");

  // Every file found counts, so a test address in one cannot hide the live one in the other.
  const live = LIVE_FILES.map((file) => endpoint(readEnv(file).DATABASE_URL)).filter((name) => name !== null);
  if (!live.length) throw new CheckFailed("No live DATABASE_URL found to compare with. Nothing was run.");
  if (live.includes(target)) throw new CheckFailed("CHECK_DATABASE_URL is the live database. Nothing was run.");
  return url;
}

/**
 * Sends every query to tables in this schema until the returned function is
 * called. The app's functions name no schema, and each request is a session of
 * its own, so the search path is set inside each request, in its transaction.
 */
function workInSchema(schema: string): () => void {
  const real = globalThis.fetch;
  globalThis.fetch = async (input, init) => {
    const body = JSON.parse(String(init?.body));
    const setPath = { query: "select set_config('search_path', $1, true)", params: [schema] };
    const queries = [setPath, ...(body.queries ?? [body])];
    const response = await real(input, { ...init, body: JSON.stringify({ queries }) });
    if (!response.ok) return response;
    const results = (await response.json()).results.slice(1);
    return Response.json(body.queries ? { results } : results[0]);
  };
  return () => {
    globalThis.fetch = real;
  };
}

let step = "starting";

function check(what: string, ok: boolean) {
  step = `after: ${what}`;
  if (!ok) throw new CheckFailed(`Failed: ${what}`);
  console.log(`ok  ${what}`);
}

async function main() {
  const url = safeAddress();
  process.env.DATABASE_URL = url;
  process.env.AUTH_SECRET = randomBytes(32).toString("hex");

  const db = neon(url);
  step = "applying add-invited-users.sql";
  const apply = async (file: string) => {
    const statements = readFileSync(`scripts/${file}`, "utf8").replace(/--.*$/gm, "").split(";");
    for (const statement of statements) if (statement.trim()) await db.query(statement);
  };
  // Twice, because it promises to be harmless the second time.
  await apply("add-invited-users.sql");
  await apply("add-invited-users.sql");

  const users = await import("../src/lib/users");
  const invites = await import("../src/lib/invites");
  const { openSecret } = await import("../src/lib/totp");

  const run = `check-${randomBytes(6).toString("hex")}`;
  const mail = (name: string) => `${run}-${name}@example.invalid`;
  const invite = (name: string, extra: { permissions?: string; twoStepRequired?: boolean } = {}) =>
    invites.createLink({ kind: "invite", email: mail(name), createdBy: run, ...extra });
  const accept = (token: string) => invites.acceptInvite({ token, name: "Check", passwordHash: "first" });
  const join = async (name: string) => {
    const user = await accept(await invite(name));
    if (!user) throw new CheckFailed(`Failed: ${name} could not join`);
    return user;
  };
  const reload = async (id: string) => {
    const user = await users.findUserById(id);
    if (!user) throw new CheckFailed("Failed: an account is missing");
    return user;
  };
  const throws = (work: Promise<unknown>) => work.then(() => false, () => true);
  /** Everything about the accounts that were here before, as one fingerprint. */
  const others = async () =>
    (await db.query(
      "select count(*)::int as n, md5(string_agg(u::text, '|' order by id)) as sum from users u where not starts_with(email, $1)",
      [run],
    ))[0];
  const before = JSON.stringify(await others());

  try {
    // ---- Links
    const permissions = '{"materials":"edit","feeds":"view"}';
    const first = await invite("race", { permissions, twoStepRequired: false });
    await invites.findLink("invite", first);
    check("looking at a link twice leaves it usable", (await invites.findLink("invite", first))?.email === mail("race"));
    check("an open invitation is listed", (await invites.listOpenInvites()).some((i) => i.email === mail("race")));
    check("an invitation does not work as a reset link", (await invites.findLink("reset", first)) === null);
    check(
      "accepting an invitation as a reset gives nothing",
      (await invites.acceptReset({ token: first, passwordHash: "x" })) === null,
    );

    const both = await Promise.all([accept(first), accept(first)]);
    const joined = both.filter((user) => user !== null);
    check("two people accepting at once make one account", joined.length === 1);
    const member = joined[0];
    check(
      "the account has exactly what the invitation said",
      member.permissions === permissions &&
        member.twoStepRequired === false &&
        member.role === "member" &&
        member.email === mail("race") &&
        member.name === "Check" &&
        member.passwordHash === "first",
    );
    check("a used link gives nothing", (await accept(first)) === null && !(await invites.findLink("invite", first)));
    check("a used invitation is not listed", !(await invites.listOpenInvites()).some((i) => i.email === mail("race")));

    const taken = await invite("race");
    check(
      "an invitation for an existing account is refused as an email in use",
      await accept(taken).then(() => false, users.isUniqueViolation),
    );
    check("and stays unused", (await invites.findLink("invite", taken)) !== null);

    const older = await invite("again");
    const newer = await invite("again");
    check("a second link ends the first", (await accept(older)) === null);
    const listed = (await invites.listOpenInvites()).find((i) => i.email === mail("again"));
    if (listed) await invites.cancelInvite(listed.id);
    check("a cancelled link gives nothing", (await accept(newer)) === null && !(await invites.findLink("invite", newer)));

    const late = await invite("late");
    await db.query("update account_links set expires_at = now() - interval '1 second' where created_by = $1 and email = $2", [
      run,
      mail("late"),
    ]);
    check("an expired link gives nothing", (await accept(late)) === null && !(await invites.findLink("invite", late)));
    check("a made-up link gives nothing", (await accept("nothing")) === null);

    // ---- Password reset
    await db.query("update users set failed_attempts = 4, locked_until = now() + interval '1 hour' where id = $1", [member.id]);
    const reset = await invites.createLink({ kind: "reset", email: member.email, createdBy: run });
    check("a reset link does not work as an invitation", (await accept(reset)) === null);
    const resets = await Promise.all(
      ["second", "third"].map((passwordHash) => invites.acceptReset({ token: reset, passwordHash })),
    );
    const changed = resets.filter((user) => user !== null);
    check(
      "a reset link works once, ends sessions and lifts the pause",
      changed.length === 1 &&
        changed[0].id === member.id &&
        changed[0].passwordHash !== "first" &&
        changed[0].sessionVersion === member.sessionVersion + 1 &&
        changed[0].failedAttempts === 0 &&
        changed[0].lockedUntil === null,
    );

    // createLink keeps one open link, but two calls at the same moment can leave more. Reopening makes that case.
    const several: string[] = [];
    for (let n = 0; n < 3; n++) {
      several.push(await invites.createLink({ kind: "reset", email: member.email, createdBy: run }));
    }
    await db.query(
      "update account_links set cancelled_at = null where created_by = $1 and email = $2 and kind = 'reset' and used_at is null",
      [run, member.email],
    );
    const usable = await Promise.all(several.map((token) => invites.findLink("reset", token)));
    check("three reset links are open for the next check", usable.every((link) => link !== null));
    const used = await Promise.all(
      several.slice(0, 2).map((token) => invites.acceptReset({ token, passwordHash: "fourth" })),
    );
    check("two reset links used at the same moment change the password once", used.filter(Boolean).length === 1);
    const left = await Promise.all(several.map((token) => invites.findLink("reset", token)));
    check("and none of the person's reset links stays open", left.every((link) => link === null));
    check("but an invitation is left alone", (await invites.findLink("invite", taken)) !== null);

    // ---- Two-step
    const id = (await join("codes")).id;
    const secrets = await Promise.all([users.ensureTotpSecret(id), users.ensureTotpSecret(id)]);
    check(
      "two tabs setting up see the same secret",
      secrets[0] === secrets[1] && (await users.ensureTotpSecret(id)) === secrets[0],
    );
    check("the secret is stored sealed", openSecret((await reload(id)).totpSecret ?? "") === secrets[0]);
    await db.query("update users set totp_secret = 'unreadable' where id = $1", [id]);
    check("an unreadable secret is replaced before two-step is on", (await users.ensureTotpSecret(id)) !== secrets[0]);

    const version = (await reload(id)).sessionVersion;
    check("turning two-step on ends sessions", (await users.enableTotp(id, 100)) === version + 1);
    check("it cannot be turned on twice", (await users.enableTotp(id, 101)) === null);
    check("the code that turned it on is used up", !(await users.spendTotpStep(id, 100)));
    const spends = await Promise.all([users.spendTotpStep(id, 101), users.spendTotpStep(id, 101)]);
    check("a code works once, even twice at the same moment", spends.filter(Boolean).length === 1);
    check("an earlier code is refused", !(await users.spendTotpStep(id, 99)));
    check("a recovery code works", await users.spendRecovery(id, 9));
    check("but only once", !(await users.spendRecovery(id, 9)));
    check("and leaves the others", await users.spendRecovery(id, 0));

    await db.query("update users set totp_secret = 'unreadable' where id = $1", [id]);
    check("an unreadable secret is never replaced once two-step is on", await throws(users.ensureTotpSecret(id)));
    check("turning two-step off ends sessions", (await users.clearTotp(id)) === version + 2);
    const cleared = await reload(id);
    check(
      "and empties everything about it",
      cleared.totpSecret === null &&
        cleared.totpEnabledAt === null &&
        cleared.totpLastStep === 0 &&
        cleared.recoveryUsed === 0,
    );

    // ---- A new phone
    const phone = (await join("phone")).id;
    await users.ensureTotpSecret(phone);
    const v = (await users.enableTotp(phone, 100))!;
    await users.spendRecovery(phone, 2);
    await users.claimCodeAttempt(phone);
    const old = await reload(phone);
    check("a new phone is refused once the account has changed", (await users.replaceTotp(phone, v - 1, "NEW", 200)) === null);
    check("and nothing changes", JSON.stringify(await reload(phone)) === JSON.stringify(old));
    const moves = await Promise.all([users.replaceTotp(phone, v, "NEWA", 200), users.replaceTotp(phone, v, "NEWB", 200)]);
    check("of two new phones finished at the same moment, one is kept", moves.filter((n) => n === v + 1).length === 1 && moves.includes(null));
    const now = await reload(phone);
    check(
      "with its own secret, its code used up and fresh recovery codes",
      openSecret(now.totpSecret ?? "") === (moves[0] ? "NEWA" : "NEWB") && now.totpLastStep === 200 && now.recoveryUsed === 0 && now.sessionVersion === v + 1 && now.failedAttempts === 0,
    );
    await users.setTwoStepRequired(phone, true);
    check("requiring two-step from somebody who has it signs nobody out", (await reload(phone)).sessionVersion === v + 1);
    await users.setDisabled(phone, true);
    check("a switched-off account gets no new phone", (await users.replaceTotp(phone, v + 2, "NEW", 300)) === null);

    // ---- Guessing codes
    const guessed = (await join("guess")).id;
    const claims = await Promise.all(Array.from({ length: 25 }, () => users.claimCodeAttempt(guessed)));
    check("of 25 codes sent at the same moment, 10 are looked at", claims.filter(Boolean).length === 10);
    const pausedUntil = (await reload(guessed)).lockedUntil;
    check(
      "and the account is paused for fifteen minutes",
      pausedUntil !== null && Math.abs(pausedUntil.getTime() - Date.now() - 15 * 60_000) < 60_000,
    );
    check("another code is refused while it is paused", !(await users.claimCodeAttempt(guessed)));
    await db.query("update users set locked_until = now() - interval '1 minute' where id = $1", [guessed]);
    check("and looked at once the pause has run out", await users.claimCodeAttempt(guessed));
    const again = await reload(guessed);
    check("counting from one again", again.failedAttempts === 1 && (again.lockedUntil?.getTime() ?? 0) < Date.now());
    for (let n = 2; n <= 10; n++) await users.claimCodeAttempt(guessed);
    check("ten more pause it again", !(await users.claimCodeAttempt(guessed)));
    await users.recordSignIn(guessed);
    const signedIn = await reload(guessed);
    check("a right code clears the count and the pause", signedIn.failedAttempts === 0 && signedIn.lockedUntil === null);

    // ---- Managing a person
    const person = await join("person");
    await users.setPermissions(person.id, '{"oils":"full"}');
    await users.setTwoStepRequired(person.id, false);
    const optional = await reload(person.id);
    await users.setTwoStepRequired(person.id, true);
    await users.setTwoStepRequired(person.id, false);
    check("requiring two-step from somebody without it ends their sessions for good", (await reload(person.id)).sessionVersion === optional.sessionVersion + 1);
    await users.claimCodeAttempt(person.id);
    await users.clearFailedAttempts(person.id);
    const calm = await reload(person.id);
    check("clearing the count is not a sign-in", calm.failedAttempts === 0 && calm.lastLoginAt?.getTime() === optional.lastLoginAt?.getTime());
    await users.setDisabled(person.id, true);
    const row = (await users.listUsers()).find((u) => u.id === person.id);
    check(
      "permissions, two-step rule and switching off are kept",
      row?.permissions === '{"oils":"full"}' && !row.twoStepRequired && row.disabled && !row.twoStep,
    );
    check("switching off ends sessions", (await reload(person.id)).sessionVersion === calm.sessionVersion + 1);
    await users.setDisabled(person.id, false);
    await users.endSessions(person.id);
    const back = await reload(person.id);
    check(
      "switching on again works, and so does signing out everywhere",
      back.disabledAt === null && back.sessionVersion === calm.sessionVersion + 2,
    );

    const open = await invites.createLink({ kind: "reset", email: person.email, createdBy: run });
    check(
      "an email in use is taken",
      (await users.updateUser(person.id, { name: "Changed", email: member.email })) === "taken",
    );
    check("and nothing changes", JSON.stringify(await reload(person.id)) === JSON.stringify(back));
    check("the link included", (await invites.findLink("reset", open)) !== null);
    check("a new name is saved", (await users.updateUser(person.id, { name: "New", email: person.email })) === "ok");
    check("and keeps the open link", (await invites.findLink("reset", open)) !== null);
    await users.updateUser(person.id, { name: "New", email: mail("moved") });
    const moved = await reload(person.id);
    check("a new email is saved", moved.email === mail("moved") && moved.name === "New");
    check("and ends the link sent to the old one", (await invites.findLink("reset", open)) === null);

    const stale = await invites.createLink({ kind: "reset", email: moved.email, createdBy: run });
    await users.deleteUser(person.id);
    check("a deleted account is gone", (await users.findUserById(person.id)) === null);
    check("a deleted email can be invited again", (await join("moved")).id !== person.id);
    check(
      "an old reset link does not open the new account",
      (await invites.acceptReset({ token: stale, passwordHash: "x" })) === null,
    );

    // ---- The owner. Made here only if this database has none; the cleanup removes that one.
    const made = await users.createOwner({ email: mail("owner"), name: "Check", passwordHash: "first" });
    const owner = made ?? (await reload((await users.listUsers()).find((u) => u.role === "owner")?.id ?? ""));
    check(
      "there can be no second owner",
      (await users.createOwner({ email: mail("owner2"), name: "", passwordHash: "x" })) === null,
    );
    const ownerReset = await invites.createLink({ kind: "reset", email: owner.email, createdBy: run });
    const attempts: Record<string, () => Promise<unknown>> = {
      setPermissions: () => users.setPermissions(owner.id, '{"feeds":"none"}'),
      setTwoStepRequired: () => users.setTwoStepRequired(owner.id, false),
      setDisabled: () => users.setDisabled(owner.id, true),
      endSessions: () => users.endSessions(owner.id),
      updateUser: () => users.updateUser(owner.id, { name: "x", email: mail("stolen") }),
      deleteUser: () => users.deleteUser(owner.id),
      acceptReset: () => invites.acceptReset({ token: ownerReset, passwordHash: "x" }),
    };
    for (const [name, attempt] of Object.entries(attempts)) {
      await attempt();
      check(`${name} changes nothing on the owner`, JSON.stringify(await users.findUserById(owner.id)) === JSON.stringify(owner));
    }
    check("nor the owner's links", (await invites.findLink("reset", ownerReset)) !== null);

    // ---- What does change an owner, on one of our own in a schema of our own
    await db.query(`create schema "${run}"`);
    const leaveSchema = workInSchema(run);
    try {
      step = "making the throwaway schema";
      await apply("create-users-table.sql");
      await apply("add-invited-users.sql");
      const own = await users.createOwner({ email: mail("own"), name: "Check", passwordHash: "first" });
      // Nothing below may run unless this owner is ours.
      if (!own || (await users.countUsers()) !== 1) throw new CheckFailed("Failed: the throwaway schema is not in use");
      check("a new owner needs two-step", own.twoStepRequired);
      await db.query("update users set two_step_required = false where id = $1", [own.id]);
      check(
        "the owner needs two-step whatever the column says",
        !(await reload(own.id)).twoStepRequired && (await users.listUsers())[0].twoStepRequired,
      );
      const secret = await users.ensureTotpSecret(own.id);
      check("the owner can set up two-step", (await users.enableTotp(own.id, 100)) === own.sessionVersion + 1);
      check("and keeps the same secret", (await users.ensureTotpSecret(own.id)) === secret);
      check("the owner's codes work once", (await users.spendTotpStep(own.id, 101)) && !(await users.spendTotpStep(own.id, 101)));
      check("the owner's recovery codes work once", (await users.spendRecovery(own.id, 3)) && !(await users.spendRecovery(own.id, 3)));
      check("the owner's two-step can be reset", (await users.clearTotp(own.id)) === own.sessionVersion + 2);
      const reset = await reload(own.id);
      check("and is then empty", reset.totpSecret === null && reset.totpEnabledAt === null && reset.recoveryUsed === 0);
    } finally {
      leaveSchema();
    }
  } finally {
    await db.query(`drop schema if exists "${run}" cascade`);
    await db.query("delete from account_links where created_by = $1", [run]);
    await db.query("delete from users where starts_with(email, $1)", [run]);
  }

  check("accounts that were here before are unchanged", JSON.stringify(await others()) === before);
  console.log("All account checks passed");
}

main().catch((error: unknown) => {
  if (error instanceof CheckFailed) console.error(error.message);
  else {
    const { name, code, cause } = (error ?? {}) as { name?: string; code?: string; cause?: { code?: string } };
    console.error(`Stopped, ${step}: ${name ?? "error"} ${code ?? cause?.code ?? ""}`);
  }
  process.exitCode = 1;
});
