// Checks accounts and one-time links against a real database, which must be a
// separate Neon branch and never the live one. Put its address in .env.check
// as CHECK_DATABASE_URL, or in the environment, then run from the project folder:
//   npx tsx --conditions=react-server scripts/check-accounts.ts
//
// It applies scripts/add-invited-users.sql, works on throwaway accounts at
// example.invalid, and removes them at the end. It prints no address, token or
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
  const statements = readFileSync("scripts/add-invited-users.sql", "utf8").replace(/--.*$/gm, "").split(";");
  // Twice, because it promises to be harmless the second time.
  for (const statement of [...statements, ...statements]) if (statement.trim()) await db.query(statement);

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
    check("an invitation for an existing account throws", await throws(accept(taken)));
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

    // ---- Managing a person
    const person = await join("person");
    await users.setPermissions(person.id, '{"oils":"full"}');
    await users.setTwoStepRequired(person.id, false);
    await users.setDisabled(person.id, true);
    const row = (await users.listUsers()).find((u) => u.id === person.id);
    check(
      "permissions, two-step rule and switching off are kept",
      row?.permissions === '{"oils":"full"}' && !row.twoStepRequired && row.disabled && !row.twoStep,
    );
    check("switching off ends sessions", (await reload(person.id)).sessionVersion === person.sessionVersion + 1);
    await users.setDisabled(person.id, false);
    await users.endSessions(person.id);
    const back = await reload(person.id);
    check(
      "switching on again works, and so does signing out everywhere",
      back.disabledAt === null && back.sessionVersion === person.sessionVersion + 2,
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
    check("the owner always needs two-step", owner.twoStepRequired);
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
  } finally {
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
