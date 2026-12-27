import "server-only";

import { and, asc, count, eq, isNotNull, isNull, lt, lte, ne, or, sql } from "drizzle-orm";
import { z } from "zod";
import { getDb, uid } from "@/db";
import { accountLinks, users } from "@/db/schema";
import { newTotpSecret, openSecret, sealSecret } from "./totp";

const MAX_FAILURES = 10;
const LOCK_MS = 15 * 60 * 1000;

export const Email = z.email().max(254);
export const normalEmail = (raw: string) => raw.trim().toLowerCase();

/** null when the accounts table cannot be read — it has not been created yet. */
export async function countUsers(): Promise<number | null> {
  try {
    const rows = await getDb().select({ n: count() }).from(users);
    return rows[0]?.n ?? 0;
  } catch {
    return null;
  }
}

export async function findUserByEmail(email: string) {
  const rows = await getDb().select().from(users).where(eq(users.email, email)).limit(1);
  return rows[0] ?? null;
}

export async function findUserById(id: string) {
  const rows = await getDb().select().from(users).where(eq(users.id, id)).limit(1);
  return rows[0] ?? null;
}

/**
 * Creates the one account. Returns null when an owner already exists: the
 * unique index on the owner role refuses the second insert, so two sign-ups
 * at the same moment cannot both succeed.
 */
export async function createOwner(input: { email: string; name: string; passwordHash: string }) {
  const rows = await getDb()
    .insert(users)
    .values({ id: uid(), role: "owner", lastLoginAt: new Date(), ...input })
    .onConflictDoNothing()
    .returning();
  return rows[0] ?? null;
}

/** Counts a wrong password, and pauses the account once there have been too many. */
export async function recordFailedSignIn(id: string) {
  const db = getDb();
  const rows = await db
    .update(users)
    .set({ failedAttempts: sql`${users.failedAttempts} + 1` })
    .where(eq(users.id, id))
    .returning({ failedAttempts: users.failedAttempts });
  if ((rows[0]?.failedAttempts ?? 0) >= MAX_FAILURES) {
    await db
      .update(users)
      .set({ failedAttempts: 0, lockedUntil: new Date(Date.now() + LOCK_MS) })
      .where(eq(users.id, id));
  }
}

/**
 * Counts a code before it is looked at, and pauses the account at the last one
 * allowed. False while it is paused. One statement, so codes sent at the same
 * moment are counted one by one and none slips past the pause.
 */
export async function claimCodeAttempt(id: string): Promise<boolean> {
  const now = Date.now();
  const last = sql`${users.failedAttempts} + 1 >= ${MAX_FAILURES}::integer`;
  const until = new Date(now + LOCK_MS).toISOString();
  const rows = await getDb()
    .update(users)
    .set({
      failedAttempts: sql`case when ${last} then 0 else ${users.failedAttempts} + 1 end`,
      lockedUntil: sql`case when ${last} then ${until}::timestamptz else ${users.lockedUntil} end`,
    })
    .where(and(eq(users.id, id), or(isNull(users.lockedUntil), lte(users.lockedUntil, new Date(now)))))
    .returning({ id: users.id });
  return rows.length > 0;
}

export async function recordSignIn(id: string) {
  await getDb()
    .update(users)
    .set({ failedAttempts: 0, lockedUntil: null, lastLoginAt: new Date() })
    .where(eq(users.id, id));
}

/** After a right password or code from somebody already signed in, which is not a sign-in. */
export async function clearFailedAttempts(id: string) {
  await getDb().update(users).set({ failedAttempts: 0, lockedUntil: null }).where(eq(users.id, id));
}

/** Stores a new password and ends every session issued under the old one. */
export async function setPassword(id: string, passwordHash: string): Promise<number> {
  const rows = await getDb()
    .update(users)
    .set({ passwordHash, sessionVersion: sql`${users.sessionVersion} + 1`, failedAttempts: 0, lockedUntil: null })
    .where(eq(users.id, id))
    .returning({ sessionVersion: users.sessionVersion });
  return rows[0].sessionVersion;
}

