# Graph Report - perfumery-atelier  (2026-10-29)

## Corpus Check
- 191 files · ~173,347 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 12 file(s) not represented in the graph (top: (none) 5, .db 2, .TAG 1)

## Summary
- 1402 nodes · 3524 edges · 89 communities (64 shown, 25 thin omitted)
- Extraction: 100% EXTRACTED · 0% INFERRED · 0% AMBIGUOUS · INFERRED: 11 edges (avg confidence: 0.86)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `b5151bb3`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- FormulaBench.tsx
- MaterialEditor.tsx
- actions/index.ts
- ref_fs
- importMaterials.ts
- layout.tsx
- ShoppingClient.tsx
- parseFormula.ts
- actions/feeds.ts
- MaterialModal.tsx
- Neon
- package.json
- FormulaVisuals.tsx
- Code Reviewer
- What You Must Do When Invoked
- compilerOptions
- dependencies
- ui.tsx
- Code Reviewer
- .agents/skills/code-reviewer/scripts/review_report_generator.py
- devDependencies
- materialSpec.ts
- Code Review Checklist
- Coding Standards
- CodeQualityChecker
- PrAnalyzer
- PrAnalyzer
- Common Antipatterns
- Code Review Checklist
- types.ts
- CodeQualityChecker
- ReviewReportGenerator
- scripts
- @neondatabase/serverless
- Coding Standards
- Common Antipatterns
- next
- money
- @playwright/test
- puppeteer-core
- offline/page.tsx
- postcss.config.mjs
- sw.js
- onlineLookup.ts
- IngredientsClient.tsx
- materialDraft.ts
- Material review and redesign prompt
- format.ts
- Lakebase Postgres
- Material detail redesign — wireframe only
- currency.ts
- stock.ts
- extract.ts
- schema.ts
- Neon Auth
- calc.ts
- Panel
- graphify reference: extra exports and benchmark
- Semantic Vector Search
- hybrid-search.md
- Atelier — Perfumery Bench
- Frontend Design
- Managing Lakebase Search with Drizzle
- Claimable Neon
- Frontend Design
- graphify reference: query, path, explain
- Full-Text Search with BM25 Ranking
- Setup Flow
- Troubleshooting and Neon-Specific Performance
- af9f26d1c9664d74743bc654eb934f1941b8c72e.md
- e047b770b4125fcc5ffaa8b2e2d32f5372dc65b8.md
- queries.ts
- graphify reference: add a URL and watch a folder
- graphify reference: commit hook and native AGENTS.md integration
- graphify reference: incremental update and cluster-only
- graphify reference: GitHub clone and cross-repo merge
- graphify reference: transcribe video and audio
- Logs: CLI, Loki, and SDK pagination
- This is NOT the Next.js you know
- AGENTS.md
- rules/graphify.md
- extraction-spec.md
- function-triggers.md
- parse-env.md
- sdk.md
- workflows/graphify.md
- GEMINI.md
- copilot-instructions.md

## God Nodes (most connected - your core abstractions)
1. `getDb()` - 67 edges
2. `Button()` - 51 edges
3. `Panel()` - 50 edges
4. `labelize()` - 47 edges
5. `react` - 45 edges
6. `money()` - 43 edges
7. `Th()` - 41 edges
8. `Empty()` - 39 edges
9. `TableWrap()` - 39 edges
10. `Td()` - 39 edges

## Surprising Connections (you probably didn't know these)
- `Interpreter guard for subcommands` --references--> `add()`  [INFERRED]
  .agents/skills/graphify/SKILL.md → src/components/ComponentPicker.tsx
- `main()` --calls--> `getDb()`  [EXTRACTED]
  check-type.js → src/db/index.ts
- `issuesFor()` --calls--> `validate()`  [EXTRACTED]
  tests/material-draft.test.ts → src/lib/materialDraft.ts
- `remove()` --calls--> `deleteIngredient()`  [EXTRACTED]
  src/components/MaterialModal.tsx → src/app/actions/index.ts
- `BalanceFlask()` --calls--> `n1()`  [EXTRACTED]
  src/components/FormulaVisuals.tsx → src/lib/format.ts

## Import Cycles
- None detected.

## Communities (89 total, 25 thin omitted)

### Community 0 - "FormulaBench.tsx"
Cohesion: 0.14
Nodes (34): Interpreter guard for subcommands, addMaterialDilution(), AccordBench(), BATCH_PRESETS, DilutionPicker(), BulkEditModal(), Choice, ComponentPicker() (+26 more)

