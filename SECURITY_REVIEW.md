# Security Review — Atelier (perfumery-atelier)

- **Date:** 2026-10-08
- **Commit reviewed:** `0c29114` on `main`, whole repository (not a diff)
- **Method:** static, read-only source review. No code was changed, no packages installed, no requests sent to production, no database connections made, no secret values read or printed.
- **Standards:** OWASP ASVS 5.0 Level 2, OWASP Top 10:2025, OWASP API Security Top 10:2023, Node.js and serverless practice.
- **Not done:** `npm audit` (needs a network call that was not approved), dynamic testing, and any check of the Vercel, Neon or GitHub dashboards.

## Status on 2026-10-09

The fixes described in the table below are live at `v0.20.0` and later; this section records what has happened since.

- **Deployed.** Sign-in and the fixes for F-01 to F-06, F-08, F-09 and F-12 are in production. Signed out, every page redirects to sign-in, writes are refused, and the security headers are present; this is re-checked after each release.
- **Dependency audit run** (it had been skipped for want of a network call). `npm audit` reported 29 advisories. Six applied to the app's own `next@16.3.6`, the most serious a server-side request forgery in image optimisation; all are fixed by the upgrade to `next@16.3.8`. `sharp` and `source-map-js` were patched for one advisory each. After the upgrade no advisory applies to the app's own copy of Next.js.
- **F-07 `omniroute` — removed on 2026-10-09.** The package and the 1,010 packages it brought with it are out of the lockfile (1,852 packages down to 842), along with the only install-script allowance in `package.json`. No remaining advisory is critical or high in anything the app ships with. What is left: four moderate advisories that trace to an old `esbuild` inside `drizzle-kit`, concerning esbuild's development server, which this app never runs; and five high advisories in lint tooling that is development-only. `better-auth` and `@neondatabase/auth` are still installed and still unused; they are what keep `drizzle-kit` counted as a runtime dependency. The OmniRoute actually in use is a separate global install and is the owner's to keep updated: versions up to 3.8.50 are in the range of GHSA-hf57-cqmx-p4gr.
- **CI added.** `.github/workflows/ci.yml` runs type-check, the test suite and a production build on every push to `main` and every pull request, with read-only permissions and no install scripts. The audit of runtime dependencies now fails the run on any high or critical advisory. CodeQL, Dependabot and secret scanning are GitHub settings and are still not confirmed.
- **Related corrections since the review.** The dashboard and the Shopping page no longer count or list deleted records; both were reading the full lists that are kept so formulas can resolve deleted materials.
- **Still open, unchanged:** F-05 (no rate limit on AI actions; set provider spend caps), F-10, F-11, encryption of stored provider keys, and the owner actions listed below.

## Remediation status (written 2026-10-08)

Fixes were applied to the working tree after the review below was written. Nothing is committed or deployed yet. The findings further down describe the code **as reviewed at `0c29114`**; this table is the current state.

**Current verdict: CONDITIONAL PASS.** The conditions are the three owner actions listed under the table.

