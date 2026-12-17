# Graph Report - perfumery-atelier  (2026-12-18)

## Corpus Check
- 328 files · ~341,818 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 11 file(s) not represented in the graph (top: (none) 6, .cmd 1, .mdc 1)

## Summary
- 3132 nodes · 7921 edges · 166 communities (134 shown, 32 thin omitted)
- Extraction: 98% EXTRACTED · 2% INFERRED · 0% AMBIGUOUS · INFERRED: 175 edges (avg confidence: 0.89)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `d374278a`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- FormulaBench.tsx
- showToast
- actions/feeds.ts
- ref_fs
- actions.ts
- live-browser.js
- export.ts
- importMaterials.ts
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
- Panel
- attachments.ts
- Material review and redesign prompt
- formulaHealth.ts
- Lakebase Postgres
- Material detail redesign — wireframe only
- audit.native.md
- db/index.ts
- EvaluationsPanel.tsx
- CompareClient.tsx
- Neon Auth
- schema.ts
- new-work.md
- scheduleAcceptCleanup
- graphify reference: extra exports and benchmark
- Semantic Vector Search
- ui.tsx
- Full-Text Search with BM25 Ranking
- Atelier — Perfumery Bench
- Feature Development Workflow
- Frontend Design
- Managing Lakebase Search with Drizzle
- Claimable Neon
- Frontend Design
- graphify reference: query, path, explain
- initPageChat
- applyEditing
- updatePendingCounter
- onlineLookup.ts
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
- materialSpec.ts
- settings/page.tsx
- IngredientsClient.tsx
- animate.md
- live.md
- phone-sheet.test.ts
- actions/index.ts
- queries.ts
- Responsive Design
- impeccable/SKILL.md
- src-components-benchdashboard-tsx.md
- enrich.ts
- next.config.ts
- useMaterialEditor
- Design System: Atelier — Perfumery Bench
- layout.md
- onboard.md
- actOnAgentTarget
- Impeccable Asset Producer
- The Toolkit
- typeset.md
- modern-screenshot.umd.js
- Operate mode depth (and Read notes)
- createLiveBrowserDomHelpers
- createLiveBrowserSessionState
- New visual work
- handleGo
- Generate Report
- Impeccable Finish Reviewer
- critique.md
- Handle `generate`
- optimize.md
- document.md
- Generate Combined Critique Report
- LibraryClient.tsx
- Hardening Dimensions
- k
- clarify.md
- Init flow
- Nielsen's 10 Heuristics
- quieter.md
- Product
- Cognitive Load Assessment
- qt
- Common Cognitive Load Violations
- Shape
- bolder.md
- Persona-Based Design Testing
- Impeccable Manual Edit Applier
- Impeccable Manual Edit Applier
- inspired-oils.test.ts
- live-browser-ignores.js
- jt
- u
- Impeccable Motion Reviewer
- materialDraft.ts
- feeds/page.tsx
- Simplify the Design
- scent-design.test.ts
- Impeccable Documenter
- @neondatabase/serverless
- Command guidance
- iOS platform
- cost-qty-store.ts
- inspired-oil-costing.ts
- polish.md
- test-ai.js
- puppeteer-core
- formulaMeta.ts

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
- `Unverified cloud and dashboard controls` --references--> `Settings`  [INFERRED]
  SECURITY_REVIEW.md → src/db/schema.ts
- `Task 4: Make the three red tests pass on Windows` --references--> `FormulaSummary`  [INFERRED]
  docs/superpowers/plans/2026-12-17-app-gaps.md → src/db/schema.ts
- `RRF Example` --references--> `k()`  [INFERRED]
  .agents/skills/neon-postgres/references/hybrid-search.md → .claude/skills/impeccable/scripts/modern-screenshot.umd.js
- `Architecture and attack surface` --references--> `extractFromDocument()`  [INFERRED]
  SECURITY_REVIEW.md → src/app/actions/extract.ts
- `Combined setup: `neon init`` --references--> `init()`  [INFERRED]
  .agents/skills/neon/SKILL.md → .claude/skills/impeccable/scripts/live-browser.js

