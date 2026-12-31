# Atelier — Perfumery Bench

An installable, information-dense dashboard for personal perfumery: material
inventory, accords, formula development, blotter evaluation and production
costing. Replaces an Obsidian + DataviewJS setup with a real database and live
calculation.

## Stack

| Layer | Choice |
|---|---|
| Framework | Next.js 16 (App Router, Server Components, Server Actions) |
| Database | Neon Postgres, provisioned through the Vercel Marketplace |
| ORM | Drizzle |
| Styling | Tailwind CSS v4, dark-only token set |
| Install | PWA — web manifest + offline-shell service worker |

## What it does

**Materials.** A sortable, filterable library: note position, odour family,
impact, tenacity, working dilution, IFRA limit, price per gram, stock on
hand and reorder threshold. Search spans name, synonym, CAS, supplier and
descriptors.

**Accords.** Reusable sub-blends. An accord drops into a formula as a single
line and expands into its members for analysis, so the maths stays honest.

**Formula bench.** Edit parts and per-line dilutions and every figure
recalculates live:

- percentage of compound, per line and expanded through accords
- grams to weigh for any batch size
- material cost, and cost per gram of compound
- note pyramid by mass *and* weighted by odour impact
- odour family breakdown
- IFRA use level against the finished product at the formula's concentration
- stock shortfall for the batch you are about to weigh

Formulas branch into versions, keeping lineage.

**Evaluations.** Timed blotter or skin assessments with a rating, impression
and a corrective action.

**Production.** Batch records costed end to end: compound + ethanol +
packaging, per unit and per batch, with a maceration-ready date.

## Setup

```bash
npm install

# Provision the database (one-off, per Vercel account)
vercel link
vercel integration add neon
vercel env pull .env.local

npm run db:push    # create the tables
npm run db:seed    # optional starter palette: 30 materials, 2 accords, 1 formula
npm run dev
```

### Sign-in

The bench is private: every page and every server action needs a signed-in
account. The first account is the **superadmin** (stored as `owner`). There is
only ever one. Everybody else is a **user** and joins by the superadmin's invitation.

#### First time

1. In the Neon SQL editor, run `scripts/create-users-table.sql`, then
   `scripts/add-invited-users.sql`. Both only add, and running them twice is harmless.
2. Set two environment variables, in Vercel for every environment and in
   `.env.local`:

   ```dotenv
   AUTH_SECRET=            # 32+ random characters: openssl rand -base64 48
   ATELIER_SETUP_CODE=     # 12+ characters; creates the superadmin and resets their sign-in
   ```

   `AUTH_SECRET` must be the same everywhere that uses the same database. Codes
   set up in one place are otherwise refused in the other.

3. Open the app. With no account yet it sends you to `/register`: enter your
   name, email, a password of 12 characters or more, and the setup code. Then
   set up two-step sign-in.

**Updating a bench that has only the superadmin's account:** run
`scripts/add-invited-users.sql` on the live database **before** you deploy this
version, or nobody can sign in. Everybody is signed out once, and the superadmin
sets up two-step at the next sign-in.

**Going back to the version before invited users:** that version knows no
permissions and lets every account in with full access. Delete all users first;
switching them off is not enough.

#### Users and permissions

Settings → **Users**, which only the superadmin sees:

- **Invite someone:** type an email, choose what they may do, and send them the
  link yourself; the app sends no email. The link is shown once, works once, and
  lasts 72 hours. A new link for the same email stops the older one.
- **Edit permissions** of a person: a level for each module, below. It counts from
  their next click.
- **Manage** a person: name, email, the two-step rule, a password
  reset link, reset two-step, sign out everywhere, switch off and on, delete.
  Deleting an account keeps the person's work.

Each module has one level per person:

| Level | They can |
|---|---|
| No access | Not open it |
| View | Read, print and export |
| Edit | Also add and change |
| Full | Also delete and put back |

The server applies a change from the person's next click. Their menu and buttons
may not follow until they reload the page.

A module also shows what it needs from others: Production shows recipes with
their quantities and costs, and Formulas, Accords, Inspired Oils and Shopping
show materials and their costs. The note under the permissions says so.

Only the superadmin can manage users, set AI keys and the AI model, make and
restore backups, and erase materials for good.

#### Two-step sign-in

After the password, the app asks for a 6-digit code from an authenticator app.
It is always required for the superadmin. For each user the superadmin sets it to
Required or Optional; with Optional, the user turns it on or off in Settings → My
account. At setup everybody gets 10 recovery codes; each one replaces
a code once.

| Lost or changed | What to do |
|---|---|
| New phone, old one at hand | Settings → My account → **Move to a new phone**. It asks for your password and a code. The old phone works until the first code from the new one is right. |
| Your phone, the superadmin included | Sign in with a recovery code, then Move to a new phone with another one. |
| A user's phone and recovery codes | The superadmin uses **Reset two-step** in Users. It is for users only. |
| A user's password | The superadmin makes a **reset link** in Users. It lasts 72 hours. |
| The superadmin's password | `/reset` with the email and the setup code |
| The superadmin's phone and recovery codes | `/reset`, and tick **I also lost my authenticator** |

`/reset` opens only when you are signed out in that browser. `/reset` and a reset
link also lift a pause after wrong passwords or codes.

Keep `ATELIER_SETUP_CODE` set, and as safe as a password: whoever has it and the
superadmin's email can take over that account.

