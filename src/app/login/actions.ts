"use server";

import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { currentUser } from "@/lib/auth";
import type { SignInState } from "./state";
import { hashPassword, passwordProblem, verifyAgainstNothing, verifyPassword } from "@/lib/password";
import {
  SESSION_COOKIE,
  SESSION_MAX_AGE_S,
  authConfigured,
  issueSession,
  setupCodeConfigured,
  setupCodeMatches,
  DEV_USER_ID,
  devLoginEnabled,
} from "@/lib/session";
import {
  countUsers,
  createOwner,
  findUserByEmail,
  findUserById,
  recordFailedSignIn,
  recordSignIn,
  setPassword,
} from "@/lib/users";

/*
 * Wrong guesses are counted per address and slowed down. This count lives in
 * one server instance's memory, so it is a brake rather than a guarantee; the
 * lasting limit is the per-account pause kept in the database (lib/users).
 */
const WINDOW_MS = 15 * 60 * 1000;
const MAX_FAILURES = 8;
const FAILURE_DELAY_MS = 500;
const failures = new Map<string, { count: number; since: number }>();

function blocked(ip: string, now: number) {
  const f = failures.get(ip);
  if (!f) return false;
  if (now - f.since > WINDOW_MS) {
    failures.delete(ip);
    return false;
  }
  return f.count >= MAX_FAILURES;
}

async function recordFailure(ip: string, now: number) {
  if (failures.size > 5000) failures.clear();
  const f = failures.get(ip);
  if (!f || now - f.since > WINDOW_MS) failures.set(ip, { count: 1, since: now });
  else f.count++;
  await new Promise((resolve) => setTimeout(resolve, FAILURE_DELAY_MS));
}

const clientIp = async () =>
  (await headers()).get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";

const field = (formData: FormData, name: string) => {
  const value = formData.get(name);
  return typeof value === "string" ? value : "";
};

const Email = z.email().max(254);
const normalEmail = (raw: string) => raw.trim().toLowerCase();

/** Only a path on this site: a sign-in link must not be a way to send someone elsewhere. */
function safeNext(raw: string): string {
  if (!raw.startsWith("/") || raw.startsWith("//") || raw.startsWith("/\\")) return "/";
  try {
    const url = new URL(raw, "http://atelier.invalid");
    // Checked again once tidied: "/x/..//other.site" becomes "//other.site", which is another site.
    if (url.origin !== "http://atelier.invalid" || url.pathname.startsWith("//")) return "/";
    if (["/login", "/register", "/reset"].includes(url.pathname)) return "/";
    return `${url.pathname}${url.search}`;
  } catch {
    return "/";
  }
}

async function startSession(user: { id: string; sessionVersion: number }) {
  const token = issueSession({ userId: user.id, sessionVersion: user.sessionVersion });
  if (!token) throw new Error("Sign-in is not configured.");
  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_MAX_AGE_S,
  });
}

/**
 * Signs in. A failure goes back to the form as state, with the email still in
 * it; it is never put in a URL. A success redirects and does not return.
 */
export async function signIn(_previous: SignInState, formData: FormData): Promise<SignInState> {
  const next = safeNext(field(formData, "next"));
  const fail = (error: NonNullable<SignInState["error"]>): SignInState => ({
    error,
    email: field(formData, "email").trim().slice(0, 254),
  });

  if (!authConfigured()) redirect("/login");

  const ip = await clientIp();
  const now = Date.now();
  if (blocked(ip, now)) return fail("wait");

  const email = normalEmail(field(formData, "email"));
  const password = field(formData, "password");
  // One answer for every way this can fail, so the form never says whether an
  // email has an account.
  if (!Email.safeParse(email).success || password.length === 0 || password.length > 1024) {
    await recordFailure(ip, now);
    return fail("wrong");
  }

  const user = await findUserByEmail(email);
  if (!user) {
    await verifyAgainstNothing(password);
    await recordFailure(ip, now);
    return fail("wrong");
  }
  if (user.lockedUntil && user.lockedUntil.getTime() > now) return fail("wait");

  if (!(await verifyPassword(password, user.passwordHash))) {
    await recordFailedSignIn(user.id);
    await recordFailure(ip, now);
    return fail("wrong");
  }

  failures.delete(ip);
  await recordSignIn(user.id);
  await startSession(user);
  redirect(next);
}