## Import Cycles
- None detected.

## Communities (166 total, 32 thin omitted)

### Community 0 - "FormulaBench.tsx"
Cohesion: 0.10
Nodes (40): next, NotFound(), UIPlayground(), AccordBench(), BATCH_PRESETS, DilutionPicker(), BulkEditModal(), Choice (+32 more)

### Community 1 - "showToast"
Cohesion: 0.07
Nodes (50): abandonForeignSession(), abandonSupersededGo(), abortSvelteComponentInjection(), cleanup(), clearHandled(), clearMountErrorCard(), clearScrollY(), commitAcceptedSvelteComponentToDom() (+42 more)

### Community 2 - "actions/feeds.ts"
Cohesion: 0.11
Nodes (30): fast-xml-parser, zod, F-03 — Unrestricted server-side fetch in feeds (SSRF), F-05 — No rate limiting or size checks on paid AI and outbound operations, enrichMaterial(), addFeed(), refreshAllFeeds(), refreshOne() (+22 more)

### Community 3 - "ref_fs"
Cohesion: 0.05
Nodes (25): fs, code, fs, code, fs, code, fs, code (+17 more)

### Community 4 - "actions.ts"
Cohesion: 0.07
Nodes (75): server-only, blocked(), changePassword(), clientIp(), devSignIn(), Email, failures, field() (+67 more)

### Community 5 - "live-browser.js"
Cohesion: 0.03
Nodes (138): absolutizeUrls(), applyGlobalBarLabelState(), applyOriginalAttrsToSvelteAnchor(), applyPlaceholderSizingStyles(), averageRgb01(), bindEditBadgeProxy(), bufferToBase64(), buildCollapsible() (+130 more)

### Community 6 - "export.ts"
Cohesion: 0.08
Nodes (32): Architecture and attack surface, Confirmed findings, Defense in depth, Executive verdict (as reviewed, before fixes), F-04 — Unvalidated objects written straight to the database (mass assignment), F-06 — No security response headers or Content Security Policy, F-07 — Heavy unused runtime dependency with an allowed install script, F-08 — Stored URLs are rendered as links without a scheme check (+24 more)

### Community 7 - "importMaterials.ts"
Cohesion: 0.07
Nodes (45): Extracted, extractFromDocument(), ExtractResult, applyDoc(), onFile(), readText(), Row, changeListStatus() (+37 more)

### Community 8 - "supplierSource.ts"
Cohesion: 0.22
Nodes (12): checkedPublicUrl(), fetchPublic(), PublicResponse, readBounded(), ALLOWED_DOMAINS, checkedUrl(), decodeEntities(), fetchSupplierPage() (+4 more)

### Community 9 - "resumeSession"
Cohesion: 0.06
Nodes (82): applyParamDefaults(), applyParamValue(), applyPlaceholderDimensions(), applySavedParamValues(), applySavedSessionMeta(), buildParamsPanel(), clampVariantIndex(), clearSession() (+74 more)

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
Cohesion: 0.13
Nodes (28): EnrichSource, Group(), MaterialEditor(), MaterialEditorState, NOTE_COLOUR, same(), SOLVENTS, span() (+20 more)

### Community 35 - "Coding Standards"
Cohesion: 0.10
Nodes (20): Anti-Pattern 1, Anti-Pattern 2, Anti-Patterns to Avoid, Code Organization, Coding Standards, Common Patterns, Conclusion, Further Reading (+12 more)

### Community 36 - "Common Antipatterns"
Cohesion: 0.10
Nodes (20): Anti-Pattern 1, Anti-Pattern 2, Anti-Patterns to Avoid, Code Organization, Common Antipatterns, Common Patterns, Conclusion, Further Reading (+12 more)

### Community 37 - "connectSSE"
Cohesion: 0.08
Nodes (74): agentStatusText(), applyLiveBarPreference(), barPaletteForTheme(), beginNewLiveConfiguration(), brandMarkSvg(), buildSavingRow(), cancelEditing(), cancelEditingToPicking() (+66 more)