| Finding | Status | What changed |
|---|---|---|
| F-01 No authentication | **Fixed** | User account sign-in. One owner account, registered once at `/register` behind `ATELIER_SETUP_CODE`; a partial unique index makes a second owner impossible. Passwords stored as scrypt (N=2^17, r=8, p=1, per-password salt) in a new `users` table. Sessions are HMAC-signed cookies carrying the user and a session version, re-checked against the database on every page and action. `requireSession()` is the first statement of all 52 data Server Actions and all 15 data pages; `src/proxy.ts` turns signed-out requests away first. Ten wrong passwords pause the account for 15 minutes. Locked until `AUTH_SECRET` is set and the table exists |
| F-02 Keys sent to browser | **Fixed** | `toClientSettings()` blanks both keys before any Client Component receives settings. The settings form shows "Saved — leave blank to keep", with a checkbox to remove a key. Keys are still stored unencrypted in the database |
| F-03 SSRF in feeds | **Fixed** | `src/lib/publicFetch.ts`: public addresses only, http/https only, no credentials, redirects re-checked per hop, 5 MB cap, one deadline. YouTube detection is by hostname |
| F-04 Unvalidated action input | **Fixed** | `zod` schemas on the four restore actions, the JSON form fields and id lists; `bulkEditIngredients` can no longer set `id` or `createdAt` |
| F-05 No rate limiting | **Partly fixed** | Upload type check added; sign-in attempts are throttled. AI actions are now owner-only but still have no rate limit — set spend caps with the providers |
| F-06 No security headers | **Fixed** | `nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`, `Permissions-Policy`, and a CSP limited to `frame-ancestors`, `base-uri`, `form-action`, `object-src`. No `script-src` policy yet |
| F-07 `omniroute` dependency | **Open — your decision** | Not removed, because you may launch the local router from it. `uuid` import replaced with Node's built-in `randomUUID`, so the undeclared dependency is gone |
| F-08 Stored URLs as links | **Partly fixed** | Feed items with `javascript:`, `data:` or `vbscript:` links are dropped and thumbnails must be web URLs. Fields you type yourself are unchanged |
| F-09 CSV formulas | **Fixed** | Text starting with `=`, `+`, `-`, `@` is exported with a leading apostrophe; signed numbers, with or without a unit, are untouched |
| F-10 Upstream error text | Open | Left as is: these messages are how you diagnose a bad key or feed, and they now reach only the signed-in owner |
| F-11 Non-atomic writes | Open | Left as is: changing stock arithmetic carries more regression risk than the finding, now that only the owner can call it |
| F-12 Committed artefacts | **Fixed (staged)** | `.claudemem/`, `playwright-report/`, `test-results/`, `perfumery.db`, `tmp_div_check.txt` ignored and removed from the index; files remain on disk |

Correction to F-04 as first written: `importIngredients` copies only from a fixed set of fields, so its `fields` argument could not set arbitrary columns. It was not changed.

**Verification performed:** type-check clean; 31/31 unit tests (9 new, covering session tokens, the setup code, password hashing and CSV export); production build succeeds; lint errors went from 12 to 8, none in changed code. Against a local production server: every page redirects to sign-in when signed out, non-GET requests get 401, forged and old-format cookies are refused, the security headers are present, and no provider key appears in any page. Two public feeds (one over http with a redirect, one YouTube) and a YouTube handle still resolve through the new fetch guard. An earlier single-password version of sign-in was driven end to end in a headless browser (wrong and right password, all 13 pages, sign-out, off-site `next` targets, throttling); the account version reuses its proxy, cookie and redirect handling.

**Not verified:** no data-writing Server Action was executed, to avoid changing your database; they share the session check that the page renders exercised. Nothing was tested on Vercel.

**Residual risks to know about:**
- The per-address sign-in throttle lives in server memory, so on serverless it only slows guessing. The lasting limit is the per-account pause stored in the database; it also means someone who knows your email can pause your sign-in for fifteen minutes at a time.
- There is no password-reset email. Recovery is `DELETE FROM users;` in Neon followed by registering again with the setup code.
- The account flow (register, sign in, change password) was not run against a real database, because the accounts table had not been created at the time of writing. Queries were checked by inspecting the generated SQL; password hashing, session tokens and the setup code are unit-tested.
- Signing out clears the cookie on that device only. To revoke a stolen session, change the password (ends all other sessions) or `AUTH_SECRET`.
- The address check and the request resolve DNS separately, so a feed host that changes its DNS between the two could still reach a private address. This needs a hostile DNS server and is now owner-only.

**Owner actions still required:**
1. Run `scripts/create-users-table.sql` in Neon, set `AUTH_SECRET` (32+ random characters) and `ATELIER_SETUP_CODE` (12+ characters) in Vercel for every environment, then register the owner account. Do this **before or immediately after** deploying: until then the live app shows only a "locked" notice.
2. Rotate the Google and OpenAI keys if either was saved in Settings while the app was publicly reachable, and set provider spend caps.
3. Decide on `omniroute` (F-07), confirm the GitHub repository is private, and run `npm audit`.

## Executive verdict (as reviewed, before fixes)

