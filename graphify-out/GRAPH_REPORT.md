# Graph Report - perfumery-atelier  (2026-12-19)

## Corpus Check
- 329 files · ~342,299 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 11 file(s) not represented in the graph (top: (none) 6, .cmd 1, .mdc 1)

## Summary
- 3135 nodes · 7934 edges · 172 communities (140 shown, 32 thin omitted)
- Extraction: 98% EXTRACTED · 2% INFERRED · 0% AMBIGUOUS · INFERRED: 175 edges (avg confidence: 0.89)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `4b56694b`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- FormulaBench.tsx
- init
- actions/feeds.ts
- ref_fs
- actions.ts
- live-browser.js
- ShoppingClient.tsx
- parseFormula.ts
- supplierSource.ts
- resumeSession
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
- MaterialEditor.tsx
- Coding Standards
- Common Antipatterns
- connectSSE
- ref_node_assert
- @playwright/test
- n1
- offline/page.tsx
- postcss.config.mjs
- sw.js
- el
- Button
- attachments.ts
- Material review and redesign prompt
- deleted-material.test.ts
- Lakebase Postgres
- Material detail redesign — wireframe only
- Generate Report
- actions/index.ts
- format.ts
- DashboardSearch.tsx
- Neon Auth
- schema.ts
- new-work-world.md
- mountSvelteComponentVariant
- graphify reference: extra exports and benchmark
- Semantic Vector Search
- ui.tsx
- hybrid-search.md
- Atelier — Perfumery Bench
- Feature Development Workflow
- Frontend Design
- Managing Lakebase Search with Drizzle
- Claimable Neon
- Frontend Design
- graphify reference: query, path, explain
- initPageChat
- applyEditing
- showToast
- importMaterials.ts
- shopping-tone.test.ts
- benchCounts.ts
- settings-form.test.ts
- graphify reference: add a URL and watch a folder
- graphify reference: commit hook and native AGENTS.md integration
- graphify reference: incremental update and cluster-only
- graphify reference: GitHub clone and cross-repo merge
- graphify reference: transcribe video and audio
- layout.tsx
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
- new-work-comp.md
- SettingsClient.tsx
- IngredientsClient.tsx
- animate.md
- live.md
- phone-sheet.test.ts
- requireSession
- queries.ts
- Responsive Design
- colorize.md
- src-components-benchdashboard-tsx.md
- enrich.ts
- next.config.ts
- deleted/page.tsx
- Design System: Atelier — Perfumery Bench
- impeccable/SKILL.md
- onboard.md
- actOnAgentTarget
- Impeccable Asset Producer
- The Toolkit
- extract.ts
- modern-screenshot.umd.js
- Operate mode depth (and Read notes)
- createLiveBrowserDomHelpers
- createLiveBrowserSessionState
- New visual work
- onAnnotDown
- Generate Report
- Impeccable Finish Reviewer
- critique.md
- Handle `generate`
- optimize.md
- document.md
- Generate Combined Critique Report
- Android platform
- Hardening Dimensions
- Extract Flow
- clarify.md
- Init flow
- Nielsen's 10 Heuristics
- quieter.md
- Product
- Cognitive Load Assessment
- Security Review — Atelier (perfumery-atelier)
- Common Cognitive Load Violations
- Shape
- bolder.md
- Persona-Based Design Testing
- Impeccable Manual Edit Applier
- Impeccable Manual Edit Applier
- inspired-oils.test.ts
- live-browser-ignores.js
- Confirmed findings
- export-csv.test.ts
- Impeccable Motion Reviewer
- Troubleshooting and Neon-Specific Performance
- feeds/page.tsx
- Simplify the Design
- scent-design.test.ts
- Impeccable Documenter
- @neondatabase/serverless
- Command guidance
- iOS platform
- Impeccable Finish Reviewer
- inspired-oil-costing.ts
- polish.md
- test-ai.js
- puppeteer-core
- Full-Text Search with BM25 Ranking
- Setup Flow
- formulaMeta.ts
- Diagnostic Scan
- /impeccable doctor
- Adaptation Strategies
- Impeccable Documenter

## God Nodes (most connected - your core abstractions)
1. `requireSession()` - 103 edges
2. `getDb()` - 95 edges
3. `Button()` - 60 edges
4. `react` - 59 edges
5. `Panel()` - 58 edges
6. `FormulaBench()` - 54 edges
7. `labelize()` - 49 edges
8. `AccordBench()` - 48 edges
9. `Th()` - 44 edges
10. `TableWrap()` - 43 edges

## Surprising Connections (you probably didn't know these)
- `Combined setup: `neon init`` --references--> `init()`  [INFERRED]
  .agents/skills/neon/SKILL.md → .claude/skills/impeccable/scripts/live-browser.js