### Community 38 - "ref_node_assert"
Cohesion: 0.10
Nodes (10): Logs: CLI, Loki, and SDK pagination, Loki-compatible read API, react-dom, accord, formula, source(), memory, input (+2 more)

### Community 40 - "n1"
Cohesion: 0.21
Nodes (16): BalanceDonut(), BalanceFlask(), DEFAULT_CYCLE_COLORS, FormulaVisuals(), FRAGRANCE_FAMILY_PALETTE, getFamilyColor(), getSmoothPath(), Legend() (+8 more)

### Community 44 - "el"
Cohesion: 0.07
Nodes (57): actionLabel(), applyConfigureBarChrome(), bindConfigureCountPillTooltip(), bindConfigureInlineControlHover(), bindConfigureModifierPillHover(), buildConfigureActionControl(), buildConfigureCountControl(), buildConfigureRow() (+49 more)

### Community 45 - "Panel"
Cohesion: 0.11
Nodes (50): Task 5: Link an inspired oil to the Type formula that recreates it, F-02 — AI provider API keys stored in plaintext and sent to the browser, Ten highest-priority actions, dynamic, EvaluationsPage(), metadata, Dashboard(), dynamic (+42 more)

### Community 46 - "attachments.ts"
Cohesion: 0.15
Nodes (21): deleteAttachment(), getAttachmentDownloadUrl(), listAttachments(), uid(), uploadAttachment(), AttachmentItem, AttachmentPanel(), formatBytes() (+13 more)

### Community 47 - "Material review and redesign prompt"
Cohesion: 0.14
Nodes (13): 1) Current issue summary, 2) Proposed first-screen layout, 3) Four-question answer hierarchy, 4) Visual direction, 5) Copy guidance, 6) Recommended next iteration, Constraints, Final quality bar (+5 more)

### Community 48 - "formulaHealth.ts"
Cohesion: 0.18
Nodes (10): costNote(), ifraStatus(), Line, LINE_FLAG_LABEL, LineFlag, lineFlags(), materials(), nameKey() (+2 more)

### Community 49 - "Lakebase Postgres"
Cohesion: 0.07
Nodes (27): 1. Select the organization and project, 2. Get the connection string, 3. Pick the connection method and driver, 4. Set up the schema, Autoscaling, Branching, Choose CLI or MCP, Connection Pooling (+19 more)

### Community 50 - "Material detail redesign — wireframe only"
Cohesion: 0.15
Nodes (12): 1) Top summary band, 2) Four immediate-answer blocks, 3) Supporting content below, 4) Optional tabs or section anchors, Constraints, Design principles, Example micro-copy, Final quality bar (+4 more)

### Community 51 - "audit.native.md"
Cohesion: 0.12
Nodes (15): 1. Accessibility (VoiceOver / TalkBack), 2. Performance, 3. Appearance & Theming, 4. Platform Conformance (CRITICAL), 5. Adaptivity, Audit Health Score, Detailed Findings by Severity, Diagnostic Scan (+7 more)

### Community 52 - "db/index.ts"
Cohesion: 0.12
Nodes (15): { getDb }, { ingredients }, main(), drizzle-orm, createDb(), accords, formulas, ingredients (+7 more)

### Community 53 - "EvaluationsPanel.tsx"
Cohesion: 0.22
Nodes (13): deleteAccordEvaluationDirect(), deleteEvaluationDirect(), restoreAccordEvaluation(), restoreEvaluation(), dynamic, FormulaPage(), generateMetadata(), loadFormula (+5 more)

### Community 54 - "CompareClient.tsx"
Cohesion: 0.09
Nodes (31): Cards and Panels, After the plan, App Gaps Implementation Plan, Audit findings (the evidence), Global Constraints, Review Focus, Task 1: Hide the dev playground in production, Task 2: Error, loading and not-found pages (+23 more)