**BLOCK RELEASE** for any deployment reachable from the public internet.

The application has no authentication or authorization of any kind. Every page and every Server Action is callable by anyone who can reach the URL, and three pages send the stored Google and OpenAI API keys to the browser. If the production URL is already public, treat any AI keys saved in Settings as exposed.

If the production deployment is in fact gated by Vercel Deployment Protection (this cannot be seen from the repository — see "Unverified controls"), the verdict becomes **CONDITIONAL PASS**: the platform gate is then the only control, and findings F-01 to F-05 still need fixing before that gate is ever relaxed.

| Severity | Count | Findings |
|---|---|---|
| Critical | 1 | F-01 |
| High | 2 | F-02, F-03 |
| Medium | 4 | F-04, F-05, F-06, F-07 |
| Low | 5 | F-08 to F-12 |
| Defense in depth | 3 | D-01 to D-03 |
| Needs manual verification | 6 | see "Unverified controls" |

## Architecture and attack surface

| Layer | What is there |
|---|---|
| Framework | Next.js 16.3.6 App Router, React 19.2.8, all pages `force-dynamic` |
| Server entry points | 4 `"use server"` modules exporting about 55 Server Actions: `src/app/actions/index.ts`, `enrich.ts`, `extract.ts`, `feeds.ts`. No `route.ts` handlers, no `proxy.ts`/`middleware.ts`, no cron routes |
| Database | Neon Postgres over HTTP (`@neondatabase/serverless`) through Drizzle, one connection string `DATABASE_URL` |
| Auth | None wired. `better-auth` and `@neondatabase/auth` are installed and a Neon Auth URL is present in the environment, but nothing in `src/` imports them |
| Outbound requests | Supplier pages (allowlisted), RSS/Atom/YouTube feeds (not restricted), PubChem, Wikipedia, `open.er-api.com`, Google/OpenAI/OmniRoute model APIs |
| File input | Image/PDF upload to `extractFromDocument`, forwarded to the model; Server Action body limit raised to 5 MB |
| Client | PWA; service worker caches the offline shell, `/_next/static/` and images only |
| CI/CD | No `.github/workflows`. Deploys through Vercel's Git integration |

Trust boundary as built: the public internet talks directly to Server Actions, which talk directly to the database with the owner connection string. There is no identity anywhere in between.

## Confirmed findings

### F-01 — No authentication or authorization on any page or Server Action

- **Severity:** Critical · **Confidence:** High (code); exposure depends on Vercel Deployment Protection
- **Mapping:** CWE-306, CWE-862 · OWASP A01:2025 Broken Access Control · API2:2023, API5:2023 · ASVS V6, V8
- **Evidence:**
  - No `proxy.ts` or `middleware.ts` exists; a repo-wide search for `better-auth`, `@neondatabase/auth`, `getSession`, `cookies()` and `headers()` in `src/` returns nothing.
  - Every exported function in `src/app/actions/index.ts:7-1229`, `src/app/actions/feeds.ts:14-161`, `src/app/actions/enrich.ts:100-159` and `src/app/actions/extract.ts:67` goes straight to `getDb()` with no caller check.
- **Attack scenario:** Anyone who learns the deployment URL opens the app and reads every material, supplier price, formula and batch. Server Action IDs ship in the public JavaScript bundle, so the same person can call `bulkDelete`, `deleteFormula`, `saveSettings`, `restoreBatch` or `importIngredients` directly with a POST.
- **Impact:** Full read, modification and deletion of all business data; loss of formula confidentiality; control of settings including the AI keys.
- **Safe validation:** Open the production URL in a private browser window that is not signed in to Vercel. If the dashboard renders, the finding is live. Do not submit any form.
- **Minimal fix:**
  1. Immediately, with no code change: enable Vercel Authentication (Deployment Protection) for production so the app keeps working exactly as it does now, but only for you.
  2. In code: wire the already-provisioned Neon Auth / Better Auth, add `proxy.ts` to redirect signed-out visitors, and call one shared `requireUser()` as the first line of every Server Action and at the top of each page's data load. The Next.js 16 guides (`node_modules/next/dist/docs/01-app/02-guides/authentication.md`, `data-security.md`) are explicit that the proxy alone is not enough because actions are reachable directly.