- `RRF Example` --references--> `k()`  [INFERRED]
  .agents/skills/neon-postgres/references/hybrid-search.md → .claude/skills/impeccable/scripts/modern-screenshot.umd.js
- `Scope` --references--> `BenchDashboard()`  [INFERRED]
  .impeccable/surfaces/src-components-benchdashboard-tsx.md → src/components/BenchDashboard.tsx
- `Hierarchy` --references--> `PageHeader()`  [INFERRED]
  DESIGN.md → src/components/ui.tsx
- `Unverified cloud and dashboard controls` --references--> `Settings`  [INFERRED]
  SECURITY_REVIEW.md → src/db/schema.ts

## Import Cycles
- None detected.

## Communities (172 total, 32 thin omitted)

### Community 0 - "FormulaBench.tsx"
Cohesion: 0.08
Nodes (57): react, AccordBench(), BATCH_PRESETS, DilutionPicker(), BenchPrefsContext, useBenchPrefs(), BulkEditMap, BulkEditModal() (+49 more)

### Community 1 - "init"
Cohesion: 0.15
Nodes (20): agentStatusText(), barPaletteForTheme(), buildSteerProcessingDots(), designPanelCss(), detectPageTheme(), ensureAgentPollTooltip(), init(), initActionPicker() (+12 more)

### Community 2 - "actions/feeds.ts"
Cohesion: 0.14
Nodes (23): fast-xml-parser, zod, F-03 — Unrestricted server-side fetch in feeds (SSRF), addFeed(), refreshAllFeeds(), refreshOne(), RestoredFeed, submit() (+15 more)

### Community 3 - "ref_fs"
Cohesion: 0.05
Nodes (25): fs, code, fs, code, fs, code, fs, code (+17 more)

### Community 4 - "actions.ts"
Cohesion: 0.07
Nodes (74): server-only, blocked(), changePassword(), clientIp(), devSignIn(), Email, failures, field() (+66 more)

### Community 5 - "live-browser.js"
Cohesion: 0.03
Nodes (138): absolutizeUrls(), applyGlobalBarLabelState(), applyOriginalAttrsToSvelteAnchor(), applyPlaceholderSizingStyles(), averageRgb01(), bindEditBadgeProxy(), bufferToBase64(), buildCollapsible() (+130 more)

### Community 6 - "ShoppingClient.tsx"
Cohesion: 0.18
Nodes (16): run(), FORMATS, ExportFormat, nextActionId(), OrderListModal(), SupplierFilter, cell(), Column (+8 more)

### Community 7 - "parseFormula.ts"
Cohesion: 0.20
Nodes (18): Row, clean(), Confidence, damerauLevenshtein(), extractDilution(), extractInlineCas(), isNoise(), isPureCarrier() (+10 more)

### Community 8 - "supplierSource.ts"
Cohesion: 0.22
Nodes (12): checkedPublicUrl(), fetchPublic(), PublicResponse, readBounded(), ALLOWED_DOMAINS, checkedUrl(), decodeEntities(), fetchSupplierPage() (+4 more)

### Community 9 - "resumeSession"
Cohesion: 0.06
Nodes (83): applyParamDefaults(), applyParamValue(), applyPlaceholderDimensions(), applySavedParamValues(), applySavedSessionMeta(), buildParamsPanel(), clampVariantIndex(), clearHandled() (+75 more)

### Community 10 - "Neon"
Cohesion: 0.05
Nodes (35): Auth, 1. Install the Neon CLI, 2. Install the Neon MCP Server, 3. Install Neon Agent Skills, 4. Link Your Project and Get Started, Architecture: How to Use Neon, Backend Primitives, Bootstrap a New Project (+27 more)

### Community 11 - "package.json"
Cohesion: 0.09
Nodes (19): eslintConfig, name, private, version, better-auth, dotenv-cli, drizzle-kit, eslint (+11 more)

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

### Community 34 - "MaterialEditor.tsx"
Cohesion: 0.05
Nodes (80): EnrichSource, Group(), MaterialEditor(), MaterialEditorState, NOTE_COLOUR, same(), SOLVENTS, span() (+72 more)

### Community 35 - "Coding Standards"
Cohesion: 0.10
Nodes (20): Anti-Pattern 1, Anti-Pattern 2, Anti-Patterns to Avoid, Code Organization, Coding Standards, Common Patterns, Conclusion, Further Reading (+12 more)

### Community 36 - "Common Antipatterns"
Cohesion: 0.10
Nodes (20): Anti-Pattern 1, Anti-Pattern 2, Anti-Patterns to Avoid, Code Organization, Common Antipatterns, Common Patterns, Conclusion, Further Reading (+12 more)

