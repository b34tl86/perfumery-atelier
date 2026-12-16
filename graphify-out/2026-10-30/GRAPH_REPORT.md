# Graph Report - perfumery-atelier  (2026-10-30)

## Corpus Check
- 252 files · ~190,822 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 9 file(s) not represented in the graph (top: (none) 5, .mdc 1, .webmanifest 1)

## Summary
- 1771 nodes · 4765 edges · 116 communities (87 shown, 29 thin omitted)
- Extraction: 99% EXTRACTED · 1% INFERRED · 0% AMBIGUOUS · INFERRED: 55 edges (avg confidence: 0.91)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `45bd0020`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- FormulaBench.tsx
- MaterialEditor.tsx
- actions/index.ts
- ref_fs
- actions.ts
- EvaluationsPanel.tsx
- export.ts
- parseFormula.ts
- lib/feeds.ts
- actions/feeds.ts
- Neon
- package.json
- WaveChart.tsx
- Code Reviewer
- What You Must Do When Invoked
- compilerOptions
- dependencies
- Donut.tsx
- Code Reviewer
- .agents/skills/code-reviewer/scripts/review_report_generator.py
- devDependencies
- lib/backup.ts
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
- IngredientsClient.tsx
- Coding Standards
- Common Antipatterns
- @neondatabase/serverless
- ref_node_assert
- @playwright/test
- ui.tsx
- offline/page.tsx
- postcss.config.mjs
- sw.js
- onlineLookup.ts
- Button
- attachments.ts
- Material review and redesign prompt
- formulaHealth.ts
- Lakebase Postgres
- Material detail redesign — wireframe only
- getBenchData
- schema.ts
- materialDraft.ts
- benchCounts.ts
- Neon Auth
- MaterialModal.tsx
- DashboardSearch.tsx
- deleted/page.tsx
- graphify reference: extra exports and benchmark
- Semantic Vector Search
- phone-sheet.test.ts
- hybrid-search.md
- Atelier — Perfumery Bench
- Feature Development Workflow
- Frontend Design
- Managing Lakebase Search with Drizzle
- Claimable Neon
- Frontend Design
- graphify reference: query, path, explain
- Full-Text Search with BM25 Ranking
- Setup Flow
- Troubleshooting and Neon-Specific Performance
- inspired-oils.test.ts
- shopping-tone.test.ts
- trim
- settings-form.test.ts
- graphify reference: add a URL and watch a folder
- graphify reference: commit hook and native AGENTS.md integration
- graphify reference: incremental update and cluster-only
- graphify reference: GitHub clone and cross-repo merge
- graphify reference: transcribe video and audio
- layout.tsx
- CLAUDE.md
- AGENTS.md
- rules/graphify.md
- extraction-spec.md
- function-triggers.md
- parse-env.md
- sdk.md
- workflows/graphify.md
- GEMINI.md
- copilot-instructions.md
- feeds/page.tsx
- formulas/[id]/page.tsx
- compact-rows-store.ts
- SettingsClient.tsx
- puppeteer-core
- scent-design.test.ts
- inspired-oil-costing.ts
- bench-prefs.tsx
- Sidebar.tsx
- enrich.ts
- importMaterials.ts
- LibraryClient.tsx
- BenchDashboard.tsx
- app/page.tsx
- CompareClient.tsx
- test-ai.js
- BenchHero.tsx
- building-blocks.test.ts
- production/page.tsx
- formulaMeta.ts
- accord-like-formula.test.ts
- lighter-pages.test.ts

## God Nodes (most connected - your core abstractions)
1. `requireSession()` - 100 edges
2. `getDb()` - 95 edges
3. `react` - 58 edges
4. `Button()` - 57 edges
5. `Panel()` - 56 edges
6. `FormulaBench()` - 51 edges
7. `labelize()` - 49 edges
8. `AccordBench()` - 45 edges
9. `Th()` - 44 edges
10. `TableWrap()` - 43 edges

## Surprising Connections (you probably didn't know these)
- `Unverified cloud and dashboard controls` --references--> `Settings`  [INFERRED]
  SECURITY_REVIEW.md → src/db/schema.ts
- `Architecture and attack surface` --references--> `extractFromDocument()`  [INFERRED]
  SECURITY_REVIEW.md → src/app/actions/extract.ts