### Community 1 - "MaterialEditor.tsx"
Cohesion: 0.13
Nodes (26): SuggestedMaterial, EnrichSource, Group(), MaterialEditor(), MaterialEditorState, NOTE_COLOUR, same(), SOLVENTS (+18 more)

### Community 2 - "actions/index.ts"
Cohesion: 0.13
Nodes (47): adjustStock(), branchAccord(), branchFormula(), bulkConvertAccordsToFormulas(), bulkConvertFormulasToAccords(), bulkEditIngredients(), bulkEnrichIngredient(), clearRateOverride() (+39 more)

### Community 3 - "ref_fs"
Cohesion: 0.05
Nodes (25): fs, code, fs, code, fs, code, fs, code (+17 more)

### Community 4 - "importMaterials.ts"
Cohesion: 0.18
Nodes (16): changeListStatus(), debullet(), ExistingMaterial, FIELDS, HEADER_TO_FIELD, ImportReport, ImportRow, norm() (+8 more)

### Community 5 - "layout.tsx"
Cohesion: 0.10
Nodes (28): dmMono, dmSans, EMPTY_COUNTS, maxDuration, metadata, RootLayout(), viewport, CommandPalette() (+20 more)

### Community 6 - "ShoppingClient.tsx"
Cohesion: 0.09
Nodes (29): react-dom, dynamic, metadata, ShoppingPage(), ExportMenu(), run(), FORMATS, ExportFormat (+21 more)

### Community 7 - "parseFormula.ts"
Cohesion: 0.20
Nodes (18): Row, clean(), Confidence, damerauLevenshtein(), extractDilution(), extractInlineCas(), isNoise(), isPureCarrier() (+10 more)

### Community 8 - "actions/feeds.ts"
Cohesion: 0.15
Nodes (18): fast-xml-parser, addFeed(), refreshAllFeeds(), refreshOne(), removeFeed(), toggleFeed(), submit(), feedItems (+10 more)

### Community 9 - "MaterialModal.tsx"
Cohesion: 0.15
Nodes (16): enrichMaterial(), lookupMaterialOnline(), ThemeToggle(), useMaterialEditor(), MaterialModal(), discard(), leave(), remove() (+8 more)

### Community 10 - "Neon"
Cohesion: 0.05
Nodes (35): Auth, 1. Install the Neon CLI, 2. Install the Neon MCP Server, 3. Install Neon Agent Skills, 4. Link Your Project and Get Started, Architecture: How to Use Neon, Backend Primitives, Bootstrap a New Project (+27 more)

### Community 11 - "package.json"
Cohesion: 0.08
Nodes (23): eslintConfig, allowScripts, omniroute@3.8.50, name, private, version, better-auth, dotenv-cli (+15 more)

### Community 12 - "FormulaVisuals.tsx"
Cohesion: 0.07
Nodes (34): recharts, MARK, NOTE_LABEL, NOTE_TEXT, POSITIONS, BalanceDonut(), BalanceFlask(), createParticles() (+26 more)

### Community 13 - "Code Reviewer"
Cohesion: 0.07
Nodes (26): 1. Pr Analyzer, 1. Setup and Configuration, 2. Code Quality Checker, 2. Run Quality Checks, 3. Implement Best Practices, 3. Review Report Generator, Best Practices Summary, Code Quality (+18 more)

### Community 14 - "What You Must Do When Invoked"
Cohesion: 0.08
Nodes (23): For /graphify add and --watch, For /graphify query, For the commit hook and native AGENTS.md integration, For --update and --cluster-only, /graphify, Honesty Rules, Part A - Structural extraction for code files, Part B - Semantic extraction (parallel subagents) (+15 more)

### Community 15 - "compilerOptions"
Cohesion: 0.11
Nodes (18): compilerOptions, allowJs, esModuleInterop, incremental, isolatedModules, jsx, lib, module (+10 more)

### Community 17 - "dependencies"
Cohesion: 0.11
Nodes (18): dependencies, ai, @ai-sdk/google, @ai-sdk/openai, better-auth, drizzle-orm, fast-xml-parser, @neon/config (+10 more)

### Community 18 - "ui.tsx"
Cohesion: 0.19
Nodes (15): react, AccordMeta(), DilutionCalculator(), run(), DonutSlice, Modal(), ALIGN, DataSection() (+7 more)