### Community 37 - "connectSSE"
Cohesion: 0.08
Nodes (78): abortSvelteComponentInjection(), applyLiveBarPreference(), beginNewLiveConfiguration(), brandMarkSvg(), buildInsertPlaceholderSnapshotFromDom(), cancelEditing(), cancelEditingToPicking(), cancelInsertConfigure() (+70 more)

### Community 38 - "ref_node_assert"
Cohesion: 0.10
Nodes (9): Logs: CLI, Loki, and SDK pagination, Loki-compatible read API, react-dom, accord, formula, source(), memory, env (+1 more)

### Community 40 - "n1"
Cohesion: 0.15
Nodes (21): DilutionCalculator(), run(), BalanceDonut(), BalanceFlask(), DEFAULT_CYCLE_COLORS, FormulaVisuals(), FRAGRANCE_FAMILY_PALETTE, getFamilyColor() (+13 more)

### Community 44 - "el"
Cohesion: 0.07
Nodes (58): actionLabel(), applyConfigureBarChrome(), bindConfigureCountPillTooltip(), bindConfigureInlineControlHover(), bindConfigureModifierPillHover(), buildConfigureActionControl(), buildConfigureCountControl(), buildConfigureRow() (+50 more)

### Community 45 - "Button"
Cohesion: 0.16
Nodes (54): Cards and Panels, F-02 — AI provider API keys stored in plaintext and sent to the browser, Ten highest-priority actions, bulkDelete(), restoreItems(), dynamic, EvaluationsPage(), metadata (+46 more)

### Community 46 - "attachments.ts"
Cohesion: 0.15
Nodes (21): deleteAttachment(), getAttachmentDownloadUrl(), listAttachments(), uid(), uploadAttachment(), AttachmentItem, AttachmentPanel(), formatBytes() (+13 more)

### Community 47 - "Material review and redesign prompt"
Cohesion: 0.14
Nodes (13): 1) Current issue summary, 2) Proposed first-screen layout, 3) Four-question answer hierarchy, 4) Visual direction, 5) Copy guidance, 6) Recommended next iteration, Constraints, Final quality bar (+5 more)

### Community 49 - "Lakebase Postgres"
Cohesion: 0.15
Nodes (13): Autoscaling, Branching, Connection Pooling, Gotchas, Instant Restore, IP Allow Lists, Lakebase Postgres, Lakebase Search (+5 more)

### Community 50 - "Material detail redesign — wireframe only"
Cohesion: 0.15
Nodes (12): 1) Top summary band, 2) Four immediate-answer blocks, 3) Supporting content below, 4) Optional tabs or section anchors, Constraints, Design principles, Example micro-copy, Final quality bar (+4 more)

### Community 51 - "Generate Report"
Cohesion: 0.29
Nodes (7): Audit Health Score, Detailed Findings by Severity, Executive Summary, Generate Report, Patterns & Systemic Issues, Platform Conformance Verdict, Positive Findings

### Community 52 - "actions/index.ts"
Cohesion: 0.07
Nodes (38): { getDb }, { ingredients }, main(), drizzle-orm, ComponentList, compoundDilution(), deleteBatch(), deleteBatchDirect() (+30 more)

### Community 53 - "format.ts"
Cohesion: 0.20
Nodes (9): AccordMeta(), highlightMatch(), ImportMaterialPicker(), CLASSIFICATIONS, FAMILIES, NOTES, SUBSTRATES, TYPES (+1 more)

### Community 54 - "DashboardSearch.tsx"
Cohesion: 0.10
Nodes (30): Dashboard(), dynamic, ACTION, Alert, BenchDashboard(), cap(), CellState, famColor() (+22 more)

### Community 55 - "Neon Auth"
Cohesion: 0.18
Nodes (10): Availability, Functions and Data API, Managed setup, Neon Auth, Plugin support, Supabase Auth, Trusted domains, Verification (+2 more)

### Community 56 - "schema.ts"
Cohesion: 0.05
Nodes (51): Review Focus, Task 1: Hide the dev playground in production, Task 2: Error, loading and not-found pages, Task 3: Phone figure strip wraps instead of clipping, Task 4: Make the three red tests pass on Windows, Task 5: Link an inspired oil to the Type formula that recreates it, NotFound(), DeleteItem() (+43 more)

### Community 57 - "new-work-world.md"
Cohesion: 0.13
Nodes (11): Comps, Directions, Operate, Comps, Directions, Persuade and Experience, Comps, Directions (+3 more)

### Community 58 - "mountSvelteComponentVariant"
Cohesion: 0.12
Nodes (26): acceptedDomAlreadyClean(), clearHandledWrapperReloadStamp(), commitAcceptedSvelteComponentToDom(), commitAcceptedVariantToDom(), componentModuleCandidates(), deferredRecoverySuperseded(), describeMountFailure(), detectDevServerBase() (+18 more)