- `Ten highest-priority actions` --references--> `InspiredOilsClient()`  [INFERRED]
  SECURITY_REVIEW.md → src/components/InspiredOilsClient.tsx
- `Ten highest-priority actions` --references--> `SettingsClient()`  [INFERRED]
  SECURITY_REVIEW.md → src/components/SettingsClient.tsx
- `Ten highest-priority actions` --references--> `ProductionClient()`  [INFERRED]
  SECURITY_REVIEW.md → src/components/ProductionClient.tsx

## Import Cycles
- None detected.

## Communities (116 total, 29 thin omitted)

### Community 0 - "FormulaBench.tsx"
Cohesion: 0.11
Nodes (39): AccordBench(), BATCH_PRESETS, DilutionPicker(), useBenchPrefs(), BulkEditMap, BulkEditModal(), BulkEditPayload, BulkEditValue (+31 more)

### Community 1 - "MaterialEditor.tsx"
Cohesion: 0.13
Nodes (24): EnrichSource, Group(), MaterialEditor(), MaterialEditorState, NOTE_COLOUR, same(), SOLVENTS, span() (+16 more)

### Community 2 - "actions/index.ts"
Cohesion: 0.10
Nodes (70): F-01 — No authentication or authorization on any page or Server Action, Remediation status (written 2026-10-08), addMaterialDilution(), adjustStock(), branchAccord(), branchFormula(), bulkConvertAccordsToFormulas(), bulkConvertFormulasToAccords() (+62 more)

### Community 3 - "ref_fs"
Cohesion: 0.05
Nodes (25): fs, code, fs, code, fs, code, fs, code (+17 more)

### Community 4 - "actions.ts"
Cohesion: 0.07
Nodes (70): nextConfig, securityHeaders, next, blocked(), changePassword(), clientIp(), devSignIn(), Email (+62 more)

### Community 5 - "EvaluationsPanel.tsx"
Cohesion: 0.18
Nodes (16): AccordPage(), dynamic, generateMetadata(), loadAccord, deleteAccordEvaluationDirect(), deleteEvaluationDirect(), restoreAccordEvaluation(), restoreEvaluation() (+8 more)

### Community 6 - "export.ts"
Cohesion: 0.08
Nodes (32): Architecture and attack surface, Confirmed findings, Defense in depth, Executive verdict (as reviewed, before fixes), F-04 — Unvalidated objects written straight to the database (mass assignment), F-06 — No security response headers or Content Security Policy, F-07 — Heavy unused runtime dependency with an allowed install script, F-08 — Stored URLs are rendered as links without a scheme check (+24 more)

### Community 7 - "parseFormula.ts"
Cohesion: 0.15
Nodes (25): Extracted, extractFromDocument(), ExtractResult, onFile(), Row, getAIAgent(), getAIAgentModelName(), clean() (+17 more)

### Community 8 - "lib/feeds.ts"
Cohesion: 0.11
Nodes (26): server-only, Ten highest-priority actions, asHttpUrl(), FetchedFeed, fetchFeed(), first(), isYouTubeUrl(), parser (+18 more)

### Community 9 - "actions/feeds.ts"
Cohesion: 0.15
Nodes (16): zod, F-03 — Unrestricted server-side fetch in feeds (SSRF), F-05 — No rate limiting or size checks on paid AI and outbound operations, enrichMaterial(), lookupMaterialOnline(), addFeed(), refreshAllFeeds(), refreshOne() (+8 more)

### Community 10 - "Neon"
Cohesion: 0.05
Nodes (35): Auth, 1. Install the Neon CLI, 2. Install the Neon MCP Server, 3. Install Neon Agent Skills, 4. Link Your Project and Get Started, Architecture: How to Use Neon, Backend Primitives, Bootstrap a New Project (+27 more)

### Community 11 - "package.json"
Cohesion: 0.08
Nodes (21): eslintConfig, name, private, version, @ai-sdk/openai, better-auth, dotenv-cli, drizzle-kit (+13 more)

### Community 12 - "WaveChart.tsx"
Cohesion: 0.22
Nodes (10): recharts, CompactTooltip(), CompactTooltipProps, TooltipItem, WAVE_COLOURS, WaveChart(), WaveChartCompact(), WaveSeries (+2 more)

