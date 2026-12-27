import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import nextConfig from "../next.config";
import { parseLinkHash } from "../src/lib/linkHash";

const read = (...p: string[]) => fs.readFileSync(path.join(__dirname, "..", "src", ...p), "utf8");
const actions = read("app", "invite", "actions.ts");
const form = read("app", "invite", "LinkForm.tsx");
const page = read("app", "invite", "page.tsx");

/** The text of one top-level function, up to the brace that closes it. */
function body(source: string, name: string): string {
  const start = source.search(new RegExp(`function ${name}\\b`));
  assert.ok(start > -1, `${name} exists`);
  return source.slice(start, source.indexOf("\n}", start));
}

/** Every piece of text is there, each after the one before. */
function inOrder(text: string, parts: string[]) {
  let from = 0;
  for (const part of parts) {
    const at = text.indexOf(part, from);
    assert.ok(at > -1, `${part} comes next`);
    from = at + part.length;
  }
}

test("only a whole link is read", () => {
  const t = "A".repeat(43);
  assert.deepEqual(parseLinkHash(`#invite.${t}`), { kind: "invite", token: t });
  assert.deepEqual(parseLinkHash(`#reset.${t}`), { kind: "reset", token: t });
  const bad = ["", "#", `#other.${t}`, "#invite.short", `#invite.${t}!`, `invite.${t}`, `#invite.${t}A`, `#invite.${t}\n`, `#Invite.${t}`];
  for (const hash of bad) assert.equal(parseLinkHash(hash), null, JSON.stringify(hash));
});

test("opening a link only looks at it", () => {
  const open = body(actions, "openLink");
  assert.ok(open.includes("findLink("));
  assert.ok(!/acceptInvite|acceptReset|continueSignIn|cookies\(/.test(open));
});

test("a password is accepted only with a live link, and hashed only after every check", () => {
  const accept = body(actions, "acceptLink");
  inOrder(accept, [
    "authConfigured()",
    "readLink(",
    '"dead"',
    "findLink(",
    '"dead"',
    "passwordProblem(password, found.email)",
    '"mismatch"',
    "hashPassword(",
    "acceptInvite(",
    "acceptReset(",
    "isUniqueViolation(",
    '"taken"',
    '"failed"',
    "if (!user)",
    "delete(SESSION_COOKIE)",
    "continueSignIn(user",
  ]);
  assert.ok(!accept.includes("startSession("), "the second step is never skipped");
  assert.ok(!/["']email["']/.test(accept), "an email in the form is ignored");
});

test("a token or a password hash never reaches a log", () => {
  // Database errors carry the values that were sent, so only a name and a code are written.
  assert.equal(actions.match(/console\./g)?.length, 1);
  assert.match(body(actions, "logFailure"), /console\.error\("[^"]*", name, code \?\? cause\?\.code\)/);
  assert.ok(!/console\./.test(form + page));
  // next dev prints the arguments of every action unless told not to, and openLink takes the token.
  const { logging } = nextConfig;
  assert.equal(typeof logging === "object" && logging.serverFunctions, false);
});

test("the page says what is wrong in the words agreed", () => {
  assert.ok(form.includes("This link has been used, cancelled or has expired. Ask for a new one."));
  assert.ok(form.includes("That email already has an account."));
  assert.ok(form.includes("Something went wrong. Try again."));
  // The page itself never shows without a script; the loading screen is what stays.
  assert.ok(read("app", "loading.tsx").includes("<noscript>"));
  assert.ok(form.includes('"hashchange"'), "a second link pasted into the same tab is opened");
});