- **Regression test:** A Playwright test with no session that expects a redirect to sign-in for `/`, `/settings` and `/formulas`, plus a unit test that calls each exported action without a session and expects it to throw.

### F-02 — AI provider API keys stored in plaintext and sent to the browser

- **Severity:** High (Critical in combination with F-01) · **Confidence:** High
- **Mapping:** CWE-200, CWE-312, CWE-522 · OWASP A02:2025, A04:2025 · API3:2023 · ASVS V11, V14
- **Evidence:**
  - Keys are plain `text` columns: `src/db/schema.ts:386-387`.
  - The full settings row, keys included, is passed as a prop to Client Components and therefore serialized into the page payload:
    - `src/app/settings/page.tsx:31-36` → `SettingsClient` (also rendered into the inputs at `src/components/SettingsClient.tsx:755` and `:765`; `type="password"` only masks the display)
    - `src/app/production/page.tsx:25` → `ProductionClient`
    - `src/app/inspired-oils/page.tsx:14` → `InspiredOilsClient`
- **Attack scenario:** A visitor loads `/production` or `/settings`, views the page source and copies the Google and OpenAI keys, then spends against your account.
- **Impact:** Billing abuse and loss of the provider accounts' confidentiality. Whether keys are currently saved in the database was not checked (no database access was made).
- **Safe validation:** On your own machine, load `/production`, view source and search for `googleApiKey`.
- **Minimal fix:** Never send key values to the client. Pass only the fields each component uses (the other pages already do this, for example `alcoholPricePerG`), send the settings form a boolean such as `hasGoogleKey`, and keep the existing "only overwrite when the field is submitted non-empty" behaviour so saving still works. Prefer environment variables over database storage for the keys; if they stay in the database, encrypt them with a key held in an environment variable. Rotate both keys after the fix.
- **Regression test:** Render the three pages in a test and assert the response body contains neither stored key value.

### F-03 — Unrestricted server-side fetch in feeds (SSRF)

- **Severity:** High while unauthenticated; Medium once F-01 is fixed · **Confidence:** High
- **Mapping:** CWE-918 · OWASP A01:2025 (SSRF) · API7:2023 · ASVS V1 (SSRF protections)
- **Evidence (source → sink):**
  - `addFeed` takes `formData.get("url")` and passes it to `fetchFeed(url)`: `src/app/actions/feeds.ts:16`, `:41`. `fetchFeed` calls `fetch(url)` with no scheme, host or address check and follows redirects: `src/lib/feeds.ts:85-95`.
  - `restoreFeed(feed: any)` writes any `url` into the table, and `refreshAllFeeds` then fetches it: `src/app/actions/feeds.ts:73-78`, `:152-161`.
  - The YouTube branch triggers on the substring `youtube.com` anywhere in the input and then fetches the raw input: `src/app/actions/feeds.ts:24`, `src/lib/feeds.ts:70-76`. `http://internal-host/?youtube.com/` passes.
  - Results are reflected: the upstream status goes back in the error string (`feeds.ts:44-49`), and parsed titles and items are stored and displayed.
  - There is no response-size cap (`res.text()`), and `fast-xml-parser` runs with `maxTotalExpansions: Infinity` by default.
- **Attack scenario:** A caller submits internal or loopback addresses and uses the differing errors to map what is reachable from the server, reads any XML-shaped internal response through the stored feed items, or points the fetch at a very large body to exhaust function memory.
- **Impact:** Internal network probing from your server's address, limited data read-back, and denial of service. On Vercel there is no classic cloud metadata endpoint, which limits the worst case; on a local or self-hosted run the loopback OmniRoute service and the LAN are reachable.
- **Safe validation:** On `localhost` only, add a feed with URL `http://127.0.0.1:9/`. A "Could not read that feed" error confirms the server attempted the connection.
- **Minimal fix:** Reuse the guard that already exists in `src/lib/supplierSource.ts` (HTTPS only, no credentials or port, public-address DNS check, manual redirects re-checked on every hop, bounded read) for `fetchFeed` and `resolveYouTube`. Parse the URL and compare `hostname` for the YouTube test instead of a substring match. Legitimate public feeds keep working.
- **Regression test:** Unit tests asserting `fetchFeed` rejects `http://`, `127.0.0.1`, `169.254.169.254`, `10.0.0.1`, a redirect to a private address, and a body over the size cap.

