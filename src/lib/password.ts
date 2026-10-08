import { randomBytes, scrypt, timingSafeEqual } from "node:crypto";

/**
 * Password storage. scrypt at the cost OWASP recommends (N=2^17, r=8, p=1),
 * a fresh salt per password, and the parameters written into the stored value
 * so the cost can be raised later without stranding existing accounts.
 */

const COST = { N: 2 ** 17, r: 8, p: 1 };
const KEY_BYTES = 32;

export const MIN_PASSWORD_LENGTH = 12;
export const MAX_PASSWORD_LENGTH = 128;

function derive(password: string, salt: Buffer, cost: typeof COST, length: number): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    // scrypt needs about 128·N·r bytes; Node's default ceiling is below that.
    const maxmem = 256 * cost.N * cost.r;
    scrypt(password, salt, length, { ...cost, maxmem }, (err, key) => (err ? reject(err) : resolve(key)));
  });
}

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const key = await derive(password, salt, COST, KEY_BYTES);
  return ["scrypt", COST.N, COST.r, COST.p, salt.toString("base64url"), key.toString("base64url")].join("$");
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const [scheme, n, r, p, salt, hash] = stored.split("$");
  const cost = { N: Number(n), r: Number(r), p: Number(p) };
  if (scheme !== "scrypt" || !salt || !hash) return false;
  // A stored value is trusted to be ours, but a bound keeps a bad row from
  // asking for gigabytes.
  if (!(cost.N >= 2 ** 14 && cost.N <= 2 ** 20 && cost.r >= 1 && cost.r <= 16 && cost.p >= 1 && cost.p <= 4)) {
    return false;
  }
  const expected = Buffer.from(hash, "base64url");
  if (expected.length < 16 || expected.length > 64) return false;
  const actual = await derive(password, Buffer.from(salt, "base64url"), cost, expected.length);
  return timingSafeEqual(actual, expected);
}

let decoy: Promise<string> | null = null;

/**
 * Spends the same time a real check would, for an email nobody registered.
 * Without it, a fast "wrong" would tell a stranger which emails have accounts.
 */
export async function verifyAgainstNothing(password: string): Promise<false> {
  decoy ??= hashPassword(randomBytes(16).toString("base64url"));
  await verifyPassword(password, await decoy);
  return false;
}

/** Length is the rule; no required symbols, which only make passwords worse. */
export function passwordProblem(password: string, email: string): "short" | "long" | "same" | null {
  if (password.length < MIN_PASSWORD_LENGTH) return "short";
  if (password.length > MAX_PASSWORD_LENGTH) return "long";
  if (password.toLowerCase() === email.toLowerCase()) return "same";
  return null;
}