### Community 19 - "Code Reviewer"
Cohesion: 0.07
Nodes (26): 1. Pr Analyzer, 1. Setup and Configuration, 2. Code Quality Checker, 2. Run Quality Checks, 3. Implement Best Practices, 3. Review Report Generator, Best Practices Summary, Code Quality (+18 more)

### Community 21 - "devDependencies"
Cohesion: 0.14
Nodes (14): devDependencies, dotenv-cli, drizzle-kit, eslint, eslint-config-next, @playwright/test, puppeteer-core, tailwindcss (+6 more)

### Community 22 - "materialSpec.ts"
Cohesion: 0.15
Nodes (19): text(), toDraft(), Allergen, ALLERGEN_KEYS, allergenForCas(), EMPTY_SPEC, EU_ALLERGENS, finite() (+11 more)

### Community 23 - "Code Review Checklist"
Cohesion: 0.10
Nodes (20): Anti-Pattern 1, Anti-Pattern 2, Anti-Patterns to Avoid, Code Organization, Code Review Checklist, Common Patterns, Conclusion, Further Reading (+12 more)

### Community 24 - "Coding Standards"
Cohesion: 0.10
Nodes (20): Anti-Pattern 1, Anti-Pattern 2, Anti-Patterns to Avoid, Code Organization, Coding Standards, Common Patterns, Conclusion, Further Reading (+12 more)

### Community 28 - "Common Antipatterns"
Cohesion: 0.10
Nodes (20): Anti-Pattern 1, Anti-Pattern 2, Anti-Patterns to Avoid, Code Organization, Common Antipatterns, Common Patterns, Conclusion, Further Reading (+12 more)

### Community 29 - "Code Review Checklist"
Cohesion: 0.10
Nodes (20): Anti-Pattern 1, Anti-Pattern 2, Anti-Patterns to Avoid, Code Organization, Code Review Checklist, Common Patterns, Conclusion, Further Reading (+12 more)

### Community 30 - "types.ts"
Cohesion: 0.17
Nodes (11): Accord, Batch, Component, Evaluation, Formula, FormulaStatus, Ingredient, IngredientType (+3 more)

### Community 33 - "scripts"
Cohesion: 0.20
Nodes (10): scripts, build, check:layout, db:generate, db:push, db:seed, db:studio, dev (+2 more)

### Community 34 - "@neondatabase/serverless"
Cohesion: 0.32
Nodes (6): @neondatabase/serverless, has(), sql, { neon }, run(), sql

### Community 35 - "Coding Standards"
Cohesion: 0.10
Nodes (20): Anti-Pattern 1, Anti-Pattern 2, Anti-Patterns to Avoid, Code Organization, Coding Standards, Common Patterns, Conclusion, Further Reading (+12 more)

### Community 36 - "Common Antipatterns"
Cohesion: 0.10
Nodes (20): Anti-Pattern 1, Anti-Pattern 2, Anti-Patterns to Avoid, Code Organization, Common Antipatterns, Common Patterns, Conclusion, Further Reading (+12 more)

### Community 37 - "next"
Cohesion: 0.20
Nodes (10): nextConfig, next, dynamic, FormulaPage(), EvaluationsPanel(), RatingBar(), downscale(), FormulaMeta() (+2 more)

### Community 38 - "money"
Cohesion: 0.12
Nodes (47): dynamic, ImportPage(), metadata, CostCurve(), dynamic, FlaskArt(), isLow(), Mini() (+39 more)

### Community 44 - "onlineLookup.ts"
Cohesion: 0.22
Nodes (18): descriptorsFrom(), familyFrom(), firstSentences(), getJson(), isValidCas(), lookupOnline(), NOTE_BY_FAMILY, ODOUR_WORDS (+10 more)

### Community 45 - "IngredientsClient.tsx"
Cohesion: 0.12
Nodes (35): bulkDelete(), dynamic, EvaluationsPage(), metadata, FeedsClient(), SUGGESTIONS, DeleteFormula(), FormulasClient() (+27 more)

### Community 46 - "materialDraft.ts"
Cohesion: 0.24
Nodes (14): SupplierOffer, DraftField, FIELD_SECTION, HARD, MaterialDraft, parseNum(), SECTIONS, specFromDraft() (+6 more)

### Community 47 - "Material review and redesign prompt"
Cohesion: 0.14
Nodes (13): 1) Current issue summary, 2) Proposed first-screen layout, 3) Four-question answer hierarchy, 4) Visual direction, 5) Copy guidance, 6) Recommended next iteration, Constraints, Final quality bar (+5 more)

