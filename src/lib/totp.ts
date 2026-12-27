import { createCipheriv, createDecipheriv, createHmac, hkdfSync, randomBytes, timingSafeEqual } from "node:crypto";
import { authSecret, type SessionClaims } from "./session";

/**
 * The second step of signing in: authenticator codes (RFC 6238, six digits
 * every 30 seconds, SHA-1, which is what the apps expect), recovery codes, and
 * the sealing that keeps the authenticator secret unreadable in the database.
 */

const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
const STEP_MS = 30_000;
const RECOVERY_COUNT = 10;

function base32(bytes: Buffer): string {
  let out = "";
  let buffer = 0;
  let bits = 0;
  for (const byte of bytes) {
    buffer = ((buffer << 8) | byte) & 0xfff;
    bits += 8;
    while (bits >= 5) out += ALPHABET[(buffer >> (bits -= 5)) & 31];
  }
  return bits ? out + ALPHABET[(buffer << (5 - bits)) & 31] : out;
}

function fromBase32(text: string): Buffer {
  const bytes: number[] = [];
  let buffer = 0;
  let bits = 0;
  for (const char of text) {
    buffer = ((buffer << 5) | ALPHABET.indexOf(char)) & 0xfff;
    bits += 5;
    if (bits >= 8) bytes.push((buffer >> (bits -= 8)) & 255);
  }
  return Buffer.from(bytes);
}

function same(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

export const newTotpSecret = (): string => base32(randomBytes(20));

export function totpCode(secret: string, step: number): string {
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(step));
  const digest = createHmac("sha1", fromBase32(secret)).update(counter).digest();
  const value = digest.readUInt32BE(digest[digest.length - 1] & 15) & 0x7fffffff;
  return String(value % 1_000_000).padStart(6, "0");
}

/**
 * The time step a typed code belongs to, one step either side of now for clocks
 * that drift. The caller remembers the step so a code cannot be used twice.
 */
export function matchTotp(secret: string, typed: string, now = Date.now()): number | null {
  const code = typed.replace(/\s/g, "");
  if (!/^\d{6}$/.test(code)) return null;
  const step = Math.floor(now / STEP_MS);
  return [step - 1, step, step + 1].find((s) => same(totpCode(secret, s), code)) ?? null;
}

export const otpauthUri = (secret: string, email: string): string =>
  `otpauth://totp/Atelier:${encodeURIComponent(email)}?secret=${secret}&issuer=Atelier`;

/** Worked out from the secret, so there are none to store. */
export function recoveryCodes(secret: string): string[] {
  const key = fromBase32(secret);
  return Array.from({ length: RECOVERY_COUNT }, (_, index) => {
    const code = base32(createHmac("sha256", key).update(`atelier-recovery:${index}`).digest());
    return `${code.slice(0, 5)}-${code.slice(5, 10)}`;
  });
}

/** Which recovery code was typed, 0 to 9. Case, spaces and the dash do not matter. */
export function matchRecovery(secret: string, typed: string): number | null {
  const given = typed.replace(/[\s-]/g, "").toUpperCase();
  const index = recoveryCodes(secret).findIndex((code) => same(code.replace("-", ""), given));
  return index < 0 ? null : index;
}

const IV_BYTES = 12;
const TAG_BYTES = 16;

/** Each use has a key of its own, so what was sealed for one never opens as another. */
type SealedFor = "atelier-totp" | "atelier-new-phone" | "atelier-apikey";

function sealKey(use: SealedFor): Buffer | null {
  const value = authSecret();
  return value ? Buffer.from(hkdfSync("sha256", value, "", use, 32)) : null;
}

/** AES-256-GCM, as iv, ciphertext and tag together. */
export function sealSecret(secret: string, use: SealedFor = "atelier-totp"): string {
  const key = sealKey(use);
  if (!key) throw new Error("AUTH_SECRET is not set");
  const iv = randomBytes(IV_BYTES);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const body = Buffer.concat([cipher.update(secret, "utf8"), cipher.final()]);
  return Buffer.concat([iv, body, cipher.getAuthTag()]).toString("base64url");
}

/** Null if it was changed, or was sealed under another AUTH_SECRET. */
export function openSecret(sealed: string, use: SealedFor = "atelier-totp"): string | null {
  const key = sealKey(use);
  const data = Buffer.from(sealed, "base64url");
  // Decoding ignores stray characters and spare bits, so insist on the exact text.
  if (!key || data.length <= IV_BYTES + TAG_BYTES || data.toString("base64url") !== sealed) return null;
  try {
    const decipher = createDecipheriv("aes-256-gcm", key, data.subarray(0, IV_BYTES), { authTagLength: TAG_BYTES });
    decipher.setAuthTag(data.subarray(-TAG_BYTES));
    return Buffer.concat([decipher.update(data.subarray(IV_BYTES, -TAG_BYTES)), decipher.final()]).toString("utf8");
  } catch {
    return null;
  }
}

export const NEW_PHONE_MAX_AGE_S = 900;

/**
 * A secret shown to somebody signed in who is setting up a phone. It waits in
 * their own browser, sealed, and the account keeps what it has until a code
 * from the new phone is right. It counts only for this account as it is now.
 */
export const issueNewPhone = (claims: SessionClaims, secret: string, now = Date.now()): string =>
  sealSecret(JSON.stringify([claims.userId, claims.sessionVersion, now + NEW_PHONE_MAX_AGE_S * 1000, secret]), "atelier-new-phone");

/** The new secret, or null when it is too late or was made for another account, or for this one before it changed. */
export function readNewPhone(token: string | undefined, claims: SessionClaims, now = Date.now()): string | null {
  const text = token ? openSecret(token, "atelier-new-phone") : null;
  if (!text) return null;
  const [userId, sessionVersion, expires, secret] = JSON.parse(text) as [string, number, number, string];
  return userId === claims.userId && sessionVersion === claims.sessionVersion && now < expires ? secret : null;
}