### F-04 — Unvalidated objects written straight to the database (mass assignment)

- **Severity:** Medium · **Confidence:** High
- **Mapping:** CWE-915, CWE-20 · OWASP A06:2025 Insecure Design · API3:2023 · ASVS V2
- **Evidence:**
  - `restoreEvaluation(item: any)` and `restoreAccordEvaluation(item: any)` insert and upsert the caller's object as-is: `src/app/actions/index.ts:689-701`. `restoreFeed(feed: any)`: `src/app/actions/feeds.ts:73-78`.
  - `restoreBatch(batchData: any)` trusts caller-supplied `deductions` and applies them to stock: `src/app/actions/index.ts:815-840`.
  - `bulkEditIngredients(ids, updates)` sets any ingredient column the caller names: `src/app/actions/index.ts:1102-1112`.
  - `importIngredients(rows, fields)` copies caller-named fields into the update: `src/app/actions/index.ts:340-344`.
  - `JSON.parse` of `additives`, `suppliers` and `components` is cast, not validated: `src/app/actions/index.ts:33`, `:112`, `:426`, `:476`.
- **Attack scenario:** A direct action call sets `id`, `createdAt` or `deletedAt` on arbitrary rows, drains stock through a crafted `deductions` array, or stores a `components` value of the wrong shape so that every page reading that formula throws.
- **Impact:** Data integrity loss and a persistent application error until the row is repaired by hand.
- **Safe validation:** Code reading is sufficient; TypeScript types are erased at runtime and none of these paths call a validator.
- **Minimal fix:** `zod` is already a dependency. Add a schema per action argument (`Component[]`, `SupplierOffer[]`, the restore payloads, an allowlist of editable ingredient columns) and parse before writing. Schemas that mirror what the UI already sends do not change behaviour.
- **Regression test:** Per action, one test with a valid payload and one with an extra or wrong-typed field that must be rejected.

### F-05 — No rate limiting or size checks on paid AI and outbound operations

- **Severity:** Medium · **Confidence:** High
- **Mapping:** CWE-770 · OWASP A06:2025 · API4:2023 Unrestricted Resource Consumption, API6:2023
- **Evidence:** `enrichMaterial` (`src/app/actions/enrich.ts:100`), `bulkEnrichIngredient` (`src/app/actions/index.ts:1114`) and `extractFromDocument` (`src/app/actions/extract.ts:67-74`, which accepts any file type up to the 5 MB limit set in `next.config.ts:6`) call paid model APIs on every request with no throttle. `refreshAllFeeds` and `addFeed` have none either.
- **Attack scenario:** A script calls the scan action in a loop and runs up model charges, or holds 60-second function invocations open.
- **Impact:** Cost and availability.
- **Minimal fix:** After F-01, add a small per-user limiter on these actions (Vercel Firewall rate-limit rule, or a counter in the database), and check `file.type` against images and PDF and `file.size` in `extractFromDocument`. Set spending caps on the provider accounts.
- **Regression test:** A test that the scan action rejects a `text/html` file and a file over the limit.

### F-06 — No security response headers or Content Security Policy

