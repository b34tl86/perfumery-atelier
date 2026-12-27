"use server";

import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { currentUser, newPhoneUser, pendingUser, startNewPhone, startSession } from "@/lib/auth";
import { continueSignIn } from "@/lib/continueSignIn";
import type { CodeState, SignInState } from "./state";
import { hashPassword, passwordProblem, verifyAgainstNothing, verifyPassword } from "@/lib/password";
import {
  SESSION_COOKIE,
  authConfigured,
  setupCodeConfigured,
  setupCodeMatches,
  DEV_USER_ID,
  devLoginEnabled,
} from "@/lib/session";
import { nextStep, safeNext } from "@/lib/signInStep";
import { matchRecovery, matchTotp, openSecret } from "@/lib/totp";
import {
  Email,
  claimCodeAttempt,
  clearFailedAttempts,
  clearTotp,
  countUsers,
  createOwner,
  enableTotp,
  findUserByEmail,
  findUserById,
  normalEmail,
  recordFailedSignIn,
  recordSignIn,
  replaceTotp,
  setPassword,
  spendRecovery,
  spendTotpStep,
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

/**
 * Signs in. A failure goes back to the form as state, with the email still in
 * it; it is never put in a URL. A success redirects and does not return: to the
 * second step if this person has one.
 */
export async function signIn(_previous: SignInState, formData: FormData): Promise<SignInState> {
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
  if (isPaused(user.lockedUntil)) return fail("wait");

  // A switched-off account answers, and counts, exactly like a wrong password.
  if (!(await verifyPassword(password, user.passwordHash)) || user.disabledAt) {
    await recordFailedSignIn(user.id);
    await recordFailure(ip, now);
    return fail("wrong");
  }

  // While a code is due, a right password clears no count: only a right code does.
  if (nextStep(user) === "done") failures.delete(ip);
  return continueSignIn(user, field(formData, "next"));
}

/**
 * Whether this is a right authenticator or recovery code, used up by asking.
 * Stored as used before anything opens. False also means somebody used it already.
 */
async function spendCode(user: { id: string; totpSecret: string | null }, typed: string): Promise<boolean> {
  const secret = user.totpSecret && openSecret(user.totpSecret);
  const step = secret ? matchTotp(secret, typed) : null;
  if (step !== null) return spendTotpStep(user.id, step);
  const recovery = secret ? matchRecovery(secret, typed) : null;
  return recovery !== null && spendRecovery(user.id, recovery);
}

const isPaused = (lockedUntil: Date | null) => lockedUntil !== null && lockedUntil.getTime() > Date.now();

/**
 * The second step: an authenticator code or a recovery code, each good once.
 * Each try counts towards the same pause as wrong passwords.
 */
export async function verifyCode(_previous: CodeState, formData: FormData): Promise<CodeState> {
  const user = await pendingUser();
  if (!user) return { error: "expired" };
  // Until setup is finished the codes prove nothing: they are on the setup page.
  if (!user.totpEnabledAt) redirect("/login/setup");
  // Counted first, so guesses sent at the same moment cannot outrun the pause. A right code clears it.
  if (!(await claimCodeAttempt(user.id))) return { error: "wait" };

  if (!(await spendCode(user, field(formData, "code")))) return { error: "wrong" };

  failures.delete(await clientIp());
  await recordSignIn(user.id);
  await startSession(user);
  redirect(safeNext(field(formData, "next")));
}

/**
 * For somebody signed in: the first right code from the new phone puts it in
 * place of the old one. Until then the account keeps what it had. Counted
 * first, like every code.
 */
async function finishNewPhone({ user, secret }: NonNullable<Awaited<ReturnType<typeof newPhoneUser>>>, typed: string): Promise<CodeState> {
  if (!(await claimCodeAttempt(user.id))) return { error: "wait" };
  const step = matchTotp(secret, typed);
  if (step === null) return { error: "wrong" };
  const sessionVersion = await replaceTotp(user.id, user.sessionVersion, secret, step);
  if (sessionVersion === null) return { error: "expired" };
  await startSession({ id: user.id, sessionVersion });
  redirect("/settings");
}

/** Turns two-step on with the first code from the new authenticator, then signs in. */
export async function finishSetup(_previous: CodeState, formData: FormData): Promise<CodeState> {
  const phone = await newPhoneUser();
  if (phone) return finishNewPhone(phone, field(formData, "code"));
  const user = await pendingUser();
  if (!user) return { error: "expired" };
  if (user.totpEnabledAt) redirect("/login/verify");
  if (isPaused(user.lockedUntil)) return { error: "wait" };

  const secret = user.totpSecret && openSecret(user.totpSecret);
  const step = secret ? matchTotp(secret, field(formData, "code")) : null;
  const sessionVersion = step === null ? null : await enableTotp(user.id, step);
  if (sessionVersion === null) {
    await recordFailedSignIn(user.id);
    return { error: "wrong" };
  }

  failures.delete(await clientIp());
  await recordSignIn(user.id);
  await startSession({ id: user.id, sessionVersion });
  redirect(safeNext(field(formData, "next")));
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

  return continueSignIn(user, "/");
}

/**
 * The superadmin's forgotten password: the setup code proves the bench is
 * theirs, the same proof that created the account. Sets the new password, signs
 * every device out, and turns two-step off if the authenticator is lost too.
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

  // Checked before the email is looked up, so the answer is the same whoever's it is.
  const email = normalEmail(field(formData, "email"));
  const password = field(formData, "password");
  const problem = passwordProblem(password, email);
  if (problem) redirect(`/reset?error=${problem}`);
  if (password !== field(formData, "confirm")) redirect("/reset?error=mismatch");

  // The same answer as a wrong setup code, so the page never says whose email is the superadmin's.
  const user = Email.safeParse(email).success ? await findUserByEmail(email) : null;
  if (user?.role !== "owner") {
    await recordFailure(ip, now);
    redirect("/reset?error=code");
  }

  failures.delete(ip);
  await setPassword(user.id, await hashPassword(password));
  if (formData.has("lostAuthenticator")) await clearTotp(user.id);
  // Read again: both changes move the session version on.
  const changed = await findUserById(user.id);
  if (!changed) redirect("/login");
  return continueSignIn(changed, "/");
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

const TOO_MANY = "Too many attempts. Wait fifteen minutes and try again.";

/** Changes the signed-in user's password and signs every other device out. */
export async function changePassword(formData: FormData): Promise<{ ok: boolean; message: string }> {
  const session = await currentUser();
  if (!session) redirect("/login");
  const user = await findUserById(session.id);
  if (!user) redirect("/login");

  const ip = await clientIp();
  const now = Date.now();
  if (blocked(ip, now)) return { ok: false, message: TOO_MANY };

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

/* ------------------------------------------------------- My own two-step -- */
/* These work on whoever is signed in; nothing sent says whose account it is. */

async function signedInUser() {
  const session = await currentUser();
  const user = session && (await findUserById(session.id));
  if (!user) redirect("/login");
  return user;
}

/**
 * What is wrong with what was sent to change two-step, or null when it is
 * right: the password and, for somebody who has two-step, a code, which is used
 * up. A try counts towards the account's pause before anything is looked at,
 * and only right answers clear the count.
 */
async function twoStepRefusal(user: Awaited<ReturnType<typeof signedInUser>>, formData: FormData): Promise<string | null> {
  const ip = await clientIp();
  const now = Date.now();
  if (blocked(ip, now) || !(await claimCodeAttempt(user.id))) return TOO_MANY;

  const password = field(formData, "currentPassword");
  if (password.length > 1024 || !(await verifyPassword(password, user.passwordHash))) {
    await recordFailure(ip, now);
    return "The password is not right.";
  }
  if (user.totpEnabledAt && !(await spendCode(user, field(formData, "code")))) return "That code is not right, or it was already used. Try the next one the app shows.";

  await clearFailedAttempts(user.id);
  return null;
}

const ALREADY_OFF = { ok: false, message: "Two-step sign-in is already off." };

/** For somebody whose two-step is optional and off. It is on only once the setup page is finished. */
export async function startTwoStep(formData: FormData): Promise<{ ok: boolean; message: string }> {
  const user = await signedInUser();
  if (user.totpEnabledAt) redirect("/settings");
  const refusal = await twoStepRefusal(user, formData);
  if (refusal) return { ok: false, message: refusal };

  await startNewPhone(user);
  redirect("/login/setup");
}

/** Turns two-step off, where the superadmin left it optional, and signs every other device out. */
export async function stopTwoStep(formData: FormData): Promise<{ ok: boolean; message: string }> {
  const user = await signedInUser();
  if (user.role === "owner" || user.twoStepRequired) return { ok: false, message: "Two-step sign-in is required for your account." };
  if (!user.totpEnabledAt) return ALREADY_OFF;
  const refusal = await twoStepRefusal(user, formData);
  if (refusal) return { ok: false, message: refusal };

  const sessionVersion = await clearTotp(user.id);
  await startSession({ id: user.id, sessionVersion });
  return { ok: true, message: "Two-step sign-in is off. Other devices have been signed out." };
}

/**
 * For a new phone: goes to setup with a new secret, still signed in. The old
 * phone and its recovery codes work until a code from the new one is right, so
 * giving up changes nothing.
 */
export async function moveAuthenticator(formData: FormData): Promise<{ ok: boolean; message: string }> {
  const user = await signedInUser();
  if (!user.totpEnabledAt) return ALREADY_OFF;
  const refusal = await twoStepRefusal(user, formData);
  if (refusal) return { ok: false, message: refusal };

  await startNewPhone(user);
  redirect("/login/setup");
}

/** Local development only: signs in without an account. Refused everywhere else. */
export async function devSignIn(formData: FormData) {
  if (!devLoginEnabled()) redirect("/login");
  await startSession({ id: DEV_USER_ID, sessionVersion: 0 });
  redirect(safeNext(field(formData, "next")));
}