/* ------------------------------------------------------------- Two-step -- */
/* These work on every account, the owner's included. */

/**
 * The authenticator secret to show during setup, made the first time it is
 * asked for. One that no longer opens (AUTH_SECRET changed) is replaced, but
 * only while two-step is off: replacing it later would switch off the check.
 */
export async function ensureTotpSecret(id: string): Promise<string> {
  // Twice, for when another tab stores a secret first: both must show the same one.
  for (let attempt = 0; attempt < 2; attempt++) {
    const user = await findUserById(id);
    if (!user) throw new Error("No such account");
    const secret = user.totpSecret && openSecret(user.totpSecret);
    if (secret) return secret;
    if (user.totpEnabledAt) throw new Error("The authenticator secret cannot be read");

    const fresh = newTotpSecret();
    const stored = await getDb()
      .update(users)
      .set({ totpSecret: sealSecret(fresh) })
      .where(
        and(
          eq(users.id, id),
          isNull(users.totpEnabledAt),
          user.totpSecret === null ? isNull(users.totpSecret) : eq(users.totpSecret, user.totpSecret),
        ),
      )
      .returning({ id: users.id });
    if (stored.length) return fresh;
  }
  throw new Error("The authenticator secret could not be stored");
}

/**
 * Turns two-step on, using up the code that proved it, and signs out devices
 * that never gave one. Returns the new session version, or null if it was
 * already on.
 */
export async function enableTotp(id: string, step: number): Promise<number | null> {
  const rows = await getDb()
    .update(users)
    .set({ totpEnabledAt: new Date(), totpLastStep: step, sessionVersion: sql`${users.sessionVersion} + 1` })
    .where(and(eq(users.id, id), isNull(users.totpEnabledAt), isNotNull(users.totpSecret)))
    .returning({ sessionVersion: users.sessionVersion });
  return rows[0]?.sessionVersion ?? null;
}

/**
 * Puts a new phone in place of the old one, or of none, using up the code that
 * proved it, and signs out every device. One statement, and only while the
 * account is as it was when the new secret was shown. Returns the new session
 * version, or null when the account has changed since.
 */
export async function replaceTotp(id: string, sessionVersion: number, secret: string, step: number): Promise<number | null> {
  const rows = await getDb()
    .update(users)
    .set({
      totpSecret: sealSecret(secret),
      totpEnabledAt: new Date(),
      totpLastStep: step,
      recoveryUsed: 0,
      sessionVersion: sql`${users.sessionVersion} + 1`,
      failedAttempts: 0,
      lockedUntil: null,
    })
    .where(and(eq(users.id, id), eq(users.sessionVersion, sessionVersion), isNull(users.disabledAt)))
    .returning({ sessionVersion: users.sessionVersion });
  return rows[0]?.sessionVersion ?? null;
}

/** False when a code of this step, or a later one, was already used. */
export async function spendTotpStep(id: string, step: number): Promise<boolean> {
  const rows = await getDb()
    .update(users)
    .set({ totpLastStep: step })
    .where(and(eq(users.id, id), lt(users.totpLastStep, step)))
    .returning({ id: users.id });
  return rows.length > 0;
}

/** False when this recovery code, 0 to 9, was already used. */
export async function spendRecovery(id: string, index: number): Promise<boolean> {
  const bit = 1 << index;
  const rows = await getDb()
    .update(users)
    .set({ recoveryUsed: sql`${users.recoveryUsed} | ${bit}::integer` })
    .where(and(eq(users.id, id), sql`(${users.recoveryUsed} & ${bit}::integer) = 0`))
    .returning({ id: users.id });
  return rows.length > 0;
}

/** Turns two-step off and ends every session. Returns the new session version. */
export async function clearTotp(id: string): Promise<number> {
  const rows = await getDb()
    .update(users)
    .set({
      totpSecret: null,
      totpEnabledAt: null,
      totpLastStep: 0,
      recoveryUsed: 0,
      sessionVersion: sql`${users.sessionVersion} + 1`,
    })
    .where(eq(users.id, id))
    .returning({ sessionVersion: users.sessionVersion });
  return rows[0].sessionVersion;
}

