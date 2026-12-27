# Invited Users and Two-Step Sign-In Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Let the superadmin invite people with one-time links, choose what each may do in every module, decide who needs a second code at sign-in, manage every account, and give the sign-in screens a new layout.

**Architecture:** Extends the app's own sign-in. A right password issues a 15-minute "pending" cookie when the person uses two-step or must set it up; only a right authenticator or recovery code turns it into a session. Without either, the password starts the session. Invitation and reset links share one table and are used up by the same SQL statement that changes the account. Permissions are a small JSON value on the user, checked on the server at the first line of every action and page.

**Tech Stack:** Next.js 16.5 server actions, React 19, Drizzle over Neon HTTP, `node:crypto`, `qrcode-generator`, `tsx --test`.

**Spec:** `docs/superpowers/specs/2026-12-27-invited-users-design.md`

## Global Constraints

- Read the relevant guide in `node_modules/next/dist/docs/` before using a Next API. Run `graphify query` before searching code and `graphify update .` after changing it.
- No new dependency.
- Local and live share one database. Never create test accounts or links in it. Database checks run on a separate Neon branch that the owner has approved.
- The SQL in Task 2 runs on the live database only after the owner's explicit yes, and before the new code is deployed.
- Work on a branch named `invited-users`. Do not push or merge without the owner's yes.
- Modules, in this order: `materials`, `shopping`, `oils`, `formulas`, `accords`, `evaluations`, `production`, `labels`, `feeds`, `settings`. Levels, each including the ones before it: `none`, `view`, `edit`, `full`. On screen: `No access`, `View`, `Edit`, `Full`. Only `full` may delete or put back. Anything missing or unreadable counts as `none`.
- Two-step is `Required` or `Optional` per user, `Required` by default, and always required for role `owner`, whatever the column says.
- Hiding a control is never the protection: the server refuses, and data a person may not see is not sent to the browser.
- Links last 72 hours. Pending sign-in lasts 15 minutes. Codes: 6 digits, 30 seconds, SHA-1, one step either side. 10 recovery codes.
- Never log or put in a query string: passwords, codes, link tokens, authenticator secrets.
- Screen text says "superadmin"; the stored role stays `owner`. The other role is `member`.
- No text under 11px. Sign-in boxes and buttons at least 44px high.

## Review Focus

- The invitation is opened by a chat app's link preview, or twice by the person: opening never uses it up (Task 5).
- Two people submit the same link at the same moment: exactly one account (Task 2).
- Someone knows the password and guesses codes: ten wrong guesses pause the account, and re-entering the password does not reset the count (Task 4).
- A code is used twice within its 30 seconds: the second use is refused (Task 2).
- A member calls an action they have no right to, without the hidden button: refused on the server, for all of the roughly 100 actions and any added later (Task 6). Data they may not see is not in the page either (Task 7).

---

### Task 1: Codes and the pending cookie

**Files:**
- Create: `src/lib/totp.ts`, `tests/totp.test.ts`
- Modify: `src/lib/session.ts`
- Test: `tests/session-steps.test.ts`

**Interfaces (Produces):**
- `totp.ts`: `newTotpSecret(): string` (20 random bytes, base32), `totpCode(secret: string, step: number): string`, `matchTotp(secret: string, typed: string, now?: number): number | null` (the matching step), `otpauthUri(secret: string, email: string): string`, `recoveryCodes(secret: string): string[]`, `matchRecovery(secret: string, typed: string): number | null` (index 0 to 9), `sealSecret(secret: string): string`, `openSecret(sealed: string): string | null`
- `session.ts`: `PENDING_COOKIE = "atelier_signin"`, `PENDING_MAX_AGE_S = 900`, `issuePending(claims: SessionClaims, now?: number): string | null`, `readPending(token, now?): SessionClaims | null`

- [ ] **Step 1: Write the failing tests**