### Community 55 - "Neon Auth"
Cohesion: 0.18
Nodes (10): Availability, Functions and Data API, Managed setup, Neon Auth, Plugin support, Supabase Auth, Trusted domains, Verification (+2 more)

### Community 56 - "schema.ts"
Cohesion: 0.08
Nodes (34): run(), highlightMatch(), ImportMaterialPicker(), Need, Substitutes(), Count(), UsedIn(), Attachment (+26 more)

### Community 57 - "new-work.md"
Cohesion: 0.06
Nodes (26): Impeccable Documenter, Input Contract, Output Contract, Workflow, Comps, Directions, Operate, Comps (+18 more)

### Community 58 - "scheduleAcceptCleanup"
Cohesion: 0.23
Nodes (14): acceptedDomAlreadyClean(), clearHandledWrapperReloadStamp(), commitAcceptedVariantToDom(), deferredRecoverySuperseded(), ensureAcceptedDomClean(), findAcceptedRuntimeWrappers(), handledWrapperReloadKey(), reloadAfterMissingAcceptedDom() (+6 more)

### Community 59 - "graphify reference: extra exports and benchmark"
Cohesion: 0.22
Nodes (8): graphify reference: extra exports and benchmark, Step 6b - Wiki (only if --wiki flag), Step 7 - Neo4j export (only if --neo4j or --neo4j-push flag), Step 7a - FalkorDB export (only if --falkordb or --falkordb-push flag), Step 7b - SVG export (only if --svg flag), Step 7c - GraphML export (only if --graphml flag), Step 7d - MCP server (only if --mcp flag), Step 8 - Token reduction benchmark (only if total_words > 5000)

### Community 60 - "Semantic Vector Search"
Cohesion: 0.22
Nodes (9): Build the Index, Contents, Create the Extension, Prepare Embeddings, Query, Semantic Vector Search, Tune Search, Tune the Index (+1 more)

### Community 61 - "ui.tsx"
Cohesion: 0.12
Nodes (26): react, Error(), AccordMeta(), BulkEditMap, BulkEditPayload, BulkEditValue, DilutionCalculator(), downscale() (+18 more)

### Community 62 - "Full-Text Search with BM25 Ranking"
Cohesion: 0.20
Nodes (9): Full-Text Search with BM25 Ranking, Prepare and Index Text, Query and Interpret Scores, Set Parameters at Build Time or Per Query, Set the Candidate Limit, Use Prefilter Selectively, Adapt the Hybrid Search, Hybrid Search (+1 more)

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
Nodes (59): agentHasWorkInFlight(), armPageChatForTyping(), attachSteerFocusDebug(), attachSteerFocusGuard(), buildSteerProcessingDots(), buildSteerQueueHint(), clearSteerAwaitTimer(), clearSteerFocusRecoverTimer() (+51 more)

### Community 71 - "applyEditing"
Cohesion: 0.06
Nodes (43): addManualContextText(), applyEditing(), buildLocatorForLeaf(), canRestoreManualEditElement(), collectEditableTextRows(), visit(), collectManualContextPieces(), walk() (+35 more)

### Community 72 - "updatePendingCounter"
Cohesion: 0.18
Nodes (26): clearStoredManualApplyState(), fetchPendingCount(), handleManualEditActivity(), hidePendingApplyDock(), manualApplyLoadingText(), manualApplyStateKey(), manualEditEventForCurrentPage(), numberOrNull() (+18 more)

### Community 73 - "onlineLookup.ts"
Cohesion: 0.22
Nodes (18): descriptorsFrom(), familyFrom(), firstSentences(), getJson(), isValidCas(), lookupOnline(), NOTE_BY_FAMILY, ODOUR_WORDS (+10 more)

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
Cohesion: 0.07
Nodes (42): EMPTY_COUNTS, maxDuration, metadata, publicSans, redHatMono, RootLayout(), sourceSerif, viewport (+34 more)

### Community 93 - "materialSpec.ts"
Cohesion: 0.15
Nodes (19): text(), toDraft(), Allergen, ALLERGEN_KEYS, allergenForCas(), EMPTY_SPEC, EU_ALLERGENS, finite() (+11 more)