### Community 13 - "Code Reviewer"
Cohesion: 0.07
Nodes (26): 1. Pr Analyzer, 1. Setup and Configuration, 2. Code Quality Checker, 2. Run Quality Checks, 3. Implement Best Practices, 3. Review Report Generator, Best Practices Summary, Code Quality (+18 more)

### Community 14 - "What You Must Do When Invoked"
Cohesion: 0.07
Nodes (26): For /graphify add and --watch, For /graphify query, For the commit hook and native AGENTS.md integration, For --update and --cluster-only, /graphify, Honesty Rules, Interpreter guard for subcommands, Part A - Structural extraction for code files (+18 more)

### Community 15 - "compilerOptions"
Cohesion: 0.11
Nodes (18): compilerOptions, allowJs, esModuleInterop, incremental, isolatedModules, jsx, lib, module (+10 more)

### Community 17 - "dependencies"
Cohesion: 0.12
Nodes (17): dependencies, ai, @ai-sdk/google, @ai-sdk/openai, better-auth, drizzle-orm, fast-xml-parser, @neon/config (+9 more)

### Community 19 - "Code Reviewer"
Cohesion: 0.07
Nodes (26): 1. Pr Analyzer, 1. Setup and Configuration, 2. Code Quality Checker, 2. Run Quality Checks, 3. Implement Best Practices, 3. Review Report Generator, Best Practices Summary, Code Quality (+18 more)

### Community 21 - "devDependencies"
Cohesion: 0.14
Nodes (14): devDependencies, dotenv-cli, drizzle-kit, eslint, eslint-config-next, @playwright/test, puppeteer-core, tailwindcss (+6 more)

### Community 22 - "lib/backup.ts"
Cohesion: 0.09
Nodes (40): applyRestore(), BackupDownload, createBackup(), previewRestore(), readBackupFile(), ReadFile, RestorePreview, RestoreResult (+32 more)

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
Cohesion: 0.17
Nodes (12): scripts, build, check:layout, db:generate, db:push, db:seed, db:studio, dev (+4 more)

### Community 34 - "IngredientsClient.tsx"
Cohesion: 0.13
Nodes (23): getServerSnapshot(), subscribe(), ExportMenu(), FORMATS, DeleteFormula(), IngredientsClient(), NATURAL_TYPES, Segment (+15 more)

### Community 35 - "Coding Standards"
Cohesion: 0.10
Nodes (20): Anti-Pattern 1, Anti-Pattern 2, Anti-Patterns to Avoid, Code Organization, Coding Standards, Common Patterns, Conclusion, Further Reading (+12 more)

### Community 36 - "Common Antipatterns"
Cohesion: 0.10
Nodes (20): Anti-Pattern 1, Anti-Pattern 2, Anti-Patterns to Avoid, Code Organization, Common Antipatterns, Common Patterns, Conclusion, Further Reading (+12 more)

### Community 37 - "@neondatabase/serverless"
Cohesion: 0.20
Nodes (9): @neondatabase/serverless, at, sql, TABLES, has(), sql, { neon }, run() (+1 more)

### Community 38 - "ref_node_assert"
Cohesion: 0.17
Nodes (3): react-dom, memory, input

### Community 40 - "ui.tsx"
Cohesion: 0.11
Nodes (21): react, Choice, DilutionCalculator(), run(), highlightMatch(), ImportMaterialPicker(), ago(), Kind (+13 more)

### Community 44 - "onlineLookup.ts"
Cohesion: 0.22
Nodes (18): descriptorsFrom(), familyFrom(), firstSentences(), getJson(), isValidCas(), lookupOnline(), NOTE_BY_FAMILY, ODOUR_WORDS (+10 more)

### Community 45 - "Button"
Cohesion: 0.17
Nodes (47): F-02 — AI provider API keys stored in plaintext and sent to the browser, bulkDelete(), restoreItems(), dynamic, EvaluationsPage(), metadata, Dashboard(), AccordEditor() (+39 more)

### Community 46 - "attachments.ts"
Cohesion: 0.15
Nodes (21): deleteAttachment(), getAttachmentDownloadUrl(), listAttachments(), uid(), uploadAttachment(), AttachmentItem, AttachmentPanel(), formatBytes() (+13 more)

