import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";

/**
 * The signed session cookie.
 *
 * The cookie names a user and the session version that user had when it was
 * issued, with an expiry, all under an HMAC keyed by AUTH_SECRET. Checking the
 * signature needs no database, which is what lets the proxy turn visitors away
 * early; lib/auth then confirms the user still exists and the version still
 * matches, so changing a password ends every older session.
 *
 * A second, short-lived cookie of the same shape marks a sign-in that has the
 * right password and still needs its code. It is signed differently, so it can
 * never be read as a session.
 *
 * Kept free of next/headers so the proxy can use it as well as the pages.
 */

export const SESSION_COOKIE = "atelier_session";
export const SESSION_MAX_AGE_S = 60 * 60 * 24 * 30;
export const PENDING_COOKIE = "atelier_signin";
export const PENDING_MAX_AGE_S = 900;
export const NEW_PHONE_COOKIE = "atelier_new_phone";

const MIN_SECRET_LENGTH = 32;
const MIN_SETUP_CODE_LENGTH = 12;

function secret(): string | null {
  const value = process.env.AUTH_SECRET ?? "";
  return value.length >= MIN_SECRET_LENGTH ? value : null;
}

export { secret as authSecret };

/** False until AUTH_SECRET is set and long enough; nobody can sign in. */
export const authConfigured = () => secret() !== null;

/**
 * Local development sign-in, for working on the app without an account.
 * Only under `next dev`, only when .env.local opts in, and never stored:
 * a production build runs as "production", so this is always off there.
 */
export const DEV_USER_ID = "local-dev";
export const devLoginEnabled = () =>
  process.env.NODE_ENV === "development" && process.env.ATELIER_DEV_LOGIN === "1" && authConfigured();

export interface SessionClaims {
  userId: string;
  sessionVersion: number;
}

type Purpose = "session" | "pending";

const mac = (purpose: Purpose, payload: string, key: string) =>
  createHmac("sha256", key).update(`atelier-${purpose}:${payload}`).digest();

function issue(purpose: Purpose, maxAge: number, claims: SessionClaims, now: number): string | null {
  const key = secret();
  if (!key || !/^[\w-]{1,64}$/.test(claims.userId)) return null;
  const expires = Math.floor(now / 1000) + maxAge;
  const payload = [
    "v3",
    claims.userId,
    claims.sessionVersion,
    expires,
    randomBytes(16).toString("base64url"),
  ].join(".");
  return `${payload}.${mac(purpose, payload, key).toString("base64url")}`;
}

/** The claims of a token that is correctly signed for this purpose and not yet expired. */
function read(purpose: Purpose, token: string | null | undefined, now: number): SessionClaims | null {
  const key = secret();
  if (!key || !token || token.length > 300) return null;
  const parts = token.split(".");
  if (parts.length !== 6 || parts[0] !== "v3") return null;
  const [, userId, version, expiry, , signature] = parts;
  const sessionVersion = Number(version);
  const expires = Number(expiry);
  if (!Number.isSafeInteger(sessionVersion) || !Number.isSafeInteger(expires)) return null;
  if (expires * 1000 <= now) return null;
  const given = Buffer.from(signature, "base64url");
  const expected = mac(purpose, parts.slice(0, 5).join("."), key);
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null;
  return { userId, sessionVersion };
}

export const issueSession = (claims: SessionClaims, now = Date.now()) =>
  issue("session", SESSION_MAX_AGE_S, claims, now);
export const readSession = (token: string | null | undefined, now = Date.now()) => read("session", token, now);

export const issuePending = (claims: SessionClaims, now = Date.now()) =>
  issue("pending", PENDING_MAX_AGE_S, claims, now);
export const readPending = (token: string | null | undefined, now = Date.now()) => read("pending", token, now);

function setupCode(): string | null {
  const value = process.env.ATELIER_SETUP_CODE ?? "";
  return value.length >= MIN_SETUP_CODE_LENGTH ? value : null;
}

/** Registering the owner needs a code only the person deploying the app has. */
export const setupCodeConfigured = () => setupCode() !== null;

/** Compared as keyed digests, so neither length nor content shows in timing. */
export function setupCodeMatches(candidate: string): boolean {
  const key = secret();
  const code = setupCode();
  if (!key || !code) return false;
  const digest = (v: string) => createHmac("sha256", key).update(v).digest();
  return timingSafeEqual(digest(candidate), digest(code));
}
