import "server-only";

import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import {
  DEV_USER_ID,
  NEW_PHONE_COOKIE,
  PENDING_COOKIE,
  PENDING_MAX_AGE_S,
  SESSION_COOKIE,
  SESSION_MAX_AGE_S,
  devLoginEnabled,
  issuePending,
  issueSession,
  readPending,
  readSession,
} from "./session";
import { ALL_FULL, allows, parsePermissions, type ModuleKey, type Need, type Permissions } from "./permissions";
import { nextStep } from "./signInStep";
import { NEW_PHONE_MAX_AGE_S, issueNewPhone, newTotpSecret, readNewPhone } from "./totp";
import { findUserById } from "./users";

export interface SignedInUser {
  id: string;
  email: string;
  name: string;
  sessionVersion: number;
  role: string;
  /** JSON, module to level, as stored. */
  permissions: string;
  /** Whether they are asked for a code, and whether they must be. */
  twoStep: boolean;
  twoStepRequired: boolean;
}

/** The browser sends the pending cookie to the sign-in pages only. */
const PENDING_PATH = "/login";

/**
 * Who is signed in, or null. Looked up once per request.
 *
 * A valid signature is not enough: the account must still exist and the
 * session must have been issued since its last password change. A switched-off
 * account has no session, nor has one that must use two-step and has not set it up.
 */
export const currentUser = cache(async (): Promise<SignedInUser | null> => {
  const claims = readSession((await cookies()).get(SESSION_COOKIE)?.value);
  if (!claims) return null;
  if (claims.userId === DEV_USER_ID) {
    return devLoginEnabled()
      ? { id: DEV_USER_ID, email: "dev@localhost", name: "Local dev", sessionVersion: 0, role: "owner", permissions: "{}", twoStep: false, twoStepRequired: true }
      : null;
  }
  try {
    const user = await findUserById(claims.userId);
    if (!user || user.sessionVersion !== claims.sessionVersion) return null;
    if (user.disabledAt || nextStep(user) === "setup") return null;
    // The password hash and the authenticator secret stay in this module's scope and go no further.
    const { id, email, name, sessionVersion, role, permissions } = user;
    return { id, email, name, sessionVersion, role, permissions, twoStep: user.totpEnabledAt !== null, twoStepRequired: isOwner(user) || user.twoStepRequired };
  } catch {
    return null;
  }
});

export async function hasSession(): Promise<boolean> {
  return (await currentUser()) !== null;
}

/**
 * The first line of every page. An action asks for more: requireAccess below.
 *
 * The proxy turns signed-out visitors away too, but a server action is a POST
 * that can be aimed at any route, so the check that counts is the one made
 * here, next to the data.
 */
export async function requireSession(): Promise<SignedInUser> {
  const user = await currentUser();
  if (!user) redirect("/login");
  return user;
}

/** The superadmin, whose stored role is "owner". */
export const isOwner = (user: { role: string }): boolean => user.role === "owner";

/** For what only the superadmin may do; everybody else goes to the first page. */
export async function requireOwner(): Promise<SignedInUser> {
  const user = await requireSession();
  if (!isOwner(user)) redirect("/");
  return user;
}

/** What this person may do now. The superadmin may do everything, whatever is stored. */
export const permissionsOf = (user: Pick<SignedInUser, "role" | "permissions">): Permissions =>
  isOwner(user) ? ALL_FULL : parsePermissions(user.permissions);

/**
 * The first line of every action that belongs to a module: at least this level
 * in one of these. It refuses by throwing, so never call it inside a try.
 */
export async function requireAny(...rules: [ModuleKey, Need][]): Promise<SignedInUser> {
  const user = await requireSession();
  const p = permissionsOf(user);
  if (!rules.some(([module, need]) => allows(p, module, need))) redirect("/no-access");
  return user;
}

/** The same for one module. Null is a type the app does not know, refused to everybody. */
export const requireAccess = (module: ModuleKey | null, need: Need): Promise<SignedInUser> =>
  module ? requireAny([module, need]) : requireAny();

const cookieOptions = (path: string, maxAge: number) => ({
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax" as const,
  path,
  maxAge,
});

/** Only for somebody who has done every step they need: see lib/continueSignIn. */
export async function startSession(user: { id: string; sessionVersion: number }): Promise<void> {
  const token = issueSession({ userId: user.id, sessionVersion: user.sessionVersion });
  if (!token) throw new Error("Sign-in is not configured.");
  const jar = await cookies();
  jar.set(SESSION_COOKIE, token, cookieOptions("/", SESSION_MAX_AGE_S));
  jar.delete({ name: PENDING_COOKIE, path: PENDING_PATH });
  jar.delete({ name: NEW_PHONE_COOKIE, path: PENDING_PATH });
}

/** Remembers, for 15 minutes, that the password was right and a code is still due. */
export async function startPending(user: { id: string; sessionVersion: number }): Promise<void> {
  const token = issuePending({ userId: user.id, sessionVersion: user.sessionVersion });
  if (!token) throw new Error("Sign-in is not configured.");
  const jar = await cookies();
  jar.set(PENDING_COOKIE, token, cookieOptions(PENDING_PATH, PENDING_MAX_AGE_S));
  // The setup page serves one of the two at a time.
  jar.delete({ name: NEW_PHONE_COOKIE, path: PENDING_PATH });
}

/** For somebody signed in: a new secret for the setup page, kept in this browser for 15 minutes and nowhere else. */
export async function startNewPhone(user: { id: string; sessionVersion: number }): Promise<void> {
  const token = issueNewPhone({ userId: user.id, sessionVersion: user.sessionVersion }, newTotpSecret());
  const jar = await cookies();
  jar.set(NEW_PHONE_COOKIE, token, cookieOptions(PENDING_PATH, NEW_PHONE_MAX_AGE_S));
  jar.delete({ name: PENDING_COOKIE, path: PENDING_PATH });
}

/** Who is setting up a phone while signed in, and its secret. A password alone never gets here: it needs the session too. */
export async function newPhoneUser() {
  const user = await currentUser();
  const secret = user && readNewPhone((await cookies()).get(NEW_PHONE_COOKIE)?.value, { userId: user.id, sessionVersion: user.sessionVersion });
  return secret ? { user, secret } : null;
}

/**
 * Who has given the right password and not yet a code, or null once that is
 * too long ago, the account was switched off, or its session version moved on.
 */
export async function pendingUser() {
  const claims = readPending((await cookies()).get(PENDING_COOKIE)?.value);
  const user = claims && (await findUserById(claims.userId));
  if (!user || user.sessionVersion !== claims.sessionVersion || user.disabledAt) return null;
  return user;
}