### Community 94 - "settings/page.tsx"
Cohesion: 0.11
Nodes (25): AccordsPage(), dynamic, metadata, dynamic, FormulasPage(), metadata, dynamic, IngredientsPage() (+17 more)

### Community 95 - "IngredientsClient.tsx"
Cohesion: 0.14
Nodes (22): BenchPrefsContext, useBenchPrefs(), getServerSnapshot(), getSnapshot, listeners, read(), subscribe(), toggleCompactRows() (+14 more)

### Community 96 - "animate.md"
Cohesion: 0.09
Nodes (20): Accessibility and control, Choose material by meaning, Find the job, Hover, Implement to the runtime, Set the motion thesis, Timing and easing, Verify (+12 more)

### Community 97 - "live.md"
Cohesion: 0.07
Nodes (27): Step 1: Parse the request, Step 2: Reuse the page, then start, Step 3: Generate, Step 4: Accept and close, Cleanup, Exit, Handle `accept`, Handle `discard` (+19 more)

### Community 98 - "phone-sheet.test.ts"
Cohesion: 0.20
Nodes (5): 2. Wrap the element, file(), CELLS, css, phone

### Community 99 - "actions/index.ts"
Cohesion: 0.10
Nodes (68): F-01 — No authentication or authorization on any page or Server Action, Remediation status (written 2026-10-08), addMaterialDilution(), adjustStock(), branchAccord(), branchFormula(), bulkConvertAccordsToFormulas(), bulkConvertFormulasToAccords() (+60 more)

### Community 100 - "queries.ts"
Cohesion: 0.07
Nodes (40): CompareAccordsPage(), dynamic, metadata, AccordPage(), dynamic, generateMetadata(), loadAccord, DeletedPage() (+32 more)

### Community 101 - "Responsive Design"
Cohesion: 0.08
Nodes (25): Assess Adaptation Challenge, Breakpoints: Content-Driven, Content Adaptation, Desktop Adaptation (Mobile → Desktop), Detect Input Method, Not Just Screen Size, Email Adaptation (Web → Email), Implement Adaptations, Layout Adaptation Patterns (+17 more)

### Community 103 - "impeccable/SKILL.md"
Cohesion: 0.09
Nodes (18): Apply at system scale, Audit before choosing, Choose a strategy, Contrast and perception, Live-mode signature params, Verify, Visitor mode, Craft (deprecated alias) (+10 more)

### Community 104 - "src-components-benchdashboard-tsx.md"
Cohesion: 0.33
Nodes (5): Constraints, Direction contract, Open decisions, Schemes (user decision, after the first build), Scope

### Community 105 - "enrich.ts"
Cohesion: 0.20
Nodes (12): @ai-sdk/openai, askModel(), EnrichResult, extractAndParseJson(), normalizeEnum(), Suggested, SuggestedMaterial, AICandidate (+4 more)

### Community 108 - "useMaterialEditor"
Cohesion: 0.67
Nodes (3): lookupMaterialOnline(), useMaterialEditor(), dirtyFields()

### Community 109 - "Design System: Atelier — Perfumery Bench"
Cohesion: 0.08
Nodes (25): Buttons, Colors, Components, Design System: Atelier — Perfumery Bench, Do:, Do's and Don'ts, Don't:, Elevation & Depth (+17 more)

### Community 110 - "layout.md"
Cohesion: 0.07
Nodes (27): Adaptation Strategies, Assess Adaptation Challenge, Implement & Verify, Orientation & foldables, Phone → Tablet (iPad / large screens), Platform → platform (iOS ↔ Android), Web → native (porting a website or web app), Android platform (+19 more)

### Community 111 - "onboard.md"
Cohesion: 0.09
Nodes (22): Assess Onboarding Needs, Context Over Ceremony, Contextual Help, Design Onboarding Experiences, Documentation & Help, Empty State Design, Feature Discovery & Adoption, Guided Tours & Walkthroughs (+14 more)