### Community 48 - "format.ts"
Cohesion: 0.18
Nodes (14): askModel(), EnrichResult, extractAndParseJson(), normalizeEnum(), Suggested, BulkEditMap, BulkEditPayload, BulkEditValue (+6 more)

### Community 49 - "Lakebase Postgres"
Cohesion: 0.15
Nodes (13): Autoscaling, Branching, Connection Pooling, Gotchas, Instant Restore, IP Allow Lists, Lakebase Postgres, Lakebase Search (+5 more)

### Community 50 - "Material detail redesign — wireframe only"
Cohesion: 0.15
Nodes (12): 1) Top summary band, 2) Four immediate-answer blocks, 3) Supporting content below, 4) Optional tabs or section anchors, Constraints, Design principles, Example micro-copy, Final quality bar (+4 more)

### Community 51 - "currency.ts"
Cohesion: 0.10
Nodes (28): AccordsPage(), dynamic, metadata, dynamic, FormulasPage(), metadata, dynamic, IngredientsPage() (+20 more)

### Community 52 - "stock.ts"
Cohesion: 0.12
Nodes (15): { getDb }, { ingredients }, main(), drizzle-orm, createDb(), accords, formulas, ingredients (+7 more)

### Community 53 - "extract.ts"
Cohesion: 0.15
Nodes (13): ai, @ai-sdk/google, @ai-sdk/openai, zod, Extracted, ExtractResult, AICandidate, getAIAgent() (+5 more)

### Community 54 - "schema.ts"
Cohesion: 0.09
Nodes (30): extractFromDocument(), OdourProfile(), ImportClient(), applyDoc(), onFile(), readText(), Target, highlightMatch() (+22 more)

### Community 55 - "Neon Auth"
Cohesion: 0.18
Nodes (10): Availability, Functions and Data API, Managed setup, Neon Auth, Plugin support, Supabase Auth, Trusted domains, Verification (+2 more)

### Community 56 - "calc.ts"
Cohesion: 0.11
Nodes (25): ComparePage(), dynamic, metadata, CompareClient(), Delta(), Picker(), STATUS, Count() (+17 more)

### Community 57 - "Panel"
Cohesion: 0.24
Nodes (24): Dashboard(), dynamic, UIPlayground(), AccordEditor(), AccordsClient(), BenchHero(), ClickRow(), CompositionsPanel() (+16 more)

### Community 59 - "graphify reference: extra exports and benchmark"
Cohesion: 0.22
Nodes (8): graphify reference: extra exports and benchmark, Step 6b - Wiki (only if --wiki flag), Step 7 - Neo4j export (only if --neo4j or --neo4j-push flag), Step 7a - FalkorDB export (only if --falkordb or --falkordb-push flag), Step 7b - SVG export (only if --svg flag), Step 7c - GraphML export (only if --graphml flag), Step 7d - MCP server (only if --mcp flag), Step 8 - Token reduction benchmark (only if total_words > 5000)

### Community 60 - "Semantic Vector Search"
Cohesion: 0.22
Nodes (9): Build the Index, Contents, Create the Extension, Prepare Embeddings, Query, Semantic Vector Search, Tune Search, Tune the Index (+1 more)

### Community 62 - "hybrid-search.md"
Cohesion: 0.43
Nodes (3): Adapt the Hybrid Search, Hybrid Search, RRF Example

### Community 63 - "Atelier — Perfumery Bench"
Cohesion: 0.25
Nodes (7): Atelier — Perfumery Bench, Installing on Android, Notes on the model, Scripts, Setup, Stack, What it does

### Community 65 - "Frontend Design"
Cohesion: 0.29
Nodes (6): Design principles, Frontend Design, Ground your designs in the subject matter, More on writing in design, Process: plan, review against the brief, build, critique, Restraint and self-critique

### Community 66 - "Managing Lakebase Search with Drizzle"
Cohesion: 0.29
Nodes (7): BM25 Index, Config, Extensions, Managing Lakebase Search with Drizzle, Query, Schema, Tune Per Query

### Community 67 - "Claimable Neon"
Cohesion: 0.29
Nodes (6): Claim, Claimable Neon, If neon claim is missing, Path, With REST, With the CLI

### Community 68 - "Frontend Design"
Cohesion: 0.29
Nodes (6): Design principles, Frontend Design, Ground your designs in the subject matter, More on writing in design, Process: plan, review against the brief, build, critique, Restraint and self-critique