```ts
// tests/totp.test.ts. RFC 6238 vectors; the secret is base32 of "12345678901234567890".
const RFC = "GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ";
assert.equal(totpCode(RFC, Math.floor(59 / 30)), "287082");
assert.equal(totpCode(RFC, Math.floor(1111111109 / 30)), "081804");
assert.equal(totpCode(RFC, Math.floor(20000000000 / 30)), "353130");
const now = 1_800_000_000_000, step = Math.floor(now / 30_000);
for (const d of [-1, 0, 1]) assert.equal(matchTotp(RFC, totpCode(RFC, step + d), now), step + d);
for (const d of [-2, 2]) assert.equal(matchTotp(RFC, totpCode(RFC, step + d), now), null);
const code = totpCode(RFC, step);
assert.equal(matchTotp(RFC, `${code.slice(0, 3)} ${code.slice(3)}`, now), step);
for (const bad of ["", "12345", "1234567", "abcdef"]) assert.equal(matchTotp(RFC, bad, now), null);
const codes = recoveryCodes(RFC);
assert.equal(new Set(codes).size, 10);
assert.ok(codes.every((c) => /^[A-Z2-7]{5}-[A-Z2-7]{5}$/.test(c)));
assert.deepEqual(codes, recoveryCodes(RFC));
assert.equal(matchRecovery(RFC, codes[3].toLowerCase().replace("-", " ")), 3);
assert.equal(matchRecovery(RFC, "AAAAA-AAAAA"), null);
// With AUTH_SECRET set to 32+ characters:
assert.equal(openSecret(sealSecret(RFC)), RFC);
assert.notEqual(sealSecret(RFC), sealSecret(RFC));
// openSecret returns null for a changed character, for "", and after AUTH_SECRET changes.
```

```ts
// tests/session-steps.test.ts
const claims = { userId: "u1", sessionVersion: 1 };
assert.deepEqual(readPending(issuePending(claims, now), now), claims);
assert.equal(readPending(issuePending(claims, now), now + 901_000), null);
assert.equal(readSession(issuePending(claims, now), now), null, "a right password alone is not a session");
assert.equal(readPending(issueSession(claims, now), now), null);
assert.ok(issueSession(claims, now)!.startsWith("v3."), "sessions from before two-step end");
```

- [ ] **Step 2: Run them:** `npx tsx --test tests/totp.test.ts tests/session-steps.test.ts`. Expected: FAIL, module or export missing.
- [ ] **Step 3: Implement.** Recovery codes are `HMAC-SHA256(secret bytes, "atelier-recovery:<index>")`, first 10 base32 characters, so none need storing. Seal with AES-256-GCM and a fresh 12-byte IV; key is HKDF-SHA256 of `AUTH_SECRET` with info `atelier-totp`. Compare codes with `timingSafeEqual`. The pending token uses the MAC prefix `atelier-pending:`. Session tokens move from `v2` to `v3`, and `readSession` accepts only `v3`.
- [ ] **Step 4: Run them again.** Expected: PASS.
- [ ] **Step 5: Commit** `feat: authenticator codes and a pending sign-in step`

### Task 2: Accounts and links in the database

**Files:**
- Create: `scripts/add-invited-users.sql`, `src/lib/invites.ts`, `scripts/check-accounts.ts`
- Modify: `src/db/schema.ts`, `src/lib/users.ts`

**Interfaces:**
- Consumes: `newTotpSecret`, `sealSecret`, `openSecret`
- Produces in `users.ts`: `ensureTotpSecret(id): Promise<string>`, `enableTotp(id, step): Promise<number | null>` (new session version, or null), `spendTotpStep(id, step): Promise<boolean>`, `spendRecovery(id, index): Promise<boolean>`, `clearTotp(id): Promise<number>` (new session version), `listUsers(): Promise<UserRow[]>`, `setDisabled(id, disabled: boolean): Promise<void>`, `setPermissions(id, permissions: string): Promise<void>`, `updateUser(id, { name, email }): Promise<"ok" | "taken">`, `setTwoStepRequired(id, required: boolean): Promise<void>`, `endSessions(id): Promise<void>`, `deleteUser(id): Promise<void>`. None of these, nor `setPermissions` and `setDisabled`, ever match role `owner`.
- `UserRow = { id: string; email: string; name: string; role: string; twoStep: boolean; twoStepRequired: boolean; disabled: boolean; permissions: string; lastLoginAt: Date | null }`
- Produces in `invites.ts`: `type LinkKind = "invite" | "reset"`, `createLink({ kind, email, createdBy, permissions?, twoStepRequired? }): Promise<string>` (token), `findLink(kind, token): Promise<{ email: string } | null>`, `acceptInvite({ token, name, passwordHash }): Promise<User | null>`, `acceptReset({ token, passwordHash }): Promise<User | null>`, `listOpenInvites(): Promise<{ id: string; email: string; permissions: string; expiresAt: Date }[]>`, `cancelInvite(id): Promise<void>`

- [ ] **Step 1: Write the SQL**, safe to run twice, and the matching Drizzle schema (`totp_last_step` as `bigint` in `number` mode):

