import "server-only";

import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { DEV_USER_ID, SESSION_COOKIE, devLoginEnabled, readSession } from "./session";
import { findUserById } from "./users";

export interface SignedInUser {
  id: string;
  email: string;
  name: string;
  sessionVersion: number;
}

/**
 * Who is signed in, or null. Looked up once per request.
 *
 * A valid signature is not enough: the account must still exist and the
 * session must have been issued since its last password change.
 */
export const currentUser = cache(async (): Promise<SignedInUser | null> => {
  const claims = readSession((await cookies()).get(SESSION_COOKIE)?.value);
  if (!claims) return null;
  if (claims.userId === DEV_USER_ID) {
    return devLoginEnabled() ? { id: DEV_USER_ID, email: "dev@localhost", name: "Local dev", sessionVersion: 0 } : null;
  }
  try {
    const user = await findUserById(claims.userId);
    if (!user || user.sessionVersion !== claims.sessionVersion) return null;
    // The password hash stays in this module's scope and goes no further.
    return { id: user.id, email: user.email, name: user.name, sessionVersion: user.sessionVersion };
  } catch {
    return null;
  }
});

export async function hasSession(): Promise<boolean> {
  return (await currentUser()) !== null;
}

/**
 * The first line of every page and every server action.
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