### Community 47 - "Material review and redesign prompt"
Cohesion: 0.14
Nodes (13): 1) Current issue summary, 2) Proposed first-screen layout, 3) Four-question answer hierarchy, 4) Visual direction, 5) Copy guidance, 6) Recommended next iteration, Constraints, Final quality bar (+5 more)

### Community 48 - "formulaHealth.ts"
Cohesion: 0.20
Nodes (8): Line, LINE_FLAG_LABEL, LineFlag, lineFlags(), liveCopyOf(), nameKey(), src, walk()

### Community 49 - "Lakebase Postgres"
Cohesion: 0.15
Nodes (13): Autoscaling, Branching, Connection Pooling, Gotchas, Instant Restore, IP Allow Lists, Lakebase Postgres, Lakebase Search (+5 more)

### Community 50 - "Material detail redesign — wireframe only"
Cohesion: 0.15
Nodes (12): 1) Top summary band, 2) Four immediate-answer blocks, 3) Supporting content below, 4) Optional tabs or section anchors, Constraints, Design principles, Example micro-copy, Final quality bar (+4 more)

### Community 51 - "getBenchData"
Cohesion: 0.09
Nodes (36): AccordsPage(), dynamic, metadata, dynamic, FormulasPage(), metadata, dynamic, ImportPage() (+28 more)

### Community 52 - "schema.ts"
Cohesion: 0.08
Nodes (33): { getDb }, { ingredients }, main(), drizzle-orm, createDb(), DEFAULT_SETTINGS, { imageUrl: formulaPicture, ...formulaListColumns }, accordEvaluations (+25 more)

### Community 53 - "materialDraft.ts"
Cohesion: 0.12
Nodes (26): SupplierOffer, dirtyFields(), DraftField, HARD, MaterialDraft, text(), toDraft(), TYPICAL (+18 more)

### Community 54 - "benchCounts.ts"
Cohesion: 0.20
Nodes (16): benchCounts(), Deletable, isBelowLevel(), isLowStock(), isOnHand(), levelOf(), live(), needsBuying() (+8 more)

### Community 55 - "Neon Auth"
Cohesion: 0.18
Nodes (10): Availability, Functions and Data API, Managed setup, Neon Auth, Plugin support, Supabase Auth, Trusted domains, Verification (+2 more)

### Community 56 - "MaterialModal.tsx"
Cohesion: 0.12
Nodes (26): MaterialView(), Mode, storedTheme(), Theme, Need, OrderListModal(), Substitutes(), Count() (+18 more)

### Community 57 - "DashboardSearch.tsx"
Cohesion: 0.29
Nodes (13): UIPlayground(), addedOn(), ClickRow(), CompositionsPanel(), MaterialsPanel(), MoreRow(), NOTE_PILL, NotePills() (+5 more)

### Community 58 - "deleted/page.tsx"
Cohesion: 0.25
Nodes (9): DeletedPage(), dynamic, metadata, listDeleted(), DeletedKind, DeletedRow, KIND_LABEL, lines() (+1 more)

### Community 59 - "graphify reference: extra exports and benchmark"
Cohesion: 0.22
Nodes (8): graphify reference: extra exports and benchmark, Step 6b - Wiki (only if --wiki flag), Step 7 - Neo4j export (only if --neo4j or --neo4j-push flag), Step 7a - FalkorDB export (only if --falkordb or --falkordb-push flag), Step 7b - SVG export (only if --svg flag), Step 7c - GraphML export (only if --graphml flag), Step 7d - MCP server (only if --mcp flag), Step 8 - Token reduction benchmark (only if total_words > 5000)

### Community 60 - "Semantic Vector Search"
Cohesion: 0.22
Nodes (9): Build the Index, Contents, Create the Extension, Prepare Embeddings, Query, Semantic Vector Search, Tune Search, Tune the Index (+1 more)

### Community 61 - "phone-sheet.test.ts"
Cohesion: 0.22
Nodes (4): file(), CELLS, css, phone

### Community 62 - "hybrid-search.md"
Cohesion: 0.43
Nodes (3): Adapt the Hybrid Search, Hybrid Search, RRF Example