### Community 59 - "graphify reference: extra exports and benchmark"
Cohesion: 0.22
Nodes (8): graphify reference: extra exports and benchmark, Step 6b - Wiki (only if --wiki flag), Step 7 - Neo4j export (only if --neo4j or --neo4j-push flag), Step 7a - FalkorDB export (only if --falkordb or --falkordb-push flag), Step 7b - SVG export (only if --svg flag), Step 7c - GraphML export (only if --graphml flag), Step 7d - MCP server (only if --mcp flag), Step 8 - Token reduction benchmark (only if total_words > 5000)

### Community 60 - "Semantic Vector Search"
Cohesion: 0.22
Nodes (9): Build the Index, Contents, Create the Extension, Prepare Embeddings, Query, Semantic Vector Search, Tune Search, Tune the Index (+1 more)

### Community 61 - "ui.tsx"
Cohesion: 0.10
Nodes (26): After the plan, App Gaps Implementation Plan, Audit findings (the evidence), Global Constraints, next, Error(), UIPlayground(), CompareClient() (+18 more)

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

### Community 70 - "initPageChat"
Cohesion: 0.07
Nodes (55): agentHasWorkInFlight(), armPageChatForTyping(), attachSteerFocusDebug(), attachSteerFocusGuard(), buildSteerQueueHint(), clearSteerAwaitTimer(), clearSteerFocusRecoverTimer(), collapsePageChat() (+47 more)

### Community 71 - "applyEditing"
Cohesion: 0.06
Nodes (51): addManualContextText(), applyEditing(), buildLocatorForLeaf(), canRestoreManualEditElement(), collectEditableTextRows(), visit(), collectManualContextPieces(), walk() (+43 more)

### Community 72 - "showToast"
Cohesion: 0.09
Nodes (44): abandonForeignSession(), abandonSupersededGo(), clearStoredManualApplyState(), discardOrphanedSession(), dismissToast(), fetchPendingCount(), handleManualEditActivity(), hidePendingApplyDock() (+36 more)

### Community 73 - "importMaterials.ts"
Cohesion: 0.18
Nodes (16): changeListStatus(), debullet(), ExistingMaterial, FIELDS, HEADER_TO_FIELD, ImportReport, ImportRow, norm() (+8 more)

### Community 74 - "shopping-tone.test.ts"
Cohesion: 0.47
Nodes (3): shoppingTone(), Tone, TONE_COLOUR

### Community 75 - "benchCounts.ts"
Cohesion: 0.18
Nodes (18): benchCounts(), Deletable, isBelowLevel(), isLowStock(), isOnHand(), levelOf(), live(), needsBuying() (+10 more)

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
Cohesion: 0.08
Nodes (38): Task 6: Compare page for accords, EMPTY_COUNTS, maxDuration, metadata, publicSans, redHatMono, RootLayout(), sourceSerif (+30 more)

### Community 93 - "new-work-comp.md"
Cohesion: 0.14
Nodes (11): Comp-led: the comp is a measured contract, New visual work: the comp-led build, Containment, Painted material, Region map, What varies independently, After approval: the comp becomes a spec, Generate three compositional options (+3 more)

### Community 94 - "SettingsClient.tsx"
Cohesion: 0.07
Nodes (38): AccordsPage(), dynamic, metadata, clearRateOverride(), dynamic, FormulasPage(), metadata, dynamic (+30 more)

### Community 95 - "IngredientsClient.tsx"
Cohesion: 0.21
Nodes (15): getServerSnapshot(), getSnapshot, listeners, read(), subscribe(), toggleCompactRows(), IngredientsClient(), NATURAL_TYPES (+7 more)

### Community 96 - "animate.md"
Cohesion: 0.09
Nodes (20): Accessibility and control, Choose material by meaning, Find the job, Hover, Implement to the runtime, Set the motion thesis, Timing and easing, Verify (+12 more)

### Community 97 - "live.md"
Cohesion: 0.07
Nodes (27): Step 1: Parse the request, Step 2: Reuse the page, then start, Step 3: Generate, Step 4: Accept and close, Cleanup, Exit, Handle `accept`, Handle `discard` (+19 more)

### Community 98 - "phone-sheet.test.ts"
Cohesion: 0.20
Nodes (5): 2. Wrap the element, file(), CELLS, css, phone

### Community 99 - "requireSession"
Cohesion: 0.12
Nodes (51): F-01 — No authentication or authorization on any page or Server Action, Remediation status (written 2026-10-08), removeFeed(), removeFeedDirect(), restoreFeed(), toggleFeed(), addMaterialDilution(), adjustStock() (+43 more)

