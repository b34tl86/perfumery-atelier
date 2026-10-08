import "server-only";

import { count, eq, sql } from "drizzle-orm";
import { getDb, uid } from "@/db";
import { users } from "@/db/schema";

const MAX_FAILURES = 10;
const LOCK_MS = 15 * 60 * 1000;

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

export async function recordSignIn(id: string) {
  await getDb()
    .update(users)
    .set({ failedAttempts: 0, lockedUntil: null, lastLoginAt: new Date() })
    .where(eq(users.id, id));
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
