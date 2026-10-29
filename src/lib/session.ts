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
 * Kept free of next/headers so the proxy can use it as well as the pages.
 */

export const SESSION_COOKIE = "atelier_session";
export const SESSION_MAX_AGE_S = 60 * 60 * 24 * 30;

const MIN_SECRET_LENGTH = 32;
const MIN_SETUP_CODE_LENGTH = 12;

function secret(): string | null {
  const value = process.env.AUTH_SECRET ?? "";
  return value.length >= MIN_SECRET_LENGTH ? value : null;
}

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

const mac = (payload: string, key: string) =>
  createHmac("sha256", key).update(`atelier-session:${payload}`).digest();

export function issueSession(claims: SessionClaims, now = Date.now()): string | null {
  const key = secret();
  if (!key || !/^[\w-]{1,64}$/.test(claims.userId)) return null;
  const expires = Math.floor(now / 1000) + SESSION_MAX_AGE_S;
  const payload = [
    "v2",
    claims.userId,
    claims.sessionVersion,
    expires,
    randomBytes(16).toString("base64url"),
  ].join(".");
  return `${payload}.${mac(payload, key).toString("base64url")}`;
}

/** The claims of a token that is correctly signed and not yet expired. */
export function readSession(token: string | null | undefined, now = Date.now()): SessionClaims | null {
  const key = secret();
  if (!key || !token || token.length > 300) return null;
  const parts = token.split(".");
  if (parts.length !== 6 || parts[0] !== "v2") return null;
  const [, userId, version, expiry, , signature] = parts;
  const sessionVersion = Number(version);
  const expires = Number(expiry);
  if (!Number.isSafeInteger(sessionVersion) || !Number.isSafeInteger(expires)) return null;
  if (expires * 1000 <= now) return null;
  const given = Buffer.from(signature, "base64url");
  const expected = mac(parts.slice(0, 5).join("."), key);
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null;
  return { userId, sessionVersion };
}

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
