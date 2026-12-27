import "server-only";

import { createHash, randomBytes } from "node:crypto";
import { and, asc, eq, gt, isNull, sql } from "drizzle-orm";
import { getDb, uid } from "@/db";
import { accountLinks, users, type User } from "@/db/schema";
import { findUserById } from "./users";

/**
 * One-time links: an invitation makes an account, a reset sets a new password.
 * The database keeps only a hash of the token, so reading it opens nothing.
 */

export type LinkKind = "invite" | "reset";

const LINK_HOURS = 72;

const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

const open = () =>
  and(isNull(accountLinks.usedAt), isNull(accountLinks.cancelledAt), gt(accountLinks.expiresAt, sql`now()`));

const usable = (kind: LinkKind, token: string) =>
  and(eq(accountLinks.tokenHash, hashToken(token)), eq(accountLinks.kind, kind), open());

/**
 * Returns the token, which is not kept and cannot be shown again. Any earlier
 * open link of the same kind for this email stops working. The email must
 * already be lower-cased.
 */
export async function createLink(input: {
  kind: LinkKind;
  email: string;
  createdBy: string;
  permissions?: string;
  twoStepRequired?: boolean;
}): Promise<string> {
  const db = getDb();
  const token = randomBytes(32).toString("base64url");
  await db.batch([
    db
      .update(accountLinks)
      .set({ cancelledAt: new Date() })
      .where(and(eq(accountLinks.kind, input.kind), eq(accountLinks.email, input.email), open())),
    db.insert(accountLinks).values({
      ...input,
      id: uid(),
      tokenHash: hashToken(token),
      expiresAt: sql`now() + make_interval(hours => ${LINK_HOURS}::integer)`,
    }),
  ]);
  return token;
}

/** Only looks. Opening a link, or a chat app previewing it, never uses it up. */
export async function findLink(kind: LinkKind, token: string): Promise<{ email: string } | null> {
  const rows = await getDb()
    .select({ email: accountLinks.email })
    .from(accountLinks)
    .where(usable(kind, token))
    .limit(1);
  return rows[0] ?? null;
}

/*
 * Using a link and changing the account is one statement in both functions
 * below, so neither can happen without the other, and of two people submitting
 * the same link only one gets through.
 */

/**
 * Null when the link no longer works. Throws, leaving the link unused, when
 * the email has gained an account since (see isUniqueViolation in lib/users).
 */
export async function acceptInvite(input: {
  token: string;
  name: string;
  passwordHash: string;
}): Promise<User | null> {
  const { rows } = await getDb().execute<{ id: string }>(sql`
    WITH claimed AS (
      UPDATE ${accountLinks} SET used_at = now()
      WHERE ${usable("invite", input.token)}
      RETURNING email, permissions, two_step_required
    )
    INSERT INTO ${users} (id, email, name, password_hash, role, permissions, two_step_required)
    SELECT ${uid()}, email, ${input.name}, ${input.passwordHash}, 'member', permissions, two_step_required
    FROM claimed RETURNING id`);
  return rows[0] ? findUserById(rows[0].id) : null;
}

/**
 * Sets the new password, ends every session and lifts a pause. Two-step stays
 * as it is. Null when the link no longer works. The owner's account is never
 * reset this way.
 *
 * Any other open reset link for the email is cancelled with it. All of them are
 * locked first, in one order, so that two used at the same moment queue up: the
 * second finds its link cancelled instead of deadlocking with the first.
 */
export async function acceptReset(input: { token: string; passwordHash: string }): Promise<User | null> {
  const hash = hashToken(input.token);
  const { rows } = await getDb().execute<{ id: string }>(sql`
    WITH locked AS (
      SELECT id, token_hash FROM ${accountLinks}
      WHERE ${accountLinks.kind} = 'reset' AND ${open()} AND ${accountLinks.email} = (
        SELECT l.email FROM account_links l JOIN users u ON u.email = l.email
        WHERE l.token_hash = ${hash} AND u.role <> 'owner'
      )
      ORDER BY id FOR UPDATE
    ), claimed AS (
      UPDATE ${accountLinks} SET used_at = now() FROM locked
      WHERE ${accountLinks.id} = locked.id AND ${usable("reset", input.token)}
      RETURNING ${accountLinks.email}
    ), cancelled AS (
      UPDATE ${accountLinks} SET cancelled_at = now() FROM locked, claimed
      WHERE ${accountLinks.id} = locked.id AND locked.token_hash <> ${hash}
    )
    UPDATE ${users}
    SET password_hash = ${input.passwordHash}, session_version = ${users.sessionVersion} + 1,
      failed_attempts = 0, locked_until = NULL
    FROM claimed
    WHERE ${users.email} = claimed.email AND ${users.role} <> 'owner'
    RETURNING ${users.id}`);
  return rows[0] ? findUserById(rows[0].id) : null;
}

export async function listOpenInvites(): Promise<
  { id: string; email: string; permissions: string; expiresAt: Date }[]
> {
  return getDb()
    .select({
      id: accountLinks.id,
      email: accountLinks.email,
      permissions: accountLinks.permissions,
      expiresAt: accountLinks.expiresAt,
    })
    .from(accountLinks)
    .where(and(eq(accountLinks.kind, "invite"), open()))
    .orderBy(asc(accountLinks.createdAt));
}

/** Whether a link of this kind, still usable, was made for this email. */
export async function hasOpenLink(kind: LinkKind, email: string): Promise<boolean> {
  const rows = await getDb()
    .select({ id: accountLinks.id })
    .from(accountLinks)
    .where(and(eq(accountLinks.kind, kind), eq(accountLinks.email, email), open()))
    .limit(1);
  return rows.length > 0;
}

/** False when there was no open invitation to cancel. */
export async function cancelInvite(id: string): Promise<boolean> {
  const rows = await getDb()
    .update(accountLinks)
    .set({ cancelledAt: new Date() })
    .where(and(eq(accountLinks.id, id), eq(accountLinks.kind, "invite"), open()))
    .returning({ id: accountLinks.id });
  return rows.length > 0;
}