/* ------------------------------------------------------- Managing people -- */
/* Everything below that changes an account passes over the owner's. */

export type UserRow = {
  id: string;
  email: string;
  name: string;
  role: string;
  twoStep: boolean;
  twoStepRequired: boolean;
  disabled: boolean;
  permissions: string;
  lastLoginAt: Date | null;
};

const managed = (id: string) => and(eq(users.id, id), ne(users.role, "owner"));

/** Everybody, the owner included. Never carries a password or a secret. */
export async function listUsers(): Promise<UserRow[]> {
  const rows = await getDb()
    .select({
      id: users.id,
      email: users.email,
      name: users.name,
      role: users.role,
      totpEnabledAt: users.totpEnabledAt,
      twoStepRequired: users.twoStepRequired,
      disabledAt: users.disabledAt,
      permissions: users.permissions,
      lastLoginAt: users.lastLoginAt,
    })
    .from(users)
    .orderBy(asc(users.createdAt));
  return rows.map(({ totpEnabledAt, disabledAt, ...user }) => ({
    ...user,
    twoStep: totpEnabledAt !== null,
    twoStepRequired: user.role === "owner" || user.twoStepRequired,
    disabled: disabledAt !== null,
  }));
}

/** Switching off also ends every session, so switching back on revives none. */
export async function setDisabled(id: string, disabled: boolean): Promise<void> {
  await getDb()
    .update(users)
    .set(
      disabled
        ? { disabledAt: new Date(), sessionVersion: sql`${users.sessionVersion} + 1` }
        : { disabledAt: null },
    )
    .where(managed(id));
}

export async function setPermissions(id: string, permissions: string): Promise<void> {
  await getDb().update(users).set({ permissions }).where(managed(id));
}

/** Requiring it from somebody without it ends their sessions, so making it optional again revives none. */
export async function setTwoStepRequired(id: string, required: boolean): Promise<void> {
  await getDb()
    .update(users)
    .set(
      required
        ? { twoStepRequired: true, sessionVersion: sql`case when ${users.totpEnabledAt} is null then ${users.sessionVersion} + 1 else ${users.sessionVersion} end` }
        : { twoStepRequired: false },
    )
    .where(managed(id));
}

export async function endSessions(id: string): Promise<void> {
  await getDb()
    .update(users)
    .set({ sessionVersion: sql`${users.sessionVersion} + 1` })
    .where(managed(id));
}

/** The links still open for the email this account has now. */
const openLinksOf = (id: string) =>
  and(
    isNull(accountLinks.usedAt),
    isNull(accountLinks.cancelledAt),
    eq(accountLinks.email, getDb().select({ email: users.email }).from(users).where(managed(id))),
  );

/** Postgres refused a value that must be unique, here an email already in use. */
export function isUniqueViolation(error: unknown): boolean {
  const { code, cause } = (error ?? {}) as { code?: unknown; cause?: { code?: unknown } };
  return code === "23505" || cause?.code === "23505";
}

/** The email must already be lower-cased. A changed one cancels links sent to the old. */
export async function updateUser(
  id: string,
  { name, email }: { name: string; email: string },
): Promise<"ok" | "taken"> {
  const db = getDb();
  try {
    await db.batch([
      db
        .update(accountLinks)
        .set({ cancelledAt: new Date() })
        .where(and(openLinksOf(id), ne(accountLinks.email, email))),
      db.update(users).set({ name, email }).where(managed(id)),
    ]);
    return "ok";
  } catch (error) {
    if (isUniqueViolation(error)) return "taken";
    throw error;
  }
}

/** Also cancels the person's links, so an old one cannot open a later account with the same email. */
export async function deleteUser(id: string): Promise<void> {
  const db = getDb();
  await db.batch([
    db.update(accountLinks).set({ cancelledAt: new Date() }).where(openLinksOf(id)),
    db.delete(users).where(managed(id)),
  ]);
}