### Community 100 - "queries.ts"
Cohesion: 0.07
Nodes (41): CompareAccordsPage(), dynamic, metadata, AccordPage(), dynamic, generateMetadata(), loadAccord, ComparePage() (+33 more)

### Community 101 - "Responsive Design"
Cohesion: 0.08
Nodes (25): Assess Adaptation Challenge, Breakpoints: Content-Driven, Content Adaptation, Desktop Adaptation (Mobile → Desktop), Detect Input Method, Not Just Screen Size, Email Adaptation (Web → Email), Implement Adaptations, Layout Adaptation Patterns (+17 more)

### Community 103 - "colorize.md"
Cohesion: 0.25
Nodes (7): Apply at system scale, Audit before choosing, Choose a strategy, Contrast and perception, Live-mode signature params, Verify, Visitor mode

### Community 104 - "src-components-benchdashboard-tsx.md"
Cohesion: 0.33
Nodes (5): Constraints, Direction contract, Open decisions, Schemes (user decision, after the first build), Scope

### Community 105 - "enrich.ts"
Cohesion: 0.20
Nodes (14): @ai-sdk/openai, F-05 — No rate limiting or size checks on paid AI and outbound operations, askModel(), enrichMaterial(), EnrichResult, extractAndParseJson(), lookupMaterialOnline(), normalizeEnum() (+6 more)

### Community 108 - "deleted/page.tsx"
Cohesion: 0.20
Nodes (10): DeletedPage(), dynamic, metadata, listDeleted(), DeletedKind, DeletedRow, KIND_LABEL, lines() (+2 more)

### Community 109 - "Design System: Atelier — Perfumery Bench"
Cohesion: 0.08
Nodes (25): Buttons, Colors, Components, Design System: Atelier — Perfumery Bench, Do:, Do's and Don'ts, Don't:, Elevation & Depth (+17 more)

### Community 110 - "impeccable/SKILL.md"
Cohesion: 0.09
Nodes (22): Assess Adaptation Challenge, Implement & Verify, Recommended Actions, Save the Report, Craft (deprecated alias), Apply, Live-mode signature params, Set the spatial thesis (+14 more)

### Community 111 - "onboard.md"
Cohesion: 0.09
Nodes (22): Assess Onboarding Needs, Context Over Ceremony, Contextual Help, Design Onboarding Experiences, Documentation & Help, Empty State Design, Feature Discovery & Adoption, Guided Tours & Walkthroughs (+14 more)

### Community 112 - "actOnAgentTarget"
Cohesion: 0.19
Nodes (22): actOnAgentTarget(), agentTargetBusyReason(), agentTargetOverlayGone(), agentTargetTaken(), buildPlaceholderResizeHandles(), claimAgentTarget(), claimAndActOnAgentTarget(), cursorForPlaceholderEdge() (+14 more)

### Community 113 - "Impeccable Asset Producer"
Cohesion: 0.10
Nodes (18): Core Rule, Decision Comps, Impeccable Asset Producer, Input Contract, Output Contract, Review handoff, The job, Act on the receipt (+10 more)

### Community 114 - "The Toolkit"
Cohesion: 0.10
Nodes (20): Animate complex properties, Assess What "Extraordinary" Means Here, For data-heavy interfaces, For functional UI, For performance-critical UI, For visual/marketing surfaces, Implement with Discipline, Interact with the device (+12 more)

### Community 115 - "extract.ts"
Cohesion: 0.21
Nodes (12): Architecture and attack surface, Extracted, extractFromDocument(), ExtractResult, applyDoc(), onFile(), readText(), onFile() (+4 more)

### Community 116 - "modern-screenshot.umd.js"
Cohesion: 0.09
Nodes (55): ae(), be(), bt(), Ce(), s(), Ct(), de(), dt() (+47 more)

### Community 117 - "Operate mode depth (and Read notes)"
Cohesion: 0.10
Nodes (17): Craft floor, Refuse, Verify, Constraints and failure modes, Flow, /impeccable hooks, Routing, Triage findings (+9 more)

### Community 118 - "createLiveBrowserDomHelpers"
Cohesion: 0.16
Nodes (15): createLiveBrowserDomHelpers(), activeElementDeep(), cloneWithoutChrome(), copyTextViaSelection(), cssId(), liveUiRoot(), makeFrozenAnchor(), raiseHitModal() (+7 more)

### Community 119 - "createLiveBrowserSessionState"
Cohesion: 0.19
Nodes (17): createLiveBrowserSessionState(), clearHandled(), clearScrollY(), clearSession(), isHandled(), loadSession(), markHandled(), nextCheckpointRevision() (+9 more)

