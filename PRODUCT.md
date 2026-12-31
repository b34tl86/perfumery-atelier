# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

One user: the owner of Maison Rivera Perfumery, signing in to a single private account. They are a perfumer whose serious hobby is turning into a business. They develop original formulas and "Type" or inspired-oil recreations of known perfumes, keep a material library of several hundred items, buy from a handful of suppliers and record production batches.

They plan and edit at a desk on a laptop, then weigh at the bench on a phone or tablet next to the scale.

## Product Purpose

Atelier is the working bench for the whole perfumery cycle: material inventory, accords, formula development with versions, blotter and skin evaluation, buying and restocking, and production costing. It replaces an Obsidian + DataviewJS setup with a real database and live calculation.

Success means every figure a decision depends on can be trusted the moment it's shown. Those figures are percentages, grams to weigh, cost per gram and per bottle, IFRA use and stock shortfall. A stale or wrong number is worse than none.

## Positioning

A perfumer's own bench, not a generic inventory or recipe app:

- Accords drop into a formula as one line and expand into their members for analysis, so the maths stays honest.
- Every line carries an explicit dilution, and cost includes the carrier solvent that dilution brings in.
- IFRA use is checked against the finished product at the formula's concentration, not against the compound.
- Formulas branch into versions that keep their lineage.
- Production cost runs end to end, from compound through ethanol and packaging to the unit, with a maceration-ready date.

## Operating Context

- **At the desk:** iterating formulas and versions, comparing versions, checking the pyramid, odour families, IFRA and cost, maintaining the material library, importing materials (CSV, supplier pages, AI-assisted lookup with cited sources) and planning purchases.
- **At the bench:** weighing a batch on a phone or tablet. The task is to read the grams for a batch size, tick lines off and see shortfalls.
- **Selling:** costing is moving from personal tracking toward real pricing and orders.
- **Install:** the app installs as a PWA on Android, iOS and desktop. The service worker caches only the app shell. Formula data is always fetched live.

## Capabilities and Constraints

**Core jobs.** The owner rated all four as essential, with no ranking between them:

- formula development
- inventory and buying
- production and costing
- recreating reference perfumes ("Type" and inspired-oil formulas)

**Capabilities:**

- materials library: note, family, impact, tenacity, dilution, IFRA, price, stock, reorder, suppliers
- accords
- formula bench with live recalculation, versions and compare
- weigh mode
- evaluations
- shopping and restock plan
- production batches
- import and export
- feeds
- deleted-items recovery
- settings
- command palette

**Model rules:**

- Parts are grams, and only ratios matter.
- Each line's dilution defaults to the material's working dilution.
- Currency is AED.

**Technical constraints:**

- Next.js 16 App Router, Neon Postgres, Drizzle, Tailwind CSS v4.
- Private app: every page and server action requires the signed-in owner. Sign-up closes after the first account is created.

**Terminology:** Bench, Materials, Accords, Formulas, Compare, Evaluations, Production, Shopping, Inspired Oils, Feeds, Deleted. The pyramid is top, heart and base. "Type formula" means an inspired recreation.

**Selling:** the owner records made-to-order sales, customers and bottle stock in Orders, and what the business spends and earns in Finance. No online shop, payments or VAT yet.

## Brand Commitments

- Product name: **Atelier — Perfumery Bench** (short name "Atelier").
- House name shown in the app: **Maison Rivera Perfumery**.

## Evidence on Hand

Real working data lives in the Neon database:

- about 569 materials, 374 of them in stock
- 56 formulas
- 15 accords
- 50 inspired oils
- recorded production batches

There are no testimonials, customers, sales figures or pricing in the product. Don't fabricate any.

## Product Principles

1. **Numbers are the product.** Every figure must be live, correct and traceable to its inputs. Never show a stale value as if it were current.
2. **The work comes first.** The formula sheet, the weigh list and the material table are where time is spent. Summaries support them and must not push them aside.
3. **Desk and bench are both first-class.** Dense, keyboard-friendly editing at the desk. Large, glanceable reading on a phone or tablet at the scale.
4. **One owner, no ceremony.** A private tool for one expert. Assume expertise and use perfumery terms as they are. Don't add onboarding padding or marketing language.
5. **Built to grow into a business.** Costing, stock and batch records must hold up for real pricing and orders, not just for personal tracking.