/**
 * Creates the owner account, once. After that this refuses: the page stops
 * offering the form, and the database would reject a second owner anyway.
 */
export async function register(formData: FormData) {
  if (!authConfigured()) redirect("/register");
  const existing = await countUsers();
  if (existing === null) redirect("/register");
  if (existing > 0) redirect("/login");

  const ip = await clientIp();
  const now = Date.now();
  if (blocked(ip, now)) redirect("/register?error=wait");

  if (!setupCodeMatches(field(formData, "setupCode"))) {
    await recordFailure(ip, now);
    redirect("/register?error=code");
  }

  const email = normalEmail(field(formData, "email"));
  const name = field(formData, "name").trim().slice(0, 120);
  const password = field(formData, "password");
  if (!Email.safeParse(email).success) redirect("/register?error=email");
  const problem = passwordProblem(password, email);
  if (problem) redirect(`/register?error=${problem}`);
  if (password !== field(formData, "confirm")) redirect("/register?error=mismatch");

  const user = await createOwner({ email, name, passwordHash: await hashPassword(password) });
  if (!user) redirect("/login");

  await startSession(user);
  redirect("/");
}

/**
 * Forgotten password: the setup code proves the bench is yours, the same proof
 * that created the account. Sets the new password and signs every other device out.
 */
export async function resetPassword(formData: FormData) {
  if (!authConfigured() || !setupCodeConfigured()) redirect("/reset");

  const ip = await clientIp();
  const now = Date.now();
  if (blocked(ip, now)) redirect("/reset?error=wait");

  if (!setupCodeMatches(field(formData, "setupCode"))) {
    await recordFailure(ip, now);
    redirect("/reset?error=code");
  }

  // Past the code check the visitor is the owner, so naming a wrong email leaks nothing.
  const email = normalEmail(field(formData, "email"));
  const user = Email.safeParse(email).success ? await findUserByEmail(email) : null;
  if (!user) redirect("/reset?error=email");
  const password = field(formData, "password");
  const problem = passwordProblem(password, email);
  if (problem) redirect(`/reset?error=${problem}`);
  if (password !== field(formData, "confirm")) redirect("/reset?error=mismatch");

  failures.delete(ip);
  const sessionVersion = await setPassword(user.id, await hashPassword(password));
  await startSession({ id: user.id, sessionVersion });
  redirect("/");
}

export async function signOut() {
  (await cookies()).delete(SESSION_COOKIE);
  redirect("/login");
}

const PASSWORD_ERRORS = {
  short: "Use at least 12 characters.",
  long: "Use 128 characters or fewer.",
  same: "The password cannot be your email address.",
} as const;

/** Changes the signed-in user's password and signs every other device out. */
export async function changePassword(formData: FormData): Promise<{ ok: boolean; message: string }> {
  const session = await currentUser();
  if (!session) redirect("/login");
  const user = await findUserById(session.id);
  if (!user) redirect("/login");

  const ip = await clientIp();
  const now = Date.now();
  if (blocked(ip, now)) return { ok: false, message: "Too many attempts. Wait fifteen minutes and try again." };

  const current = field(formData, "currentPassword");
  if (current.length > 1024 || !(await verifyPassword(current, user.passwordHash))) {
    await recordFailure(ip, now);
    return { ok: false, message: "The current password is not right." };
  }

  const next = field(formData, "newPassword");
  const problem = passwordProblem(next, user.email);
  if (problem) return { ok: false, message: PASSWORD_ERRORS[problem] };
  if (next !== field(formData, "confirmPassword")) {
    return { ok: false, message: "The two new passwords do not match." };
  }

  const sessionVersion = await setPassword(user.id, await hashPassword(next));
  await startSession({ id: user.id, sessionVersion });
  return { ok: true, message: "Password changed. Other devices have been signed out." };
}

/** Local development only: signs in without an account. Refused everywhere else. */
export async function devSignIn(formData: FormData) {
  if (!devLoginEnabled()) redirect("/login");
  await startSession({ id: DEV_USER_ID, sessionVersion: 0 });
  redirect(safeNext(field(formData, "next")));
}