### Community 63 - "Atelier — Perfumery Bench"
Cohesion: 0.22
Nodes (8): Atelier — Perfumery Bench, Installing on Android, Notes on the model, Scripts, Setup, Sign-in, Stack, What it does

### Community 64 - "Feature Development Workflow"
Cohesion: 0.20
Nodes (9): Core Principles, Feature Development Workflow, Phase 1: Discovery, Phase 2: Codebase Exploration, Phase 3: Clarifying Questions, Phase 4: Architecture Design, Phase 5: Implementation, Phase 6: Quality Review (+1 more)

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

### Community 73 - "inspired-oils.test.ts"
Cohesion: 0.40
Nodes (4): oilMatchesSearch(), batch, formula, oil

### Community 74 - "shopping-tone.test.ts"
Cohesion: 0.47
Nodes (3): shoppingTone(), Tone, TONE_COLOUR

### Community 75 - "trim"
Cohesion: 0.60
Nodes (6): save(), parseNum(), specFromDraft(), toFormData(), trim(), validate()

### Community 76 - "settings-form.test.ts"
Cohesion: 0.40
Nodes (4): form(), read(), REMOVED, WIRED

### Community 77 - "graphify reference: add a URL and watch a folder"
Cohesion: 0.50
Nodes (3): For /graphify add, For --watch, graphify reference: add a URL and watch a folder

### Community 78 - "graphify reference: commit hook and native AGENTS.md integration"
Cohesion: 0.50
Nodes (3): For git commit hook, For native AGENTS.md integration, graphify reference: commit hook and native AGENTS.md integration

### Community 79 - "graphify reference: incremental update and cluster-only"
Cohesion: 0.50
Nodes (3): For --cluster-only, For --update (incremental re-extraction), graphify reference: incremental update and cluster-only

### Community 82 - "layout.tsx"
Cohesion: 0.16
Nodes (13): bodoni, dmMono, dmSans, EMPTY_COUNTS, maxDuration, metadata, RootLayout(), viewport (+5 more)

### Community 93 - "feeds/page.tsx"
Cohesion: 0.50
Nodes (4): dynamic, FeedsPage(), metadata, listFeeds()

### Community 94 - "formulas/[id]/page.tsx"
Cohesion: 0.18
Nodes (12): ComparePage(), dynamic, metadata, dynamic, FormulaPage(), generateMetadata(), loadFormula, downscale() (+4 more)

### Community 95 - "compact-rows-store.ts"
Cohesion: 0.50
Nodes (4): getSnapshot, listeners, read(), toggleCompactRows()

### Community 96 - "SettingsClient.tsx"
Cohesion: 0.19
Nodes (12): signOut(), PYRAMID_OPTIONS, PyramidBadge(), PyramidGlyph(), pyramidOption, PyramidPicker(), BENCH_ROW_CHOICES, Field() (+4 more)

### Community 98 - "scent-design.test.ts"
Cohesion: 0.40
Nodes (3): pages, src, walk()

### Community 100 - "bench-prefs.tsx"
Cohesion: 0.23
Nodes (11): BenchPrefsContext, CommandPalette(), fuzzy(), PaletteItem, PAGES, PaletteProvider(), BenchPrefs, decimalsOf() (+3 more)

### Community 101 - "Sidebar.tsx"
Cohesion: 0.27
Nodes (12): getServerSnapshot(), getSnapshot, listeners, read(), subscribe(), toggleCollapsed(), Shell(), FlaskMark() (+4 more)

### Community 103 - "enrich.ts"
Cohesion: 0.22
Nodes (11): askModel(), EnrichResult, extractAndParseJson(), normalizeEnum(), Suggested, SuggestedMaterial, AICandidate, getAICandidates() (+3 more)

### Community 104 - "importMaterials.ts"
Cohesion: 0.15
Nodes (18): changeListStatus(), onFile(), read(), debullet(), ExistingMaterial, FIELDS, HEADER_TO_FIELD, ImportReport (+10 more)

### Community 105 - "LibraryClient.tsx"
Cohesion: 0.12
Nodes (25): BalanceDonut(), BalanceFlask(), DEFAULT_CYCLE_COLORS, FormulaVisuals(), FRAGRANCE_FAMILY_PALETTE, getFamilyColor(), getSmoothPath(), Legend() (+17 more)