### Community 120 - "New visual work"
Cohesion: 0.12
Nodes (17): 1. Decide what is already true, 2. Ask what will change the work, 3. Choose the right amount of invention, 4. Commit the world, 5. Record the decision, 6. Build with full commitment, 7. Inspect and finish, Both paths (+9 more)

### Community 121 - "onAnnotDown"
Cohesion: 0.20
Nodes (17): beginEditPin(), buildAnnotationsForCapture(), buildPinElement(), cancelEditingPin(), clampPlaceholderSize(), finalizeEditingPin(), initAnnotOverlay(), localCoords() (+9 more)

### Community 122 - "Generate Report"
Cohesion: 0.12
Nodes (15): 1. Accessibility (A11y), 2. Performance, 3. Theming, 4. Responsive Design, 5. Implementation Integrity (CRITICAL), Audit Health Score, Detailed Findings by Severity, Diagnostic Scan (+7 more)

### Community 123 - "Impeccable Finish Reviewer"
Cohesion: 0.29
Nodes (6): Checks, in order, Disposition, Impeccable Finish Reviewer, Input Contract, Output Contract, Verdict Pass

### Community 124 - "critique.md"
Cohesion: 0.13
Nodes (14): Ask the User, Assessment A: Design Review, Assessment B: Detector and Browser Evidence, Assessment Orchestration, Deliver the Report, Hard Invariants, Issue Severity (P0–P3), Persist the Snapshot (+6 more)

### Community 125 - "Handle `generate`"
Cohesion: 0.14
Nodes (14): 1. Read the screenshot (if present), 3. Load the action's reference, 4. Plan three variants: identity first, then mode, then axes, 5. Apply the freeform prompt (if present), 6. Deliver variants, 7. Parameters (composition-sized, 0-4 per variant), 8. Signal done, Handle `generate` (+6 more)

### Community 126 - "optimize.md"
Cohesion: 0.14
Nodes (13): Animation Performance, Assess Performance Issues, Core Web Vitals Optimization, Cumulative Layout Shift (CLS < 0.1), Interaction to Next Paint (INP < 200ms), Largest Contentful Paint (LCP < 2.5s), Loading Performance, Network Optimization (+5 more)

### Community 127 - "document.md"
Cohesion: 0.15
Nodes (12): Scan mode, Seed mode, Step 1: Find the design assets, Step 2: Auto-extract tokens and stage frontmatter, Step 3: Ask the user for qualitative language, Step 4: Write DESIGN.md, Step 4b: Write `.impeccable/design.json` sidecar (extensions only), Step 5: Confirm and refine (+4 more)

### Community 128 - "Generate Combined Critique Report"
Cohesion: 0.17
Nodes (12): All Findings, Design Health Score, Design Specificity Verdict, Generate Combined Critique Report, Minor Observations, Overall Impression, Persona Red Flags, Priority Issues (+4 more)

### Community 129 - "Android platform"
Cohesion: 0.25
Nodes (8): Android platform, Color & theming, Components & motion, Layout & structure, The Android slop test, Touch targets, Typography, Verifying the build

### Community 130 - "Hardening Dimensions"
Cohesion: 0.17
Nodes (11): Accessibility Resilience, Assess Hardening Needs, Edge Cases & Boundary Conditions, Error Handling, Hardening Dimensions, Input Validation & Sanitization, Internationalization (i18n), Performance Resilience (+3 more)

### Community 131 - "Extract Flow"
Cohesion: 0.25
Nodes (7): Extract Flow, Step 1: Discover the Design System, Step 2: Identify Patterns, Step 3: Plan Extraction, Step 4: Extract & Enrich, Step 5: Migrate, Step 6: Document

### Community 132 - "clarify.md"
Cohesion: 0.18
Nodes (10): Actions and navigation, Audit the language, Errors and permissions, Forms, Help and instructional text, Loading, empty, and success states, Rewrite by function, Set the message hierarchy (+2 more)

### Community 133 - "Init flow"
Cohesion: 0.25
Nodes (8): Completion gate, Init flow, Step 1: Load current state, Step 2: Explore the project, Step 3: Interview for product truth, Step 4: Write PRODUCT.md, Step 5: Record workflow defaults, Step 6: Wrap up or resume

### Community 134 - "Nielsen's 10 Heuristics"
Cohesion: 0.18
Nodes (11): 10. Help and Documentation, 1. Visibility of System Status, 2. Match Between System and Real World, 3. User Control and Freedom, 4. Consistency and Standards, 5. Error Prevention, 6. Recognition Rather Than Recall, 7. Flexibility and Efficiency of Use (+3 more)

### Community 135 - "quieter.md"
Cohesion: 0.18
Nodes (10): Assess Current State, Color Refinement, Composition Refinement, Motion Reduction, Plan Refinement, Refine the Design, Simplification, Verify Quality (+2 more)