### Community 69 - "graphify reference: query, path, explain"
Cohesion: 0.33
Nodes (5): For /graphify explain, For /graphify path, graphify reference: query, path, explain, Step 0 — Constrained query expansion (REQUIRED before traversal), Step 1 — Traversal

### Community 70 - "Full-Text Search with BM25 Ranking"
Cohesion: 0.33
Nodes (6): Full-Text Search with BM25 Ranking, Prepare and Index Text, Query and Interpret Scores, Set Parameters at Build Time or Per Query, Set the Candidate Limit, Use Prefilter Selectively

### Community 71 - "Setup Flow"
Cohesion: 0.33
Nodes (6): 1. Select the organization and project, 2. Get the connection string, 3. Pick the connection method and driver, 4. Set up the schema, Setup Flow, When to use pooled vs direct connections

### Community 72 - "Troubleshooting and Neon-Specific Performance"
Cohesion: 0.33
Nodes (6): Choose CLI or MCP, Inspect Neon Cache Behavior Per Query, Interpret Results Safely, Performance Workflow, Pick the Diagnostic, Troubleshooting and Neon-Specific Performance

### Community 73 - "af9f26d1c9664d74743bc654eb934f1941b8c72e.md"
Cohesion: 0.33
Nodes (5): Error details, Instructions, Page snapshot, Test info, Test source

### Community 74 - "e047b770b4125fcc5ffaa8b2e2d32f5372dc65b8.md"
Cohesion: 0.33
Nodes (5): Error details, Instructions, Page snapshot, Test info, Test source

### Community 75 - "queries.ts"
Cohesion: 0.12
Nodes (19): AccordPage(), dynamic, dynamic, FeedsPage(), metadata, dynamic, metadata, ProductionPage() (+11 more)

### Community 77 - "graphify reference: add a URL and watch a folder"
Cohesion: 0.50
Nodes (3): For /graphify add, For --watch, graphify reference: add a URL and watch a folder

### Community 78 - "graphify reference: commit hook and native AGENTS.md integration"
Cohesion: 0.50
Nodes (3): For git commit hook, For native AGENTS.md integration, graphify reference: commit hook and native AGENTS.md integration

### Community 79 - "graphify reference: incremental update and cluster-only"
Cohesion: 0.50
Nodes (3): For --cluster-only, For --update (incremental re-extraction), graphify reference: incremental update and cluster-only

## Knowledge Gaps
- **569 isolated node(s):** `{ getDb }`, `{ ingredients }`, `eslintConfig`, `fs`, `fs` (+564 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 675 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **25 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `react` connect `ui.tsx` to `FormulaBench.tsx`, `MaterialEditor.tsx`, `layout.tsx`, `next`, `ShoppingClient.tsx`, `money`, `MaterialModal.tsx`, `package.json`, `FormulaVisuals.tsx`, `IngredientsClient.tsx`, `format.ts`, `schema.ts`, `calc.ts`, `Panel`?**
  _High betweenness centrality (0.051) - this node is a cross-community bridge._
- **Why does `next` connect `next` to `FormulaBench.tsx`, `actions/index.ts`, `layout.tsx`, `money`, `ShoppingClient.tsx`, `actions/feeds.ts`, `queries.ts`, `package.json`, `IngredientsClient.tsx`, `FormulaVisuals.tsx`, `ui.tsx`, `schema.ts`, `calc.ts`, `Panel`?**
  _High betweenness centrality (0.036) - this node is a cross-community bridge._
- **Why does `MaterialModal()` connect `MaterialModal.tsx` to `FormulaBench.tsx`, `MaterialEditor.tsx`, `actions/index.ts`, `ShoppingClient.tsx`, `IngredientsClient.tsx`, `materialDraft.ts`, `ui.tsx`, `Panel`?**
  _High betweenness centrality (0.015) - this node is a cross-community bridge._
- **What connects `{ getDb }`, `{ ingredients }`, `eslintConfig` to the rest of the system?**
  _569 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `FormulaBench.tsx` be split into smaller, more focused modules?**
  _Cohesion score 0.13737373737373737 - nodes in this community are weakly interconnected._
- **Should `MaterialEditor.tsx` be split into smaller, more focused modules?**
  _Cohesion score 0.13333333333333333 - nodes in this community are weakly interconnected._
- **Should `actions/index.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.12816326530612246 - nodes in this community are weakly interconnected._