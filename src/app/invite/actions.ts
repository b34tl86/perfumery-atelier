"use server";

import { cookies } from "next/headers";
import { redirect, unstable_rethrow } from "next/navigation";
import type { LinkState } from "./state";
import { continueSignIn } from "@/lib/continueSignIn";
import { acceptInvite, acceptReset, findLink, type LinkKind } from "@/lib/invites";
import { parseLinkHash } from "@/lib/linkHash";
import { hashPassword, passwordProblem } from "@/lib/password";
import { SESSION_COOKIE, authConfigured } from "@/lib/session";
import { isUniqueViolation } from "@/lib/users";

/*
 * Anybody can call these two with anything. Guesses are not slowed down: a
 * token has 256 random bits, and no password is hashed without a live link.
 */

const readLink = (kind: unknown, token: unknown) =>
  typeof kind === "string" && typeof token === "string" ? parseLinkHash(`#${kind}.${token}`) : null;

/** A database error carries the values that were sent, so it is never logged or thrown on as it is. */
function logFailure(error: unknown) {
  const { name, code, cause } = (error ?? {}) as { name?: string; code?: string; cause?: { code?: string } };
  console.error("One-time link failed:", name, code ?? cause?.code);
}

/** Whose link this is, or null when it does not work. Only looks: the link stays usable. */
export async function openLink(kind: LinkKind, token: string): Promise<{ email: string } | null> {
  const link = readLink(kind, token);
  if (!link) return null;
  try {
    return await findLink(link.kind, link.token);
  } catch (error) {
    logFailure(error);
    throw new Error("The link could not be checked");
  }
}

/**
 * Uses the link up: makes the account, or sets the new password, and goes on
 * as after a right password. The email is the one the link was made for.
 */
export async function acceptLink(_previous: LinkState, formData: FormData): Promise<LinkState> {
  const typed = formData.get("name");
  const name = typeof typed === "string" ? typed.trim().slice(0, 120) : "";
  const fail = (error: NonNullable<LinkState["error"]>): LinkState => ({ error, name });

  // Checked first, so a link is not used up when nobody can be signed in.
  if (!authConfigured()) return fail("failed");
  const link = readLink(formData.get("kind"), formData.get("token"));
  if (!link) return fail("dead");

  let user;
  try {
    const found = await findLink(link.kind, link.token);
    if (!found) return fail("dead");

    if (link.kind === "invite" && !name) return fail("name");
    const password = formData.get("password");
    if (typeof password !== "string") return fail("short");
    const problem = passwordProblem(password, found.email);
    if (problem) return fail(problem);
    if (password !== formData.get("confirm")) return fail("mismatch");

    const passwordHash = await hashPassword(password);
    user =
      link.kind === "invite"
        ? await acceptInvite({ token: link.token, name, passwordHash })
        : await acceptReset({ token: link.token, passwordHash });
  } catch (error) {
    if (isUniqueViolation(error)) return fail("taken");
    logFailure(error);
    return fail("failed");
  }
  if (!user) return fail("dead");

  // Whoever was signed in on this device is signed out here, also while the new person's code is still due.
  (await cookies()).delete(SESSION_COOKIE);
  try {
    return await continueSignIn(user, "/");
  } catch (error) {
    unstable_rethrow(error);
    // The link is used and the password is set, so signing in is what is left to do.
    logFailure(error);
    redirect("/login");
  }
}