### Community 136 - "Product"
Cohesion: 0.18
Nodes (10): Brand Commitments, Capabilities and Constraints, Evidence on Hand, Operating Context, Platform, Positioning, Product, Product Principles (+2 more)

### Community 138 - "Cognitive Load Assessment"
Cohesion: 0.20
Nodes (9): Cognitive Load Assessment, Cognitive Load Checklist, Critique rubric, Extraneous Load: Bad Design, Germane Load: Learning Effort, Heuristics Scoring Guide, Intrinsic Load: The Task Itself, The Working Memory Rule (+1 more)

### Community 139 - "Security Review — Atelier (perfumery-atelier)"
Cohesion: 0.25
Nodes (7): Defense in depth, Executive verdict (as reviewed, before fixes), Remediation plan, Security coverage matrix, Security Review — Atelier (perfumery-atelier), Status on 2026-10-09, Unverified cloud and dashboard controls

### Community 140 - "Common Cognitive Load Violations"
Cohesion: 0.22
Nodes (9): 1. The Wall of Options, 2. The Memory Bridge, 3. The Hidden Navigation, 4. The Jargon Barrier, 5. The Visual Noise Floor, 6. The Inconsistent Pattern, 7. The Multi-Task Demand, 8. The Context Switch (+1 more)

### Community 142 - "Shape"
Cohesion: 0.25
Nodes (8): Cadence, Confirm and stop, Phase 1: Discovery interview, Phase 2: Resolve the design direction, Phase 3: Write the brief, Round 1: purpose, people, and outcome, Round 2: material, behavior, and boundaries, Shape

### Community 143 - "bolder.md"
Cohesion: 0.33
Nodes (5): Before you finish, Scope is sovereign, The amplification, The skeleton test, Why it reads flat

### Community 144 - "Persona-Based Design Testing"
Cohesion: 0.25
Nodes (8): 1. Impatient Power User: "Alex", 2. Confused First-Timer: "Jordan", 3. Accessibility-Dependent User: "Sam", 4. Deliberate Stress Tester: "Riley", 5. Distracted Mobile User: "Casey", Persona-Based Design Testing, Project-Specific Personas, Selecting Personas

### Community 145 - "Impeccable Manual Edit Applier"
Cohesion: 0.29
Nodes (6): Checks, Entry Atomicity, Impeccable Manual Edit Applier, Input Contract, Output Contract, Workflow

### Community 146 - "Impeccable Manual Edit Applier"
Cohesion: 0.29
Nodes (6): Checks, Entry Atomicity, Impeccable Manual Edit Applier, Input Contract, Output Contract, Workflow

### Community 147 - "inspired-oils.test.ts"
Cohesion: 0.38
Nodes (5): oilMatchesSearch(), recreationOf(), batch, formula, oil

### Community 148 - "live-browser-ignores.js"
Cohesion: 0.52
Nodes (6): globToRegex(), matchesScope(), normalizeIgnoreRule(), normalizeIgnoreValue(), pageCandidates(), resolveDetectIgnores()

### Community 149 - "Confirmed findings"
Cohesion: 0.25
Nodes (8): Confirmed findings, F-04 — Unvalidated objects written straight to the database (mass assignment), F-06 — No security response headers or Content Security Policy, F-07 — Heavy unused runtime dependency with an allowed install script, F-08 — Stored URLs are rendered as links without a scheme check, F-10 — Upstream error text returned to the caller and stored, F-11 — Non-atomic multi-step writes, F-12 — Working artefacts committed to the repository

### Community 150 - "export-csv.test.ts"
Cohesion: 0.29
Nodes (7): F-09 — CSV export does not neutralise spreadsheet formulas, csvCell(), inertText(), toCsv(), cell(), cols, Row

### Community 151 - "Impeccable Motion Reviewer"
Cohesion: 0.33
Nodes (5): Checks, in order, Impeccable Motion Reviewer, Input Contract, Output Contract, Verdict Pass

### Community 152 - "Troubleshooting and Neon-Specific Performance"
Cohesion: 0.29
Nodes (7): Choose CLI or MCP, Inspect Neon Cache Behavior Per Query, Interpret Results Safely, Performance Workflow, Pick the Diagnostic, Troubleshooting and Neon-Specific Performance, check()

### Community 153 - "feeds/page.tsx"
Cohesion: 0.50
Nodes (4): dynamic, FeedsPage(), metadata, listFeeds()

### Community 154 - "Simplify the Design"
Cohesion: 0.17
Nodes (11): Assess Current State, Code Simplification, Content Simplification, Document Removed Complexity, Information Architecture, Interaction Simplification, Layout Simplification, Plan Simplification (+3 more)