- **Severity:** Medium · **Confidence:** High
- **Mapping:** CWE-693, CWE-1021 · OWASP A02:2025 Security Misconfiguration · ASVS V3
- **Evidence:** `next.config.ts:3-9` defines no `headers()`, and there is no `vercel.json` or proxy that adds any.
- **Impact:** The app can be framed by another site (clickjacking on delete and save buttons), and there is no CSP as a second line of defence if an injection is ever introduced.
- **Minimal fix:** Add `headers()` in `next.config.ts` with `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `X-Frame-Options: DENY` (or CSP `frame-ancestors 'none'`), and a `Permissions-Policy`. Introduce CSP in `Content-Security-Policy-Report-Only` first so nothing breaks: the app uses inline styles, Google Fonts through `next/font` (self-hosted), and feed thumbnails from arbitrary image hosts.
- **Regression test:** A Playwright check that the document response carries the expected headers.

### F-07 — Heavy unused runtime dependency with an allowed install script

- **Severity:** Medium · **Confidence:** High on the facts, Medium on exploitability
- **Mapping:** CWE-1357, CWE-829 · OWASP A03:2025 Software Supply Chain Failures
- **Evidence:**
  - `omniroute` is a production dependency (`package.json:27`) and is the only package explicitly allowed to run its install script (`package.json:50-52`, `postinstall: node scripts/build/postinstall.mjs`).
  - Nothing in `src/` imports it; the app only talks to an OmniRoute server over HTTP through `OMNIROUTE_BASE_URL` (`src/lib/aiWrapper.ts:11-14`).
  - It brings 77 direct dependencies, including native and credential-related optional packages (`keytar`, `koffi`, `tls-client-node`, `onnxruntime-node`), into a lockfile of 1,852 packages.
  - `better-auth`, `@neondatabase/auth` (a beta) and `@neon/config` are also installed without being imported from `src/`.
  - `uuid` is imported at `src/app/actions/index.ts:5` but is not declared in `package.json`; it resolves only as a transitive dependency (11.1.1).
- **Impact:** A much larger set of third-party code runs at install time on your machine and in Vercel builds than the app needs, and the build depends on a package you do not pin.
- **Minimal fix:** This is your decision, because you may be using the package to launch the local router. If so, install it globally or move it to `devDependencies`; the deployed app does not need it. Declare `uuid` explicitly (or use the existing `uid()` helper). Remove the unused auth packages or wire them in under F-01.
- **Regression test:** `npm ci && npm run build` in a clean checkout.
- **Positive notes:** lockfile v3, every package resolved from `registry.npmjs.org`, none missing an integrity hash.

### F-08 — Stored URLs are rendered as links without a scheme check

- **Severity:** Low · **Confidence:** High
- **Mapping:** CWE-79, CWE-601 · OWASP A05:2025 Injection
- **Evidence:** Feed item links from third-party XML (`src/components/FeedPanel.tsx:37`), `sourceUrl` (`FormulaMeta.tsx:184`, `AccordMeta.tsx:56`), supplier and SDS links (`MaterialEditor.tsx:814`, `:1289`, `MaterialModal.tsx:569`).
- **Why it is Low:** React 19 replaces `javascript:` URLs at render time (confirmed present in the installed `react-dom` 19.2.8), and all links carry `rel="noopener noreferrer"`. The remaining risk is a link to a phishing page from a hostile feed.
- **Minimal fix:** Accept only `http:` and `https:` when storing these fields.

### F-09 — CSV export does not neutralise spreadsheet formulas

- **Severity:** Low · **Confidence:** High
- **Mapping:** CWE-1236
- **Evidence:** `csvCell` quotes delimiters only: `src/lib/export.ts:26-28`. Cell values can originate from imports, AI output and feeds.
- **Minimal fix:** Prefix cells starting with `=`, `+`, `-`, `@`, tab or carriage return with a single quote on export.

### F-10 — Upstream error text returned to the caller and stored

- **Severity:** Low · **Confidence:** High
- **Mapping:** CWE-209 · OWASP A10:2025 Mishandling of Exceptional Conditions
- **Evidence:** Provider and network error messages are concatenated into returned results (`src/app/actions/enrich.ts:125-144`, `src/app/actions/feeds.ts:44-49`) and saved to `feeds.lastError` (`feeds.ts:141-147`). There is no server-side logging or monitoring of failures at all.
- **Minimal fix:** Return a short generic message, log the detail server-side.

### F-11 — Non-atomic multi-step writes

- **Severity:** Low · **Confidence:** Medium
- **Mapping:** CWE-362
- **Evidence:** No transaction is used anywhere in `src/` (the Neon HTTP driver executes statement by statement). Examples: lot number read then increment (`src/app/actions/index.ts:132-135`), stock read-modify-write (`:237-258`), batch reversal then insert then draw (`:712-778`).
- **Impact:** Concurrent requests, or a failure mid-sequence, can leave stock or lot numbers inconsistent. This matters mostly once F-01 lets outsiders trigger concurrency.
- **Minimal fix:** Use a SQL increment (`stock_g = stock_g + $1`) and Drizzle's `db.batch([...])` for grouped writes.

### F-12 — Working artefacts committed to the repository

- **Severity:** Low · **Confidence:** High on presence; no secrets found
- **Mapping:** CWE-538
- **Evidence:** Tracked: `.claudemem/index.db`, `playwright-report/` (including screenshots of the running app), `test-results/`, `graphify-out/`, `perfumery.db`, `tmp_div_check.txt`, and 16 one-off `patch*.js`, `fix_*.js`, `test-*.js` scripts at the root.
- **Checked:** A pattern scan of the full git history and of these files for Google, OpenAI, Neon, GitHub, private-key and connection-string formats found nothing (the only matches were minified Playwright report code). `.env.local` and `.vercel` are correctly ignored and no env file was ever committed.
- **Impact:** If the GitHub repository is public, screenshots and tool caches disclose business data.
- **Minimal fix:** Add these paths to `.gitignore` and `git rm --cached` them. Confirm the repository is private.

## Defense in depth

- **D-01 — DNS re-resolution in the supplier fetcher.** `src/lib/supplierSource.ts:77` validates the resolved addresses and `:141` resolves again when fetching. Because hosts are restricted to a fixed allowlist of supplier domains, exploiting this needs control of one of those domains' DNS. Otherwise this module is well built: HTTPS only, no credentials or ports, redirects handled manually and re-validated, 1 MB cap, 10 s timeout, content-type check.
- **D-02 — Predictable identifiers.** `uid()` is a timestamp plus `Math.random()` (`src/db/index.ts:23-24`). Identifiers are not secrets, but with F-01 open they are easy to enumerate. `crypto.randomUUID()` is a drop-in for new rows.
- **D-03 — Service worker image cache.** `public/sw.js:29-40` caches every image response, including third-party feed thumbnails, with no size bound. No page data or authenticated response is cached, which is correct.

Reviewed and found sound: all SQL goes through Drizzle with bound parameters, including the two `sql` template jsonb queries (`src/db/queries.ts:126-140`); no `dangerouslySetInnerHTML` with data (the one use is a static stylesheet); the print export escapes HTML (`src/lib/export.ts:72-73`); Server Actions get Next.js's built-in Origin/Host CSRF check; supplier page text is passed to the model as quoted data and model output is schema-validated before use.

## Remediation plan

| Priority | When | Action | Findings |
|---|---|---|---|
| P0 | Today | Enable Vercel Deployment Protection on production; confirm in a private window | F-01 |
| P0 | Today | Rotate the Google and OpenAI keys if any were ever saved in Settings while the URL was public; set provider spend caps | F-02, F-05 |
| P0 | Before release | Stop sending key values to the client on `/settings`, `/production`, `/inspired-oils` | F-02 |
| P1 | Before release | Real sign-in: `proxy.ts` plus `requireUser()` in every action and page loader | F-01 |
| P1 | Before release | Apply the supplier-fetch guard to feeds and YouTube resolution | F-03 |
| P1 | Before release | `zod` validation on all action inputs; replace `any` restore payloads | F-04 |
| P2 | Next 2 weeks | Rate limits and file checks on AI actions | F-05 |
| P2 | Next 2 weeks | Security headers, CSP in report-only | F-06 |
| P2 | Next 2 weeks | Remove or relocate `omniroute`, declare `uuid`, drop unused auth packages or use them | F-07 |
| P2 | Next 2 weeks | CI: lint, type-check, tests, `npm audit`, CodeQL, Dependabot, secret scanning | Coverage gap |
| P3 | Backlog | URL scheme checks, CSV neutralisation, generic errors plus logging, atomic writes, untrack artefacts, least-privilege database role | F-08 to F-12 |

Every item above can be done without changing what the app does for a signed-in owner. None has been applied; this review made no code changes.

## Security coverage matrix

| # | Area | Status | Notes |
|---|---|---|---|
| 1 | Authentication, sessions, JWT/OAuth, reset, MFA | **Fail** | None implemented (F-01) |
| 2 | Authorization, RBAC, IDOR, tenant isolation | **Fail** | No identity, so no access control; single-tenant data model |
| 3 | Validation, SQLi, command injection, XSS, CSRF, open redirect | Partial | SQLi, XSS, CSRF, redirects sound; input validation missing (F-04, F-08) |
| 4 | Server Actions, webhooks, SSRF, rate limiting | **Fail** | SSRF in feeds (F-03), no rate limits (F-05); no webhooks exist |
| 5 | Cookies, CORS, CSP, headers | **Fail** | No headers (F-06); app sets no cookies and no CORS |
| 6 | File upload, storage, download authorization | Partial | Upload is forwarded to the model, not stored; no type check (F-05) |
| 7 | Database permissions, queries, migrations, RLS | Partial | Queries parameterized; role privileges and RLS unverified; schema applied with `drizzle-kit push` |
| 8 | Secrets, env vars, crypto, client exposure | **Fail** | Keys in plaintext and sent to client (F-02); no `NEXT_PUBLIC_` secrets; nothing in git history |
| 9 | Dependencies, lockfile, install scripts | Partial | Lockfile clean; oversized surface (F-07); `npm audit` not run |
| 10 | Vercel functions, previews, caching, cron | Partial | All pages dynamic, no cron, no cached private data; protection settings unverified |
| 11 | Logging, errors, leakage, monitoring | **Fail** | No logging or monitoring; upstream errors returned (F-10) |
| 12 | CI/CD, secret scanning, SAST | **Fail** | No workflows at all |

## Unverified cloud and dashboard controls

These decide how exposed the findings are and cannot be read from the repository:

1. **Vercel Deployment Protection** — whether production and preview URLs require Vercel sign-in. This is the single most important unknown. Plan availability for protecting the production domain should be checked in the dashboard.
2. **Vercel environment variables** — which variables exist in Production and Preview, and whether previews share the production `DATABASE_URL`. `OMNIROUTE_BASE_URL` defaults to a loopback address that cannot work on Vercel.
3. **Neon role and network** — whether `DATABASE_URL` is the database owner role, whether IP allow-listing or branch protection is on, and whether point-in-time restore is available as the recovery path for destructive calls.
4. **Whether AI keys are stored in the `settings` row** — not queried.
5. **GitHub repository** — visibility (public or private), branch protection on `main`, secret scanning and push protection, Dependabot alerts.
6. **Known vulnerabilities in installed versions** — run `npm audit --package-lock-only` and check advisories for `next@16.3.6`, `better-auth@1.7.6` and `fast-xml-parser@5.11.1`.

## Ten highest-priority actions

1. Turn on Vercel Deployment Protection for production and confirm from a signed-out browser.
2. Rotate the Google and OpenAI keys if they were saved in Settings while the app was reachable; set spend caps.
3. Stop passing the full settings row to `SettingsClient`, `ProductionClient` and `InspiredOilsClient`.
4. Implement sign-in with `proxy.ts` and a `requireUser()` call in every Server Action and page loader.
5. Put `fetchFeed` and `resolveYouTube` behind the same URL guard as `fetchSupplierPage`, with a response size cap.
6. Validate every Server Action argument with `zod`; remove the `any` restore payloads.
7. Rate-limit the AI and feed actions and check upload type and size.
8. Add security headers and a report-only CSP.
9. Move `omniroute` out of production dependencies, declare `uuid`, and add CI with `npm audit`, CodeQL, Dependabot and secret scanning.
10. Confirm the GitHub repository is private, untrack the report and cache artefacts, and move the app to a least-privilege database role.