### Community 106 - "BenchDashboard.tsx"
Cohesion: 0.19
Nodes (16): BenchDashboard(), CostCurve(), FlaskArt(), Mini(), BalanceBar(), Card(), Figure(), Gauge() (+8 more)

### Community 107 - "app/page.tsx"
Cohesion: 0.38
Nodes (5): dynamic, ago(), FeedPanel(), FeedItemRow, listFeedItems()

### Community 108 - "CompareClient.tsx"
Cohesion: 0.48
Nodes (6): CompareClient(), Delta(), Picker(), STATUS, Stat(), diffFormulas()

### Community 109 - "test-ai.js"
Cohesion: 0.33
Nodes (4): ai, @ai-sdk/google, { createGoogleGenerativeAI }, { generateText }

### Community 110 - "BenchHero.tsx"
Cohesion: 0.33
Nodes (5): BenchHero(), MARK, NOTE_LABEL, NOTE_TEXT, POSITIONS

### Community 111 - "building-blocks.test.ts"
Cohesion: 0.40
Nodes (3): Logs: CLI, Loki, and SDK pagination, Loki-compatible read API, source()

### Community 112 - "production/page.tsx"
Cohesion: 0.50
Nodes (4): dynamic, metadata, ProductionPage(), listBatches()

### Community 113 - "formulaMeta.ts"
Cohesion: 0.50
Nodes (4): Formula, formulaMetaPatch(), MetaPatch, text()

## Knowledge Gaps
- **657 isolated node(s):** `MESSAGES`, `dynamic`, `AttachmentItem`, `NOTES`, `TICKS` (+652 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 794 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **29 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `react` connect `ui.tsx` to `FormulaBench.tsx`, `MaterialEditor.tsx`, `actions.ts`, `EvaluationsPanel.tsx`, `package.json`, `WaveChart.tsx`, `Donut.tsx`, `lib/backup.ts`, `IngredientsClient.tsx`, `ref_node_assert`, `Button`, `attachments.ts`, `schema.ts`, `MaterialModal.tsx`, `DashboardSearch.tsx`, `layout.tsx`, `formulas/[id]/page.tsx`, `SettingsClient.tsx`, `bench-prefs.tsx`, `Sidebar.tsx`, `LibraryClient.tsx`, `BenchDashboard.tsx`, `CompareClient.tsx`, `building-blocks.test.ts`?**
  _High betweenness centrality (0.076) - this node is a cross-community bridge._
- **Why does `next` connect `actions.ts` to `FormulaBench.tsx`, `actions/index.ts`, `EvaluationsPanel.tsx`, `actions/feeds.ts`, `package.json`, `lib/backup.ts`, `IngredientsClient.tsx`, `ui.tsx`, `Button`, `attachments.ts`, `MaterialModal.tsx`, `DashboardSearch.tsx`, `layout.tsx`, `formulas/[id]/page.tsx`, `bench-prefs.tsx`, `Sidebar.tsx`, `LibraryClient.tsx`, `BenchDashboard.tsx`, `app/page.tsx`, `CompareClient.tsx`, `BenchHero.tsx`?**
  _High betweenness centrality (0.043) - this node is a cross-community bridge._
- **Why does `requireSession()` connect `actions/index.ts` to `actions.ts`, `EvaluationsPanel.tsx`, `enrich.ts`, `parseFormula.ts`, `actions/feeds.ts`, `app/page.tsx`, `Button`, `attachments.ts`, `production/page.tsx`, `getBenchData`, `lib/backup.ts`, `DashboardSearch.tsx`, `deleted/page.tsx`, `feeds/page.tsx`, `formulas/[id]/page.tsx`?**
  _High betweenness centrality (0.030) - this node is a cross-community bridge._
- **What connects `MESSAGES`, `dynamic`, `AttachmentItem` to the rest of the system?**
  _657 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `FormulaBench.tsx` be split into smaller, more focused modules?**
  _Cohesion score 0.10971348707197764 - nodes in this community are weakly interconnected._
- **Should `MaterialEditor.tsx` be split into smaller, more focused modules?**
  _Cohesion score 0.13230769230769232 - nodes in this community are weakly interconnected._
- **Should `actions/index.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.09702660406885759 - nodes in this community are weakly interconnected._