### Community 155 - "scent-design.test.ts"
Cohesion: 0.40
Nodes (3): pages, src, walk()

### Community 156 - "Impeccable Documenter"
Cohesion: 0.40
Nodes (4): Impeccable Documenter, Input Contract, Output Contract, Workflow

### Community 157 - "@neondatabase/serverless"
Cohesion: 0.20
Nodes (9): @neondatabase/serverless, at, sql, TABLES, has(), sql, { neon }, run() (+1 more)

### Community 158 - "Command guidance"
Cohesion: 0.50
Nodes (3): Command guidance, No-argument routing: the context-aware menu, Workflow questions

### Community 159 - "iOS platform"
Cohesion: 0.22
Nodes (9): Color & materials, Components & controls, iOS platform, Layout & structure, Motion, The iOS slop test, Touch targets, Typography (+1 more)

### Community 160 - "Impeccable Finish Reviewer"
Cohesion: 0.29
Nodes (6): Checks, in order, Disposition, Impeccable Finish Reviewer, Input Contract, Output Contract, Verdict Pass

### Community 162 - "polish.md"
Cohesion: 0.33
Nodes (5): 1. Establish the system, 2. Gather the evidence, 3. Triage, 4. Polish the whole path, 5. Verify and finish

### Community 163 - "test-ai.js"
Cohesion: 0.33
Nodes (4): ai, @ai-sdk/google, { createGoogleGenerativeAI }, { generateText }

### Community 165 - "Full-Text Search with BM25 Ranking"
Cohesion: 0.33
Nodes (6): Full-Text Search with BM25 Ranking, Prepare and Index Text, Query and Interpret Scores, Set Parameters at Build Time or Per Query, Set the Candidate Limit, Use Prefilter Selectively

### Community 166 - "Setup Flow"
Cohesion: 0.33
Nodes (6): 1. Select the organization and project, 2. Get the connection string, 3. Pick the connection method and driver, 4. Set up the schema, Setup Flow, When to use pooled vs direct connections

### Community 167 - "formulaMeta.ts"
Cohesion: 0.47
Nodes (3): formulaMetaPatch(), MetaPatch, text()

### Community 168 - "Diagnostic Scan"
Cohesion: 0.33
Nodes (6): 1. Accessibility (VoiceOver / TalkBack), 2. Performance, 3. Appearance & Theming, 4. Platform Conformance (CRITICAL), 5. Adaptivity, Diagnostic Scan

### Community 169 - "/impeccable doctor"
Cohesion: 0.33
Nodes (6): /impeccable doctor, Monorepo notes, Opting out of the boot check, Step 1: Run the pass, Step 2: Act by severity, Step 3: Finding-specific rules

### Community 170 - "Adaptation Strategies"
Cohesion: 0.40
Nodes (5): Adaptation Strategies, Orientation & foldables, Phone → Tablet (iPad / large screens), Platform → platform (iOS ↔ Android), Web → native (porting a website or web app)

### Community 171 - "Impeccable Documenter"
Cohesion: 0.40
Nodes (4): Impeccable Documenter, Input Contract, Output Contract, Workflow

## Knowledge Gaps
- **1103 isolated node(s):** `{ getDb }`, `{ ingredients }`, `eslintConfig`, `fs`, `fs` (+1098 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 1268 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **32 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `live()` connect `benchCounts.ts` to `ShoppingClient.tsx`, `Button`, `impeccable/SKILL.md`, `DashboardSearch.tsx`, `Command guidance`?**
  _High betweenness centrality (0.325) - this node is a cross-community bridge._
- **Why does `init()` connect `init` to `live.md`, `Init flow`, `live-browser.js`, `initPageChat`, `connectSSE`, `/impeccable doctor`, `Neon`, `applyEditing`, `showToast`, `resumeSession`, `impeccable/SKILL.md`, `onAnnotDown`, `Command guidance`?**
  _High betweenness centrality (0.301) - this node is a cross-community bridge._
- **Why does `Commands` connect `impeccable/SKILL.md` to `init`, `benchCounts.ts`?**
  _High betweenness centrality (0.249) - this node is a cross-community bridge._
- **Are the 2 inferred relationships involving `requireSession()` (e.g. with `Global Constraints` and `Remediation status (written 2026-10-08)`) actually correct?**
  _`requireSession()` has 2 INFERRED edges - model-reasoned connections that need verification._
- **What connects `{ getDb }`, `{ ingredients }`, `eslintConfig` to the rest of the system?**
  _1103 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `FormulaBench.tsx` be split into smaller, more focused modules?**
  _Cohesion score 0.08202323991797676 - nodes in this community are weakly interconnected._
- **Should `init` be split into smaller, more focused modules?**
  _Cohesion score 0.14761904761904762 - nodes in this community are weakly interconnected._