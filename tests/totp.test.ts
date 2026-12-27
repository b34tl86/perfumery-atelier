import assert from "node:assert/strict";
import test from "node:test";
import {
  matchRecovery,
  matchTotp,
  newTotpSecret,
  openSecret,
  otpauthUri,
  recoveryCodes,
  sealSecret,
  totpCode,
} from "../src/lib/totp";

// RFC 6238 vectors; the secret is base32 of "12345678901234567890".
const RFC = "GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ";
const now = 1_800_000_000_000;
const step = Math.floor(now / 30_000);

test("codes match the published vectors", () => {
  assert.equal(totpCode(RFC, Math.floor(59 / 30)), "287082");
  assert.equal(totpCode(RFC, Math.floor(1111111109 / 30)), "081804");
  assert.equal(totpCode(RFC, Math.floor(20000000000 / 30)), "353130");
});

test("a code is accepted one step either side and no further", () => {
  for (const d of [-1, 0, 1]) assert.equal(matchTotp(RFC, totpCode(RFC, step + d), now), step + d);
  for (const d of [-2, 2]) assert.equal(matchTotp(RFC, totpCode(RFC, step + d), now), null);
  const code = totpCode(RFC, step);
  assert.equal(matchTotp(RFC, `${code.slice(0, 3)} ${code.slice(3)}`, now), step);
  for (const bad of ["", "12345", "1234567", "abcdef"]) assert.equal(matchTotp(RFC, bad, now), null);
});

test("a new secret is 20 random bytes in base32 and goes into the app's link", () => {
  const made = newTotpSecret();
  assert.match(made, /^[A-Z2-7]{32}$/);
  assert.notEqual(made, newTotpSecret());
  const uri = new URL(otpauthUri(made, "a+b@example.com"));
  assert.equal(uri.protocol, "otpauth:");
  assert.equal(uri.host, "totp");
  assert.equal(decodeURIComponent(uri.pathname), "/Atelier:a+b@example.com");
  assert.equal(uri.searchParams.get("secret"), made);
  assert.equal(uri.searchParams.get("issuer"), "Atelier");
});

test("ten recovery codes come from the secret, so none are stored", () => {
  const codes = recoveryCodes(RFC);
  assert.equal(new Set(codes).size, 10);
  assert.ok(codes.every((c) => /^[A-Z2-7]{5}-[A-Z2-7]{5}$/.test(c)));
  assert.deepEqual(codes, recoveryCodes(RFC));
  assert.equal(matchRecovery(RFC, codes[3].toLowerCase().replace("-", " ")), 3);
  assert.equal(matchRecovery(RFC, "AAAAA-AAAAA"), null);
  assert.equal(matchRecovery(RFC, ""), null);
  assert.equal(matchRecovery(RFC, "ÄAAAAAAAAA"), null, "ten characters, eleven bytes");
});

test("a sealed secret opens only unchanged and under the same AUTH_SECRET", () => {
  process.env.AUTH_SECRET = "test-only-secret-0123456789abcdef0123456789";
  const sealed = sealSecret(RFC);
  assert.equal(openSecret(sealed), RFC);
  assert.notEqual(sealSecret(RFC), sealSecret(RFC));
  assert.ok(!sealed.includes(RFC));
  for (let i = 0; i < sealed.length; i += 7) {
    const changed = sealed.slice(0, i) + (sealed[i] === "A" ? "B" : "A") + sealed.slice(i + 1);
    assert.equal(openSecret(changed), null, `character ${i} changed`);
  }
  assert.equal(openSecret(""), null);
  process.env.AUTH_SECRET = "another-secret-0123456789abcdef0123456789";
  assert.equal(openSecret(sealed), null);
  delete process.env.AUTH_SECRET;
  assert.equal(openSecret(sealed), null);
  assert.throws(() => sealSecret(RFC));
});