```sql
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "totp_secret" text;
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "totp_enabled_at" timestamp with time zone;
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "totp_last_step" bigint DEFAULT 0 NOT NULL;
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "recovery_used" integer DEFAULT 0 NOT NULL;
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "disabled_at" timestamp with time zone;
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "permissions" text DEFAULT '{}' NOT NULL;
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "two_step_required" boolean DEFAULT true NOT NULL;
CREATE TABLE IF NOT EXISTS "account_links" (
  "id" text PRIMARY KEY NOT NULL,
  "kind" text NOT NULL,
  "email" text NOT NULL,
  "token_hash" text NOT NULL UNIQUE,
  "permissions" text DEFAULT '{}' NOT NULL,
  "two_step_required" boolean DEFAULT true NOT NULL,
  "created_by" text NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "expires_at" timestamp with time zone NOT NULL,
  "used_at" timestamp with time zone,
  "cancelled_at" timestamp with time zone
);
```

- [ ] **Step 2: Implement the functions.** Token: 32 random bytes, base64url; only its SHA-256 is stored. Every "spend" is one conditional `UPDATE ... RETURNING`, true only when a row came back: `totp_last_step < step`, and `(recovery_used & bit) = 0`. `enableTotp` requires `totp_enabled_at IS NULL` records the step, and raises `session_version`, so devices signed in without a code are signed out. `updateUser` cancels open links for the old email in the same `db.batch`. `ensureTotpSecret` replaces a secret it cannot open only while two-step is not enabled, and throws otherwise. `clearTotp` empties all four two-step values and raises `session_version`; `setDisabled(id, true)` raises it too and must not match role `owner`. `createLink` cancels open links of the same kind and email in the same `db.batch`. Using a link and changing the account is one statement, so neither happens alone:

```sql
WITH claimed AS (
  UPDATE account_links SET used_at = now()
  WHERE token_hash = $1 AND kind = 'invite' AND used_at IS NULL
    AND cancelled_at IS NULL AND expires_at > now()
  RETURNING email, permissions, two_step_required
)
INSERT INTO users (id, email, name, password_hash, role, permissions, two_step_required)
SELECT $2, email, $3, $4, 'member', permissions, two_step_required FROM claimed RETURNING *;
```

`acceptReset` has the same shape with `UPDATE users ... FROM claimed`, raising `session_version` and leaving two-step as it is.

- [ ] **Step 3: Write `scripts/check-accounts.ts`.** It reads `CHECK_DATABASE_URL`, exits with an error if that is missing or has the same host as `DATABASE_URL` in `.env.local`, then points `DATABASE_URL` at it before importing `src/lib/users` and `src/lib/invites`. It asserts:
  - two simultaneous `acceptInvite` calls with one token give one user and one null
  - used, cancelled, expired and wrong-kind tokens give null, and `findLink` twice leaves the link usable
  - a second link for an email makes the first one null
  - `acceptInvite` for an email that already has an account throws and leaves the link unused
  - the second `spendTotpStep` with the same step, and the second `spendRecovery` with the same index, are false
  - the new user has exactly the permissions and two-step rule stored on the invitation
  - every function that manages a user changes nothing on the owner, `deleteUser` included
  - `updateUser` to an email in use gives `taken` and changes nothing; a deleted email can be invited again
- [ ] **Step 4: Ask the owner for a separate Neon branch**, run the SQL there, then `CHECK_DATABASE_URL=... npx tsx --conditions=react-server scripts/check-accounts.ts`. Expected: `All account checks passed`.
- [ ] **Step 5: Run** `npx tsc --noEmit`. Expected: no output. **Commit** `feat: one-time account links and two-step storage`

### Task 3: The new sign-in frame

**Files:**
- Modify: `src/components/AuthShell.tsx`, `src/app/login/SignInForm.tsx`, `src/app/login/page.tsx`, `src/app/register/page.tsx`, `src/app/reset/page.tsx`
- Test: `tests/sign-in-page.test.ts`

**Interfaces (Produces):** `AuthShell({ title, lede?, step?, children })` with `step?: 1 | 2`; `AuthField`, `AuthNotice`, `AuthError`, `AuthSubmit` keep their props.

- [ ] **Step 1: Replace the first two tests** (the third stays) with:

```ts
const html = renderToStaticMarkup(h(AuthShell, { title: "Sign in", step: 1, children: h("p", null, "form") }));
assert.equal(html.match(/<h1/g)?.length, 1);
assert.equal(html.match(/<svg/g)?.length, 1, "one chart, behind the window");
assert.match(html, /<svg[^>]*aria-hidden="true"/);
assert.match(html, /aria-current="step"[^>]*>[^<]*(<[^>]+>)*1/);
assert.ok(!renderToStaticMarkup(h(AuthShell, { title: "x", children: null })).includes('aria-current="step"'));
const box = renderToStaticMarkup(h(AuthField, { label: "Password", hint: "At least 12 characters.", name: "password" }));
assert.ok(box.includes("min-h-11"), "44px to tap");
assert.ok(box.includes("text-dim"));
```