### Community 112 - "actOnAgentTarget"
Cohesion: 0.29
Nodes (17): actOnAgentTarget(), agentTargetBusyReason(), agentTargetOverlayGone(), agentTargetTaken(), claimAgentTarget(), claimAndActOnAgentTarget(), declineAgentTargetBusy(), declineAgentTargetUnresolvable() (+9 more)

### Community 113 - "Impeccable Asset Producer"
Cohesion: 0.10
Nodes (18): Core Rule, Decision Comps, Impeccable Asset Producer, Input Contract, Output Contract, Review handoff, The job, Act on the receipt (+10 more)

### Community 114 - "The Toolkit"
Cohesion: 0.10
Nodes (20): Animate complex properties, Assess What "Extraordinary" Means Here, For data-heavy interfaces, For functional UI, For performance-critical UI, For visual/marketing surfaces, Implement with Discipline, Interact with the device (+12 more)

### Community 115 - "typeset.md"
Cohesion: 0.22
Nodes (8): Apply, Line breaks, Live-mode signature params, Optical alignment, Set the system, Two isolated assessments, Verify, Visitor mode

### Community 116 - "modern-screenshot.umd.js"
Cohesion: 0.20
Nodes (19): be(), Ct(), Et(), ht(), It(), J(), L(), me() (+11 more)

### Community 117 - "Operate mode depth (and Read notes)"
Cohesion: 0.10
Nodes (17): Craft floor, Refuse, Verify, Constraints and failure modes, Flow, /impeccable hooks, Routing, Triage findings (+9 more)

### Community 118 - "createLiveBrowserDomHelpers"
Cohesion: 0.13
Nodes (19): createLiveBrowserDomHelpers(), activeElementDeep(), cloneWithoutChrome(), copyTextViaSelection(), cssId(), liveUiRoot(), makeFrozenAnchor(), own() (+11 more)

### Community 119 - "createLiveBrowserSessionState"
Cohesion: 0.19
Nodes (17): createLiveBrowserSessionState(), clearHandled(), clearScrollY(), clearSession(), isHandled(), loadSession(), markHandled(), nextCheckpointRevision() (+9 more)

### Community 120 - "New visual work"
Cohesion: 0.12
Nodes (17): 1. Decide what is already true, 2. Ask what will change the work, 3. Choose the right amount of invention, 4. Commit the world, 5. Record the decision, 6. Build with full commitment, 7. Inspect and finish, Both paths (+9 more)

### Community 121 - "handleGo"
Cohesion: 0.12
Nodes (27): beginEditPin(), buildAnnotationsForCapture(), buildInsertPlaceholderSnapshotFromDom(), buildPickedAnchorSnapshot(), buildPinElement(), cancelEditingPin(), clampPlaceholderSize(), finalizeEditingPin() (+19 more)

### Community 122 - "Generate Report"
Cohesion: 0.12
Nodes (15): 1. Accessibility (A11y), 2. Performance, 3. Theming, 4. Responsive Design, 5. Implementation Integrity (CRITICAL), Audit Health Score, Detailed Findings by Severity, Diagnostic Scan (+7 more)

### Community 123 - "Impeccable Finish Reviewer"
Cohesion: 0.13
Nodes (13): Checks, in order, Disposition, Impeccable Finish Reviewer, Input Contract, Output Contract, Verdict Pass, Checks, in order, Disposition (+5 more)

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

### Community 129 - "LibraryClient.tsx"
Cohesion: 0.11
Nodes (42): bulkDelete(), restoreItems(), AccordsClient(), BenchHero(), MARK, NOTE_LABEL, NOTE_TEXT, POSITIONS (+34 more)

### Community 130 - "Hardening Dimensions"
Cohesion: 0.17
Nodes (11): Accessibility Resilience, Assess Hardening Needs, Edge Cases & Boundary Conditions, Error Handling, Hardening Dimensions, Input Validation & Sanitization, Internationalization (i18n), Performance Resilience (+3 more)