#### Good to know

- A device stays signed in for 30 days. Changing the password (Settings → My
  account) signs the other devices out.
- Ten wrong passwords or codes pause the account for fifteen minutes. Too many
  from one address are also paused for fifteen minutes.
- **Changing `AUTH_SECRET`** signs everybody out and makes every authenticator and
  recovery code stop working. The superadmin then uses `/reset` with the tick, and
  Reset two-step for each user who has it.
- **Two people saving the same material, accord or formula:** the first save
  counts. The second is refused with a message, and what was typed stays on the
  screen to copy before reloading. Stock taken by a batch meanwhile refuses
  nothing and is kept. Everywhere else the last save wins.
- A backup holds no accounts, permissions or links.

#### Checking the accounts code

`scripts/check-accounts.ts` tests accounts, links and codes on a real database.
Use a separate Neon branch, never the live one. Put its address in `.env.check`
as `CHECK_DATABASE_URL`, then run:

```bash
npx tsx --conditions=react-server scripts/check-accounts.ts
```

It stops if that address is the live database in `.env.local`, or if it finds no
live `DATABASE_URL` there to compare with. It applies
`scripts/add-invited-users.sql` to the test branch, and removes the accounts it
makes.

### AI routing

OmniRoute is not a dependency of this app: it talks to a router over HTTP and
never imports one. Install and run OmniRoute separately (`npm i -g omniroute`),
and keep it up to date.

To route AI requests through a local OmniRoute instance, add its API key to
`.env.local` before starting Next.js:

```dotenv
OMNIROUTE_API_KEY=your-omniroute-api-key
OMNIROUTE_BASE_URL=http://127.0.0.1:20128/v1
OMNIROUTE_MODEL=auto
```

`OMNIROUTE_BASE_URL` and `OMNIROUTE_MODEL` are optional; the defaults shown are
for a local OmniRoute server. When `OMNIROUTE_API_KEY` is set, OmniRoute takes
priority over the direct Google, OpenAI and Anthropic (Claude) keys saved in Settings. If OmniRoute is
unreachable, material lookup falls through to those keys, and then to a keyless
PubChem + Wikipedia lookup (also available directly via **Search online**).

**Ask AI** on a formula page answers questions about the sheet on screen and
suggests changes. You tick the ones you want and apply them; nothing is saved
until **Save formula**. The app works out the cost, IFRA and pyramid effect
itself. Each question sends the formula, its brief, notes and latest five
evaluations, and your in-stock materials with their prices to the configured AI
provider. Supplier names and other formulas are not sent, and the conversation
is not stored.

**Extract material info** searches the web with the AI's own search and links the
pages it read. When a search is not possible, the result says it is from the AI's
memory. The menu beside the button picks which AI answers; left on automatic, each
one with a key is tried in turn. Claude needs an Anthropic API key, with web search
allowed in the Anthropic console. The `settings.anthropic_api_key` column must exist
before this version is deployed (`npm run db:push`).

Material **Find and fill in** looks the material up on The Good Scents Company by its
CAS number (or by the number PubChem has for its name), reads that one page without
AI and fills the empty boxes; values already there are only offered. It goes through
the site's public CAS lists, kept for a week, because the site asks programs not to
use its search. When it has no page, the AI web search is used instead.

Material **Extract material info** can also use a supplier or manufacturer product
page: paste its URL (or select a saved supplier product link) in the material
editor. The page text is provided to AI as the primary evidence and its citation
is shown with the proposed fields; nothing is applied until reviewed. Source
fetching is limited to HTTPS pages on supported perfumery domains, including
The Good Scents Company, Givaudan, Symrise, Perfumer's World, Perfumer's Apprentice, and Fraterworks. If a
source URL is supplied but cannot be fetched or analyzed, the lookup reports the
failure instead of silently substituting unsourced facts.

The seed refuses to run if the materials table is not empty, so it can never
overwrite your library.

## Scripts

| Script | Purpose |
|---|---|
| `npm run dev` | Development server |
| `npm run build` | Production build |
| `npm run db:push` | Push the Drizzle schema to Neon |
| `npm run db:generate` | Generate a SQL migration instead of pushing |
| `npm run db:studio` | Drizzle Studio, a table browser |
| `npm run db:seed` | Seed the starter palette |

`db:*` scripts load `.env.local` through `dotenv-cli` — Next.js does that
automatically, plain Node scripts do not.

## Installing on Android

Open the deployed URL in Chrome, then menu → **Add to Home screen**. It launches
standalone. On iOS, Share → Add to Home Screen.

The service worker caches the app shell only. Formula data is always fetched
live: a stale formula is worse than no formula.

## Notes on the model

- **Parts are grams.** Only ratios matter, so a 100-part formula is simply a
  100 g compound. Batch scaling multiplies through.
- **Dilutions are explicit.** Each line carries the dilution it is dosed at,
  defaulting to the material's standard working dilution. Cost accounts for the
  carrier solvent the dilution brings in.
- **IFRA limits are against the finished product,** so a material's share of
  the compound is scaled by the formula's concentration before comparison.
  The figures shipped in the seed are indicative — check current IFRA standards
  for anything you intend to sell or put on skin.
- **Components are stored as `jsonb`.** A formula is always read and written as
  one unit; a child table would only add orphan-row sync risk. Reverse lookups
  ("where is this material used") run as a jsonb containment query.