- [ ] **Step 2: Run** `npx tsx --test tests/sign-in-page.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement the spec's sketch.** The window uses `ov-card`, 420px wide at most, centred both ways, 16px page margins. Steps read `1 Password` and `2 Code`. Reuse `curve()` and `NOTES` for the backdrop at 15% opacity without labels; delete `DryDownStrip`, `TICKS` and the two-column grid. Keep the reduced-motion rule. The sign-in button says `Continue`.
- [ ] **Step 4: Run the tests.** Expected: PASS. Take screenshots of `/login`, `/register` and `/reset` at 1280 and 412px in all three colour schemes; no sideways scroll. Show them to the owner before Task 4.
- [ ] **Step 5: Commit** `feat: sign-in screens share one centred window`

### Task 4: The second step

**Files:**
- Create: `src/lib/signInStep.ts`, `src/lib/continueSignIn.ts`, `src/app/login/verify/page.tsx`, `src/app/login/setup/page.tsx`, `src/app/login/CodeForm.tsx`, `src/lib/qr.ts`, `tests/two-step.test.ts`
- Modify: `src/app/login/actions.ts`, `src/app/login/state.ts`, `src/lib/auth.ts`, `src/proxy.ts`, `src/app/reset/page.tsx`, `tests/global-setup.ts`, `.env.example`

**Interfaces:**
- Consumes: everything produced by Tasks 1 to 3
- Produces: `nextStep(user: { role: string; totpEnabledAt: Date | null; twoStepRequired: boolean }): "verify" | "setup" | "done"` in `signInStep.ts`; `continueSignIn(user: User, next: string): Promise<never>` in `src/lib/continueSignIn.ts`, which starts the session or the pending step and redirects; `SignedInUser` gains `role: string` and `permissions: string`; `requireOwner(): Promise<SignedInUser>` (redirects others to `/`); `isOwner(user): boolean`; `pendingUser(): Promise<User | null>` in `auth.ts`; `startPending(user: { id: string; sessionVersion: number }): Promise<void>`; actions `verifyCode(state: CodeState, formData)` and `finishSetup(state: CodeState, formData)`; `CodeState = { error?: "wrong" | "wait" | "expired" }`; `qrSvg(text: string): string`

- [ ] **Step 1: Write failing tests** in `tests/two-step.test.ts`, reading source as `sign-in-page.test.ts` does, plus the proxy matcher:

```ts
const on = new Date();
assert.equal(nextStep({ role: "member", totpEnabledAt: on, twoStepRequired: false }), "verify", "whoever has it on is always asked");
assert.equal(nextStep({ role: "member", totpEnabledAt: null, twoStepRequired: true }), "setup");
assert.equal(nextStep({ role: "member", totpEnabledAt: null, twoStepRequired: false }), "done");
assert.equal(nextStep({ role: "owner", totpEnabledAt: null, twoStepRequired: false }), "setup", "never optional for the superadmin");
// the bodies of signIn(), register() and resetPassword() call continueSignIn( and never startSession( or recordSignIn(
// the body of verifyCode() calls recordFailedSignIn, and checks lockedUntil before matchTotp
// the matcher lets /login, /login/verify, /login/setup, /invite, /register and /reset through,
// and still guards /, /settings, /login/other and /invite/other
assert.ok(qrSvg("otpauth://totp/x").startsWith("<svg"));
```

- [ ] **Step 2: Run them.** Expected: FAIL.
- [ ] **Step 3: Implement sign-in.** `signIn` on a right password calls `continueSignIn`, which follows `nextStep`: `verify` and `setup` call `startPending` (`setup` after `ensureTotpSecret`) and go to `/login/verify` or `/login/setup`, carrying `next`; `done` calls `recordSignIn` and `startSession`. When a code is due, the failure count is reset only by a right code. A switched-off account gets the ordinary `wrong` answer. The pending cookie is httpOnly, path `/login`, and secure in production; deleting it must name the same path.
- [ ] **Step 4: Implement `verifyCode` and `finishSetup`.** One box takes a 6-digit code or a recovery code. Order: pending user, switched off or paused, match, spend, `recordSignIn`, `startSession`, delete the pending cookie, redirect to `safeNext(next)`. A failed spend counts as wrong. `finishSetup` accepts only an authenticator code and calls `enableTotp`, whose new session version goes into the session. An expired pending cookie returns `expired`, shown as `This took too long. Sign in again.` with a link.
- [ ] **Step 5: Build the pages.** Verify: `inputMode="text"`, `autoComplete="one-time-code"`, focus in the box, hint `Lost your phone? Type a recovery code instead.` Setup, on one screen so the codes cannot be missed: 1 scan the QR code, with the key as text below it; 2 the ten recovery codes with a Copy button; 3 a required tick `I saved the recovery codes`, and the code box. The verify page sends somebody without two-step to setup, and the setup page sends somebody who has it to verify.
- [ ] **Step 6: Tighten the rest.** `currentUser` also returns null when `disabledAt` is set or `nextStep(user)` is `"setup"`, so requiring two-step ends sessions that lack it on their next click; the local dev user has role `owner`. `/reset` works only for the owner's email and gains the tick `I also lost my authenticator`, which calls `clearTotp`. `tests/global-setup.ts` enters `totpCode(process.env.ATELIER_TEST_TOTP_SECRET!, ...)`; add that name to `.env.example`.
- [ ] **Step 7: Run** `npx tsx --test tests/*.test.ts` and `npx tsc --noEmit`. Expected: 0 failures, no output. **Commit** `feat: two-step sign-in, required per user`

### Task 5: Joining and resetting by link

**Files:**
- Create: `src/app/invite/page.tsx`, `src/app/invite/LinkForm.tsx`, `src/app/invite/actions.ts`, `src/lib/linkHash.ts`, `tests/invite-link.test.ts`

**Interfaces:**
- Consumes: `findLink`, `acceptInvite`, `acceptReset`, `continueSignIn`, `passwordProblem`, `hashPassword`
- Produces: links of the form `/invite#invite.<token>` and `/invite#reset.<token>`; `parseLinkHash(hash: string): { kind: LinkKind; token: string } | null` in `src/lib/linkHash.ts`; actions `openLink(kind, token): Promise<{ email: string } | null>` and `useLink(state, formData)`

- [ ] **Step 1: Write failing tests**

```ts
const t = "A".repeat(43);
assert.deepEqual(parseLinkHash(`#invite.${t}`), { kind: "invite", token: t });
assert.deepEqual(parseLinkHash(`#reset.${t}`), { kind: "reset", token: t });
for (const bad of ["", "#", `#other.${t}`, "#invite.short", `#invite.${t}!`]) assert.equal(parseLinkHash(bad), null);
// source check: the body of openLink() calls findLink and neither acceptInvite nor acceptReset
```

- [ ] **Step 2: Run them.** Expected: FAIL.
- [ ] **Step 3: Implement.** The token sits after `#`, so it never reaches server logs. The form reads it, calls `openLink`, and shows the email as fixed text. `useLink` checks the password rules and `findLink` before hashing, then accepts and calls `continueSignIn`. If the email gained an account meanwhile, `acceptInvite` throws: show `That email already has an account. Sign in instead.` Any dead link shows `This link has been used, cancelled or has expired. Ask for a new one.` The page works when another person is already signed in on that device.
- [ ] **Step 4: Run the tests.** Expected: PASS. **Commit** `feat: join or reset a password with a one-time link`

### Task 6: Module permissions, enforced on every action

**Files:**
- Create: `src/lib/permissions.ts`, `src/app/no-access/page.tsx`, `tests/permissions.test.ts`, `tests/action-access.test.ts`
- Modify: `src/lib/auth.ts`, every file in `src/app/actions/` with exported actions, `src/app/api/assistant/route.ts`, `src/lib/askAboutFormula.ts`

**Interfaces (Produces):**
- `permissions.ts` (no server imports, so the browser can use it): `MODULES: { key: ModuleKey; label: string }[]`, `type Level = "none" | "view" | "edit" | "full"`, `type Need = Exclude<Level, "none">`, `type Permissions = Record<ModuleKey, Level>`, `parsePermissions(saved: unknown): Permissions` (takes the JSON text or an object), `ALL_FULL: Permissions`, `INVITE_DEFAULT: Permissions`, `allows(p: Permissions, module: ModuleKey, need: Need): boolean`, `SHOWS: Record<ModuleKey, ModuleKey[]>`
- `auth.ts`: `permissionsOf(user: SignedInUser): Permissions` (`ALL_FULL` for the superadmin), `requireAccess(module, level): Promise<SignedInUser>`, `requireAny(...rules: [ModuleKey, Need][]): Promise<SignedInUser>`; both redirect to `/no-access` on refusal

- [ ] **Step 1: Write failing tests**

```ts
// tests/permissions.test.ts
for (const bad of [null, "", "{", "[]", '{"formulas":"admin"}', '{"formulas":true}']) assert.equal(allows(parsePermissions(bad), "formulas", "view"), false);
const p = parsePermissions('{"formulas":"view","materials":"edit","other":"edit"}');
assert.deepEqual([allows(p, "formulas", "view"), allows(p, "formulas", "edit"), allows(p, "materials", "view"), allows(p, "shopping", "view")], [true, false, true, false]);
assert.equal(Object.keys(p).length, 10, "unknown modules are dropped, missing ones are none");
const levels = ["none", "view", "edit", "full"].map((l) => parsePermissions({ formulas: l }));
assert.deepEqual(levels.map((x) => (["view", "edit", "full"] as const).filter((n) => allows(x, "formulas", n)).length), [0, 1, 2, 3]);
assert.equal(INVITE_DEFAULT.settings, "none");
assert.ok(MODULES.filter((m) => m.key !== "settings").every((m) => INVITE_DEFAULT[m.key] === "view"));
assert.ok(SHOWS.production.includes("formulas") && !SHOWS.shopping.includes("formulas"));
```

```ts
// tests/action-access.test.ts: reads the source of every "use server" file under src/app/actions
// 1. each exported async function's first statement awaits requireAccess, requireAny or requireOwner
// 2. requireSession( no longer appears there, except in helpers that are not exported
// 3. the guard found for each action equals the expected one in a table inside the test,
//    copied from Step 3; an action missing from the table fails, so a new one cannot be forgotten
// 4. saveSettings keeps the current aiModel and three provider keys unless isOwner(user)
```

- [ ] **Step 2: Run them.** Expected: FAIL.
- [ ] **Step 3: Put a guard on every action:**

| Guard | Actions |
|---|---|
| `requireOwner` | everything in `backup.ts`; `eraseMaterials` |
| materials full | `deleteIngredient` |
| materials edit | `saveIngredient`, `importIngredients`, `compoundDilution`, `saveBottleLeft`, `addMaterialDilution`, `createQuickIngredient`, `bulkEditIngredients`, `suggestForIngredient`, `saveFills`; `enrich.ts` except as below; `findShopPhoto`, `saveMaterialPhoto`, `findPhotosFor`, `saveFoundPhotos` |
| materials view | `lookupStockTransactions`, `getMaterialPhoto`, `lookupWhereUsed` |
| materials edit or shopping edit | `adjustStock`, `receiveOrder`, `getShopPrice`, `findAtShops` |
| materials view or production view | `lookupBottles` |
| oils full | `deleteInspiredOil`, `deleteOilBottlingRun` |
| oils edit | `saveInspiredOil`, `importOils`, `recordOilBottlingRun`, `saveOilLeft`, `saveOilInternalName`, `saveOilPhoto` |
| formulas full | `deleteFormula` |
| formulas edit | `saveFormula`, `saveFormulaMeta`, `branchFormula`; the assistant route and `askAboutFormula` |
| accords full | `deleteAccord` |
| accords edit | `saveAccord`, `branchAccord` |
| formulas full **and** accords edit | `convertFormulaToAccord`, `bulkConvertFormulasToAccords` |
| accords full **and** formulas edit | `convertAccordToFormula`, `bulkConvertAccordsToFormulas` |
| evaluations full | the four delete and two restore evaluation actions |
| evaluations edit | `saveEvaluation`, `saveAccordEvaluation` |
| production full | `deleteBatch`, `deleteBatchDirect`, `restoreBatch` |
| production edit | `saveBatch`, `saveBatchInternalName`, `recordWeighBatch` |
| labels full | `deleteLabelTemplate` |
| labels edit | `saveLabelTemplate`, `duplicateLabelTemplate`, `renameLabelTemplate` |
| labels full or settings full | `deleteBrandAsset` |
| labels edit or settings edit | `uploadBrandAsset` |
| feeds full | `removeFeed`, `removeFeedDirect`, `restoreFeed` |
| feeds edit | `addFeed`, `toggleFeed`, `refreshAllFeeds` |
| settings full | `removeSupplier`, `removeListName` |
| settings edit | `saveSettings`, `saveManualRate`, `clearRateOverride`; `addSupplier`, `addListName`, `keepListNames`, `changeListName`, `saveLookupOrder` |
| formulas edit or oils edit | `findPerfume`, `findPerfumePhotos` |
| materials, oils, formulas or accords edit | `extractFromDocument` |
| by the record's type, looked up on the server | `duplicateItem`, `importComposition`, `bulkDelete`, `restoreItems`, and the attachment actions (`formula` is formulas, `ingredient` is materials; full for `bulkDelete`, `restoreItems` and deleting an attachment; edit to add or copy; view to list or open) |

For the last row the first statement is `await requireAccess(moduleOf(type), level)`; an unknown type is refused, and attachments by id read the parent type first through one guarded helper. `lookupWhereUsed`, and the names a refused `deleteIngredient` returns, leave out formulas and accords the person may not view and give their number instead. Photo and brand file routes stay open to anyone signed in: they hold no recipe or price.

- [ ] **Step 4: Build `/no-access`:** title `You do not have access`, text `Ask the superadmin if you need this part of the bench.`, and a link to the Bench.
- [ ] **Step 5: Run** all tests and `npx tsc --noEmit`. Expected: 0 failures, no output. **Commit** `feat: every action checks the user's module permissions`

### Task 7: Pages, menu and read-only screens

**Files:**
- Create: `src/lib/visibleData.ts`, `tests/visible-data.test.ts`, `tests/page-access.test.ts`
- Modify: every guarded `page.tsx` under `src/app`, `src/app/layout.tsx`, `src/components/Sidebar.tsx`, `src/components/PaletteProvider.tsx`, `src/components/BenchOverview.tsx`, `src/components/bench-prefs.tsx`, `src/components/SettingsClient.tsx`, and the client components that call actions

**Interfaces:**
- Consumes: Task 6
- Produces: `visibleData<T extends { ingredients: unknown[]; accords: unknown[]; formulas: unknown[] }>(data: T, p: Permissions, page?: ModuleKey): T`, which empties each list unless the person may view that module or `SHOWS[page]` includes it; `useCan(): (module: ModuleKey, need: Need) => boolean` from `bench-prefs.tsx`

- [ ] **Step 1: Write failing tests**

```ts
const data = { ingredients: [1], accords: [2], formulas: [3], settings: {} };
const only = (m: string) => parsePermissions({ [m]: "view" });
assert.deepEqual(visibleData(data, only("shopping"), "shopping"), { ...data, accords: [], formulas: [] });
assert.deepEqual(visibleData(data, only("production"), "production"), data);
assert.deepEqual(visibleData(data, only("feeds")), { ...data, ingredients: [], accords: [], formulas: [] });
assert.deepEqual(visibleData(data, ALL_FULL), data);
// tests/page-access.test.ts, on the source:
// every page.tsx except login, register, reset, offline, invite and no-access calls requireAccess,
// requireAny or requireOwner, or is the Bench, Deleted or Settings page, which call requireSession and permissionsOf;
// every getBenchData() result in a page or in PaletteProvider goes through visibleData()
```

- [ ] **Step 2: Run them.** Expected: FAIL.
- [ ] **Step 3: Guard the pages** with `view` on their module. Formula compare needs formulas, accord compare needs accords. Import needs edit on materials, oils, formulas or accords and offers only those targets. Production, Labels, Inspired Oils, Formulas and Accords load batches, evaluations, oils and label designs only where the person may view that module or `SHOWS` includes it. Deleted lists only viewable types. The two leftover pages `supplier-preview` and `ui-playground` need `requireOwner`.
- [ ] **Step 4: Filter the frame:** the menu and its counts, search results and page links, and each Bench card, figure and button. A menu group with nothing left is not shown.
- [ ] **Step 5: Show only the buttons a level allows.** In every client component that calls an action, `useCan()` hides the buttons whose action needs more: `view` loses add, edit, import, stock and delete; `edit` loses only delete, put back and bulk delete; opening, searching, printing and exporting stay. A bench page opened with `view` shows its lines without editable boxes.
- [ ] **Step 6: Split Settings.** Everybody gets a **My account** tab with `Account` and `Privacy Mode`, and it is the only tab without Settings access. With `view`, the shared tabs show but their save buttons are hidden. AI and backup panels are for the superadmin.
- [ ] **Step 7: Run** all tests, `npx tsc --noEmit`, and eslint on the changed files. Expected: 0 failures and no new errors. **Commit** `feat: pages, menu and search follow the user's permissions`

### Task 8: The Users tab

**Files:**
- Create: `src/app/actions/users.ts`, `src/components/UsersPanel.tsx`, `src/components/PermissionGrid.tsx`, `tests/users-panel.test.ts`
- Modify: `src/components/SettingsClient.tsx`, `src/app/settings/page.tsx`, `src/app/login/actions.ts`

**Interfaces:**
- Consumes: `requireOwner`, `MODULES`, `parsePermissions`, `INVITE_DEFAULT`, `UserRow`, `setPermissions`, `updateUser`, `setTwoStepRequired`, `endSessions`, `deleteUser`, `createLink`, `listUsers`, `listOpenInvites`, `cancelInvite`, `setDisabled`, `clearTotp`
- Produces: `inviteUser(email, permissions: Permissions, twoStepRequired: boolean): Promise<{ ok: true; hash: string } | { ok: false; message: string }>`, `makeResetLink(userId)` with the same result, `cancelInvitation(id)`, `savePermissions(userId, permissions: Permissions)`, `switchUser(id, on: boolean)`, `resetTwoStep(id)`, `saveUser(id, { name, email })`, `requireTwoStep(id, required: boolean)`, `signOutUser(id)`, `removeUser(id)`, each `Promise<{ ok: boolean; message: string }>`; `PermissionGrid({ value, onChange }: { value: Permissions; onChange: (next: Permissions) => void })`; `moveAuthenticator(formData)`, `startTwoStep()` and `stopTwoStep(formData)` in `login/actions.ts`

- [ ] **Step 1: Write failing tests:** `PermissionGrid` rendered to markup has 10 rows, each a radio group named after its module with exactly `No access`, `View`, `Edit`, `Full`, and the saved level checked. On the source: every export of `actions/users.ts` starts with `await requireOwner()`.
- [ ] **Step 2: Run them.** Expected: FAIL.
- [ ] **Step 3: Implement the actions.** `inviteUser` refuses a bad email and one that already has an account. `inviteUser` and `savePermissions` store the result of `parsePermissions`, never the raw input. Every action on a user refuses the superadmin's own row. `startTwoStep` is for somebody whose two-step is optional: `ensureTotpSecret`, `startPending`, `/login/setup`. `stopTwoStep` checks the password and a code, refuses when two-step is required, then `clearTotp` and a new session. `moveAuthenticator` is for a new phone: it checks the password and a current or recovery code, then `clearTotp`, `startPending`, and `/login/setup`.
- [ ] **Step 4: Build the tab,** last in the row and only for the superadmin. Three parts:
  - **Invite someone:** email box, the permission grid starting at `INVITE_DEFAULT`, `Two-step sign-in` as `Required` or `Optional` starting at `Required`, and `Create link`. Above the grid: `Set all to` with the four levels. The link is `window.location.origin + "/invite" + hash`, shown once with `Copy link`, `Works once, for 72 hours.` and `Send it to them yourself. It is not shown again.`
  - **Waiting:** email, when it expires, `Cancel`.
  - **People:** name, email, `Superadmin` or `User`, two-step `On`, `Not set up` or `Optional`, last sign-in, and `Manage`. That opens one window: name and email; the permission grid; two-step `Required` or `Optional`; then `Reset link`, `Reset two-step`, `Sign out everywhere`, `Switch off` or `Switch on`, and `Delete user`, which stands apart from the rest. The last five ask to confirm, and delete says `Their work stays. This cannot be undone.` No `Manage` on the superadmin's row.
- [ ] **Step 5: Explain what a level lets through.** Under the grid, one line for each module set above `No access` that shows another: `Production also shows formulas, accords, materials and oils, with quantities and costs.` The text comes from `SHOWS` in `src/lib/permissions.ts`. In `My account` add `Move to a new phone`, and for people whose two-step is optional `Turn on two-step sign-in` or `Turn off`.
- [ ] **Step 6: Run** all tests, `npx tsc --noEmit`, and eslint on the changed files. Expected: 0 failures and no new errors. **Commit** `feat: superadmin invites and manages users in Settings`

### Task 9: Whole-flow check, notes and going live

**Files:**
- Modify: `README.md` (the Sign-in section), `src/app/register/page.tsx` (its lede: `This is the superadmin account. Everyone else joins by your invitation.`)

- [ ] **Step 1: Walk through it in a browser** on the approved Neon branch, at 1280 and 412px: superadmin sets up two-step; invites; the link opens twice and works once; the new user joins and sees only the modules they were given, and no Users tab, AI keys or backup; with Shopping alone, no formula name appears anywhere in the page source or network replies; with View, no add, edit or delete button works or shows; with Edit, adding and changing work and deleting does not, also when the delete action is called directly; a permission changed by the superadmin counts on the next click; a wrong code, a reused code and a recovery code; ten wrong codes pause the account; switching off, signing out everywhere and deleting each end an open session on its next click; an Optional user signs in with the password alone, and is sent to setup on the next click after being switched to Required; reset link; `Move to a new phone`; `/reset` with the authenticator tick.
- [ ] **Step 2: Update the README** and run `npx next build`, then `graphify update .`. Expected: exit 0. **Commit** `docs: invited users and two-step sign-in`
- [ ] **Step 3: Before going live,** confirm with the owner that `ATELIER_SETUP_CODE` is set in Vercel and that they have it. It is the only way back in if two-step setup goes wrong.
- [ ] **Step 4: With the owner's yes,** run `scripts/add-invited-users.sql` on the live database and check that the one account is unchanged. The live app keeps working with the added columns.
- [ ] **Step 5: With the owner's yes,** merge and push. The owner signs in at once and sets up two-step. Then delete the Neon test branch, with their yes.