### Community 131 - "k"
Cohesion: 0.26
Nodes (12): bt(), _e(), er(), fe(), Gt(), k(), Kt(), q() (+4 more)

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

### Community 139 - "qt"
Cohesion: 0.27
Nodes (10): de(), Ie(), Lt(), Mt(), oe(), Ot(), qt(), Re() (+2 more)

### Community 140 - "Common Cognitive Load Violations"
Cohesion: 0.22
Nodes (9): 1. The Wall of Options, 2. The Memory Bridge, 3. The Hidden Navigation, 4. The Jargon Barrier, 5. The Visual Noise Floor, 6. The Inconsistent Pattern, 7. The Multi-Task Demand, 8. The Context Switch (+1 more)

### Community 142 - "Shape"
Cohesion: 0.22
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
Cohesion: 0.40
Nodes (4): oilMatchesSearch(), batch, formula, oil

### Community 148 - "live-browser-ignores.js"
Cohesion: 0.52
Nodes (6): globToRegex(), matchesScope(), normalizeIgnoreRule(), normalizeIgnoreValue(), pageCandidates(), resolveDetectIgnores()

### Community 149 - "jt"
Cohesion: 0.29
Nodes (7): ae(), dt(), ft(), jt(), P(), v(), W()

### Community 150 - "u"
Cohesion: 0.33
Nodes (7): Ce(), s(), Ee(), l(), u(), Rt(), vt()

### Community 151 - "Impeccable Motion Reviewer"
Cohesion: 0.33
Nodes (5): Checks, in order, Impeccable Motion Reviewer, Input Contract, Output Contract, Verdict Pass

### Community 152 - "materialDraft.ts"
Cohesion: 0.20
Nodes (16): save(), SupplierOffer, DraftField, FIELD_SECTION, HARD, MaterialDraft, parseNum(), SectionKey (+8 more)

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

### Community 162 - "polish.md"
Cohesion: 0.33
Nodes (5): 1. Establish the system, 2. Gather the evidence, 3. Triage, 4. Polish the whole path, 5. Verify and finish

### Community 163 - "test-ai.js"
Cohesion: 0.33
Nodes (4): ai, @ai-sdk/google, { createGoogleGenerativeAI }, { generateText }

### Community 167 - "formulaMeta.ts"
Cohesion: 0.47
Nodes (3): formulaMetaPatch(), MetaPatch, text()

## Knowledge Gaps
- **1103 isolated node(s):** `FORMATS`, `IngredientLike`, `Additive`, `InspiredOilSettings`, `InspiredOil` (+1098 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 1267 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **32 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `live()` connect `benchCounts.ts` to `IngredientsClient.tsx`, `Panel`, `Command guidance`, `impeccable/SKILL.md`?**
  _High betweenness centrality (0.325) - this node is a cross-community bridge._
- **Why does `init()` connect `connectSSE` to `live.md`, `Init flow`, `live-browser.js`, `initPageChat`, `updatePendingCounter`, `resumeSession`, `Neon`, `impeccable/SKILL.md`, `layout.md`, `createLiveBrowserDomHelpers`, `handleGo`, `Command guidance`?**
  _High betweenness centrality (0.318) - this node is a cross-community bridge._
- **Why does `Commands` connect `impeccable/SKILL.md` to `benchCounts.ts`, `connectSSE`?**
  _High betweenness centrality (0.238) - this node is a cross-community bridge._
- **Are the 2 inferred relationships involving `requireSession()` (e.g. with `Global Constraints` and `Remediation status (written 2026-10-08)`) actually correct?**
  _`requireSession()` has 2 INFERRED edges - model-reasoned connections that need verification._
- **What connects `FORMATS`, `IngredientLike`, `Additive` to the rest of the system?**
  _1103 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `FormulaBench.tsx` be split into smaller, more focused modules?**
  _Cohesion score 0.10168350168350168 - nodes in this community are weakly interconnected._
- **Should `showToast` be split into smaller, more focused modules?**
  _Cohesion score 0.06901960784313725 - nodes in this community are weakly interconnected._