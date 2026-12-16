# Graph Report - perfumery-atelier  (2026-12-17)

## Corpus Check
- 322 files · ~336,707 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 11 file(s) not represented in the graph (top: (none) 6, .cmd 1, .mdc 1)

## Summary
- 3103 nodes · 7842 edges · 162 communities (134 shown, 28 thin omitted)
- Extraction: 98% EXTRACTED · 2% INFERRED · 0% AMBIGUOUS · INFERRED: 158 edges (avg confidence: 0.89)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `9acc8aad`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- FormulaBench.tsx
- resumeSession
- actions/feeds.ts
- ref_fs
- actions.ts
- live-browser.js
- export.ts
- parseFormula.ts
- enrich.ts
- mountSvelteComponentVariant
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
- onlineLookup.ts
- offline/page.tsx
- postcss.config.mjs
- sw.js
- el
- Button
- attachments.ts
- Material review and redesign prompt
- formulaHealth.ts
- Lakebase Postgres
- Material detail redesign — wireframe only
- settings/page.tsx
- db/index.ts
- materialSpec.ts
- ui.tsx
- Neon Auth
- schema.ts
- new-work.md
- deleted/page.tsx
- graphify reference: extra exports and benchmark
- Semantic Vector Search
- phone-sheet.test.ts
- Full-Text Search with BM25 Ranking
- Atelier — Perfumery Bench
- Feature Development Workflow
- Frontend Design
- Managing Lakebase Search with Drizzle
- Claimable Neon
- Frontend Design
- graphify reference: query, path, explain
- syncPageChatFocus
- applyEditing
- updatePendingCounter
- typeset.md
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
- importMaterials.ts
- queries.ts
- IngredientsClient.tsx
- colorize.md
- live.md
- SettingsClient.tsx
- actions/index.ts
- FormulaVisuals.tsx
- Responsive Design
- impeccable/SKILL.md
- src-components-benchdashboard-tsx.md
- extract.ts
- next.config.ts
- Extract Flow
- Design System: Atelier — Perfumery Bench
- animate.md
- onboard.md
- actOnAgentTarget
- Impeccable Asset Producer
- The Toolkit
- initGlobalBar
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
- Simplify the Design
- Hardening Dimensions
- k
- clarify.md
- Init flow
- Nielsen's 10 Heuristics
- quieter.md
- Product
- materialDraft.ts
- Cognitive Load Assessment
- qt
- Common Cognitive Load Violations
- iOS platform
- Shape
- Android platform
- Persona-Based Design Testing
- Impeccable Manual Edit Applier
- Impeccable Manual Edit Applier
- Generate Report
- live-browser-ignores.js
- jt
- u
- Impeccable Motion Reviewer
- Diagnostic Scan
- feeds/page.tsx
- test-ai.js
- scent-design.test.ts
- Impeccable Documenter
- Adaptation Strategies
- Logs: CLI, Loki, and SDK pagination
- formulaMeta.ts
- Command guidance
- inspired-oil-costing.ts

## God Nodes (most connected - your core abstractions)
1. `requireSession()` - 100 edges
2. `getDb()` - 95 edges
3. `react` - 58 edges
4. `Panel()` - 58 edges
5. `Button()` - 57 edges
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
- `Architecture and attack surface` --references--> `extractFromDocument()`  [INFERRED]
  SECURITY_REVIEW.md → src/app/actions/extract.ts
- `Scope` --references--> `BenchDashboard()`  [INFERRED]
  .impeccable/surfaces/src-components-benchdashboard-tsx.md → src/components/BenchDashboard.tsx
- `Hierarchy` --references--> `PageHeader()`  [INFERRED]
  DESIGN.md → src/components/ui.tsx

## Import Cycles
- None detected.

## Communities (162 total, 28 thin omitted)

### Community 0 - "FormulaBench.tsx"
Cohesion: 0.09
Nodes (49): react, AccordBench(), BATCH_PRESETS, DilutionPicker(), AttachmentItem, AttachmentPanel(), formatBytes(), getFileIcon() (+41 more)

### Community 1 - "resumeSession"
Cohesion: 0.07
Nodes (47): abandonForeignSession(), abandonSupersededGo(), applySavedSessionMeta(), captureAndEmit(), checkpointPayload(), clampVariantIndex(), clearHandled(), compileShader() (+39 more)

### Community 2 - "actions/feeds.ts"
Cohesion: 0.11
Nodes (27): fast-xml-parser, F-03 — Unrestricted server-side fetch in feeds (SSRF), F-05 — No rate limiting or size checks on paid AI and outbound operations, addFeed(), refreshAllFeeds(), refreshOne(), removeFeed(), removeFeedDirect() (+19 more)

### Community 3 - "ref_fs"
Cohesion: 0.05
Nodes (25): fs, code, fs, code, fs, code, fs, code (+17 more)

### Community 4 - "actions.ts"
Cohesion: 0.07
Nodes (73): blocked(), changePassword(), clientIp(), devSignIn(), Email, failures, field(), normalEmail() (+65 more)

### Community 5 - "live-browser.js"
Cohesion: 0.02
Nodes (162): absolutizeUrls(), addManualContextText(), applyGlobalBarLabelState(), applyPlaceholderSizingStyles(), averageRgb01(), bindEditBadgeProxy(), bufferToBase64(), buildCollapsible() (+154 more)

### Community 6 - "export.ts"
Cohesion: 0.08
Nodes (32): Architecture and attack surface, Confirmed findings, Defense in depth, Executive verdict (as reviewed, before fixes), F-04 — Unvalidated objects written straight to the database (mass assignment), F-06 — No security response headers or Content Security Policy, F-07 — Heavy unused runtime dependency with an allowed install script, F-08 — Stored URLs are rendered as links without a scheme check (+24 more)

### Community 7 - "parseFormula.ts"
Cohesion: 0.17
Nodes (19): applyDoc(), onFile(), readText(), Row, clean(), Confidence, damerauLevenshtein(), isNoise() (+11 more)

### Community 8 - "enrich.ts"
Cohesion: 0.13
Nodes (22): server-only, zod, askModel(), enrichMaterial(), EnrichResult, extractAndParseJson(), lookupMaterialOnline(), normalizeEnum() (+14 more)

### Community 9 - "mountSvelteComponentVariant"
Cohesion: 0.05
Nodes (68): acceptedDomAlreadyClean(), applyOriginalAttrsToSvelteAnchor(), applyParamDefaults(), applyParamValue(), applySavedParamValues(), buildParamsPanel(), clearHandledWrapperReloadStamp(), closedClipPath() (+60 more)

### Community 10 - "Neon"
Cohesion: 0.05
Nodes (35): Auth, 1. Install the Neon CLI, 2. Install the Neon MCP Server, 3. Install Neon Agent Skills, 4. Link Your Project and Get Started, Architecture: How to Use Neon, Backend Primitives, Bootstrap a New Project (+27 more)

### Community 11 - "package.json"
Cohesion: 0.08
Nodes (22): eslintConfig, name, private, version, @ai-sdk/openai, better-auth, dotenv-cli, drizzle-kit (+14 more)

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
Cohesion: 0.06
Nodes (49): @neondatabase/serverless, at, sql, TABLES, has(), sql, applyRestore(), BackupDownload (+41 more)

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
Cohesion: 0.16
Nodes (20): SuggestedMaterial, EnrichSource, Group(), MaterialEditor(), MaterialEditorState, NOTE_COLOUR, same(), SOLVENTS (+12 more)

### Community 35 - "Coding Standards"
Cohesion: 0.10
Nodes (20): Anti-Pattern 1, Anti-Pattern 2, Anti-Patterns to Avoid, Code Organization, Coding Standards, Common Patterns, Conclusion, Further Reading (+12 more)

### Community 36 - "Common Antipatterns"
Cohesion: 0.10
Nodes (20): Anti-Pattern 1, Anti-Pattern 2, Anti-Patterns to Avoid, Code Organization, Common Antipatterns, Common Patterns, Conclusion, Further Reading (+12 more)

### Community 37 - "connectSSE"
Cohesion: 0.09
Nodes (76): abortSvelteComponentInjection(), applyLiveBarPreference(), beginNewLiveConfiguration(), cancelEditing(), cancelEditingToPicking(), cancelInsertConfigure(), cleanup(), cleanupAcceptedSession() (+68 more)

### Community 38 - "ref_node_assert"
Cohesion: 0.10
Nodes (9): react-dom, accord, formula, memory, env, batch, formula, oil (+1 more)

### Community 40 - "onlineLookup.ts"
Cohesion: 0.22
Nodes (18): descriptorsFrom(), familyFrom(), firstSentences(), getJson(), isValidCas(), lookupOnline(), NOTE_BY_FAMILY, ODOUR_WORDS (+10 more)

### Community 44 - "el"
Cohesion: 0.08
Nodes (58): actionLabel(), applyConfigureBarChrome(), bindConfigureCountPillTooltip(), bindConfigureInlineControlHover(), bindConfigureModifierPillHover(), buildConfigureActionControl(), buildConfigureCountControl(), buildConfigureRow() (+50 more)

### Community 45 - "Button"
Cohesion: 0.14
Nodes (57): F-02 — AI provider API keys stored in plaintext and sent to the browser, Ten highest-priority actions, bulkDelete(), restoreItems(), EvaluationsPage(), AccordEditor(), AccordsClient(), day() (+49 more)

### Community 46 - "attachments.ts"
Cohesion: 0.20
Nodes (14): uid(), uploadAttachment(), attachments, ATTACHMENT_ACCEPT, AttachmentCheck, attachmentMime(), checkAttachment(), extensionOf() (+6 more)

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

### Community 51 - "settings/page.tsx"
Cohesion: 0.11
Nodes (27): dynamic, FormulasPage(), metadata, dynamic, IngredientsPage(), metadata, dynamic, InspiredOilsPage() (+19 more)

### Community 52 - "db/index.ts"
Cohesion: 0.11
Nodes (16): { getDb }, { ingredients }, main(), drizzle-orm, createDb(), accords, formulas, ingredients (+8 more)

### Community 53 - "materialSpec.ts"
Cohesion: 0.16
Nodes (18): text(), toDraft(), Allergen, ALLERGEN_KEYS, allergenForCas(), EMPTY_SPEC, EU_ALLERGENS, finite() (+10 more)

### Community 54 - "ui.tsx"
Cohesion: 0.08
Nodes (52): Cards and Panels, next, dynamic, metadata, Dashboard(), dynamic, UIPlayground(), ACTION (+44 more)

### Community 55 - "Neon Auth"
Cohesion: 0.18
Nodes (10): Availability, Functions and Data API, Managed setup, Neon Auth, Plugin support, Supabase Auth, Trusted domains, Verification (+2 more)

### Community 56 - "schema.ts"
Cohesion: 0.05
Nodes (52): AccordMeta(), downscale(), FormulaMeta(), chooseImage(), Target, highlightMatch(), ImportMaterialPicker(), DeleteItem() (+44 more)

### Community 57 - "new-work.md"
Cohesion: 0.06
Nodes (26): Impeccable Documenter, Input Contract, Output Contract, Workflow, Comps, Directions, Operate, Comps (+18 more)

### Community 58 - "deleted/page.tsx"
Cohesion: 0.20
Nodes (10): DeletedPage(), dynamic, metadata, listDeleted(), DeletedKind, DeletedRow, KIND_LABEL, lines() (+2 more)

### Community 59 - "graphify reference: extra exports and benchmark"
Cohesion: 0.22
Nodes (8): graphify reference: extra exports and benchmark, Step 6b - Wiki (only if --wiki flag), Step 7 - Neo4j export (only if --neo4j or --neo4j-push flag), Step 7a - FalkorDB export (only if --falkordb or --falkordb-push flag), Step 7b - SVG export (only if --svg flag), Step 7c - GraphML export (only if --graphml flag), Step 7d - MCP server (only if --mcp flag), Step 8 - Token reduction benchmark (only if total_words > 5000)

### Community 60 - "Semantic Vector Search"
Cohesion: 0.22
Nodes (9): Build the Index, Contents, Create the Extension, Prepare Embeddings, Query, Semantic Vector Search, Tune Search, Tune the Index (+1 more)

### Community 61 - "phone-sheet.test.ts"
Cohesion: 0.29
Nodes (5): 2. Wrap the element, file(), CELLS, css, phone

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

### Community 70 - "syncPageChatFocus"
Cohesion: 0.08
Nodes (51): armPageChatForTyping(), attachSteerFocusDebug(), attachSteerFocusGuard(), clearSteerAwaitTimer(), clearSteerFocusRecoverTimer(), collapsePageChat(), configureVoiceContext(), expandPageChat() (+43 more)

### Community 71 - "applyEditing"
Cohesion: 0.12
Nodes (24): applyEditing(), buildLocatorForLeaf(), collectEditableTextRows(), visit(), copyEditContainerContext(), copyEditLeafContext(), cssIdent(), documentRefForElement() (+16 more)

### Community 72 - "updatePendingCounter"
Cohesion: 0.16
Nodes (29): clearStoredManualApplyState(), dismissToast(), fetchPendingCount(), handleManualEditActivity(), hidePendingApplyDock(), manualApplyLoadingText(), manualApplyStateKey(), manualEditEventForCurrentPage() (+21 more)

### Community 73 - "typeset.md"
Cohesion: 0.22
Nodes (8): Apply, Line breaks, Live-mode signature params, Optical alignment, Set the system, Two isolated assessments, Verify, Visitor mode

### Community 74 - "shopping-tone.test.ts"
Cohesion: 0.47
Nodes (3): shoppingTone(), Tone, TONE_COLOUR

### Community 75 - "benchCounts.ts"
Cohesion: 0.20
Nodes (16): benchCounts(), Deletable, isBelowLevel(), isLowStock(), isOnHand(), levelOf(), live(), needsBuying() (+8 more)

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
Nodes (39): EMPTY_COUNTS, maxDuration, metadata, publicSans, redHatMono, RootLayout(), sourceSerif, viewport (+31 more)

### Community 93 - "importMaterials.ts"
Cohesion: 0.15
Nodes (18): changeListStatus(), onFile(), read(), debullet(), ExistingMaterial, FIELDS, HEADER_TO_FIELD, ImportReport (+10 more)

### Community 94 - "queries.ts"
Cohesion: 0.08
Nodes (36): AccordPage(), dynamic, generateMetadata(), loadAccord, AccordsPage(), dynamic, metadata, ComparePage() (+28 more)

### Community 95 - "IngredientsClient.tsx"
Cohesion: 0.11
Nodes (30): getServerSnapshot(), getSnapshot, listeners, read(), subscribe(), toggleCompactRows(), DilutionCalculator(), run() (+22 more)

### Community 96 - "colorize.md"
Cohesion: 0.25
Nodes (7): Apply at system scale, Audit before choosing, Choose a strategy, Contrast and perception, Live-mode signature params, Verify, Visitor mode

### Community 97 - "live.md"
Cohesion: 0.07
Nodes (27): Step 1: Parse the request, Step 2: Reuse the page, then start, Step 3: Generate, Step 4: Accept and close, Cleanup, Exit, Handle `accept`, Handle `discard` (+19 more)

### Community 98 - "SettingsClient.tsx"
Cohesion: 0.16
Nodes (15): signOut(), PYRAMID_OPTIONS, PyramidBadge(), PyramidGlyph(), pyramidOption, PyramidPicker(), BENCH_ROW_CHOICES, Field() (+7 more)

### Community 99 - "actions/index.ts"
Cohesion: 0.09
Nodes (76): F-01 — No authentication or authorization on any page or Server Action, Remediation status (written 2026-10-08), deleteAttachment(), getAttachmentDownloadUrl(), listAttachments(), addMaterialDilution(), adjustStock(), branchAccord() (+68 more)

### Community 100 - "FormulaVisuals.tsx"
Cohesion: 0.19
Nodes (12): BalanceFlask(), DEFAULT_CYCLE_COLORS, FRAGRANCE_FAMILY_PALETTE, getFamilyColor(), getSmoothPath(), Legend(), MARK, Position (+4 more)

### Community 101 - "Responsive Design"
Cohesion: 0.08
Nodes (25): Assess Adaptation Challenge, Breakpoints: Content-Driven, Content Adaptation, Desktop Adaptation (Mobile → Desktop), Detect Input Method, Not Just Screen Size, Email Adaptation (Web → Email), Implement Adaptations, Layout Adaptation Patterns (+17 more)

### Community 103 - "impeccable/SKILL.md"
Cohesion: 0.08
Nodes (19): Before you finish, Scope is sovereign, The amplification, The skeleton test, Why it reads flat, Craft (deprecated alias), Build for the emotional moment, Define one delight thesis (+11 more)

### Community 104 - "src-components-benchdashboard-tsx.md"
Cohesion: 0.33
Nodes (5): Constraints, Direction contract, Open decisions, Schemes (user decision, after the first build), Scope

### Community 105 - "extract.ts"
Cohesion: 0.33
Nodes (9): Extracted, extractFromDocument(), ExtractResult, AICandidate, getAIAgent(), getAIAgentModelName(), extractDilution(), extractInlineCas() (+1 more)

### Community 108 - "Extract Flow"
Cohesion: 0.25
Nodes (7): Extract Flow, Step 1: Discover the Design System, Step 2: Identify Patterns, Step 3: Plan Extraction, Step 4: Extract & Enrich, Step 5: Migrate, Step 6: Document

### Community 109 - "Design System: Atelier — Perfumery Bench"
Cohesion: 0.08
Nodes (25): Buttons, Colors, Components, Design System: Atelier — Perfumery Bench, Do:, Do's and Don'ts, Don't:, Elevation & Depth (+17 more)

### Community 110 - "animate.md"
Cohesion: 0.07
Nodes (24): Assess Adaptation Challenge, Implement & Verify, Accessibility and control, Choose material by meaning, Find the job, Hover, Implement to the runtime, Set the motion thesis (+16 more)

### Community 111 - "onboard.md"
Cohesion: 0.09
Nodes (22): Assess Onboarding Needs, Context Over Ceremony, Contextual Help, Design Onboarding Experiences, Documentation & Help, Empty State Design, Feature Discovery & Adoption, Guided Tours & Walkthroughs (+14 more)

### Community 112 - "actOnAgentTarget"
Cohesion: 0.26
Nodes (18): actOnAgentTarget(), agentTargetBusyReason(), agentTargetOverlayGone(), agentTargetTaken(), claimAgentTarget(), claimAndActOnAgentTarget(), declineAgentTargetBusy(), declineAgentTargetUnresolvable() (+10 more)

### Community 113 - "Impeccable Asset Producer"
Cohesion: 0.10
Nodes (18): Core Rule, Decision Comps, Impeccable Asset Producer, Input Contract, Output Contract, Review handoff, The job, Act on the receipt (+10 more)

### Community 114 - "The Toolkit"
Cohesion: 0.10
Nodes (20): Animate complex properties, Assess What "Extraordinary" Means Here, For data-heavy interfaces, For functional UI, For performance-critical UI, For visual/marketing surfaces, Implement with Discipline, Interact with the device (+12 more)

### Community 115 - "initGlobalBar"
Cohesion: 0.08
Nodes (42): /impeccable doctor, Monorepo notes, Opting out of the boot check, Step 1: Run the pass, Step 2: Act by severity, Step 3: Finding-specific rules, agentHasWorkInFlight(), agentStatusText() (+34 more)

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

### Community 121 - "onAnnotDown"
Cohesion: 0.18
Nodes (19): applyPlaceholderDimensions(), beginEditPin(), buildAnnotationsForCapture(), buildPinElement(), cancelEditingPin(), finalizeEditingPin(), initAnnotOverlay(), localCoords() (+11 more)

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

### Community 129 - "Simplify the Design"
Cohesion: 0.17
Nodes (11): Assess Current State, Code Simplification, Content Simplification, Document Removed Complexity, Information Architecture, Interaction Simplification, Layout Simplification, Plan Simplification (+3 more)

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

### Community 137 - "materialDraft.ts"
Cohesion: 0.16
Nodes (19): useMaterialEditor(), save(), SupplierOffer, dirtyFields(), DraftField, FIELD_SECTION, HARD, MaterialDraft (+11 more)

### Community 138 - "Cognitive Load Assessment"
Cohesion: 0.20
Nodes (9): Cognitive Load Assessment, Cognitive Load Checklist, Critique rubric, Extraneous Load: Bad Design, Germane Load: Learning Effort, Heuristics Scoring Guide, Intrinsic Load: The Task Itself, The Working Memory Rule (+1 more)

### Community 139 - "qt"
Cohesion: 0.27
Nodes (10): de(), Ie(), Lt(), Mt(), oe(), Ot(), qt(), Re() (+2 more)

### Community 140 - "Common Cognitive Load Violations"
Cohesion: 0.22
Nodes (9): 1. The Wall of Options, 2. The Memory Bridge, 3. The Hidden Navigation, 4. The Jargon Barrier, 5. The Visual Noise Floor, 6. The Inconsistent Pattern, 7. The Multi-Task Demand, 8. The Context Switch (+1 more)

### Community 141 - "iOS platform"
Cohesion: 0.22
Nodes (9): Color & materials, Components & controls, iOS platform, Layout & structure, Motion, The iOS slop test, Touch targets, Typography (+1 more)

### Community 142 - "Shape"
Cohesion: 0.22
Nodes (8): Cadence, Confirm and stop, Phase 1: Discovery interview, Phase 2: Resolve the design direction, Phase 3: Write the brief, Round 1: purpose, people, and outcome, Round 2: material, behavior, and boundaries, Shape

### Community 143 - "Android platform"
Cohesion: 0.25
Nodes (8): Android platform, Color & theming, Components & motion, Layout & structure, The Android slop test, Touch targets, Typography, Verifying the build

### Community 144 - "Persona-Based Design Testing"
Cohesion: 0.25
Nodes (8): 1. Impatient Power User: "Alex", 2. Confused First-Timer: "Jordan", 3. Accessibility-Dependent User: "Sam", 4. Deliberate Stress Tester: "Riley", 5. Distracted Mobile User: "Casey", Persona-Based Design Testing, Project-Specific Personas, Selecting Personas

### Community 145 - "Impeccable Manual Edit Applier"
Cohesion: 0.29
Nodes (6): Checks, Entry Atomicity, Impeccable Manual Edit Applier, Input Contract, Output Contract, Workflow

### Community 146 - "Impeccable Manual Edit Applier"
Cohesion: 0.29
Nodes (6): Checks, Entry Atomicity, Impeccable Manual Edit Applier, Input Contract, Output Contract, Workflow

### Community 147 - "Generate Report"
Cohesion: 0.29
Nodes (7): Audit Health Score, Detailed Findings by Severity, Executive Summary, Generate Report, Patterns & Systemic Issues, Platform Conformance Verdict, Positive Findings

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

### Community 152 - "Diagnostic Scan"
Cohesion: 0.33
Nodes (6): 1. Accessibility (VoiceOver / TalkBack), 2. Performance, 3. Appearance & Theming, 4. Platform Conformance (CRITICAL), 5. Adaptivity, Diagnostic Scan

### Community 153 - "feeds/page.tsx"
Cohesion: 0.50
Nodes (4): dynamic, FeedsPage(), metadata, listFeeds()

### Community 154 - "test-ai.js"
Cohesion: 0.33
Nodes (4): ai, @ai-sdk/google, { createGoogleGenerativeAI }, { generateText }

### Community 155 - "scent-design.test.ts"
Cohesion: 0.40
Nodes (3): pages, src, walk()

### Community 156 - "Impeccable Documenter"
Cohesion: 0.40
Nodes (4): Impeccable Documenter, Input Contract, Output Contract, Workflow

### Community 157 - "Adaptation Strategies"
Cohesion: 0.40
Nodes (5): Adaptation Strategies, Orientation & foldables, Phone → Tablet (iPad / large screens), Platform → platform (iOS ↔ Android), Web → native (porting a website or web app)

### Community 158 - "Logs: CLI, Loki, and SDK pagination"
Cohesion: 0.50
Nodes (3): Logs: CLI, Loki, and SDK pagination, Loki-compatible read API, source()

### Community 159 - "formulaMeta.ts"
Cohesion: 0.67
Nodes (3): formulaMetaPatch(), MetaPatch, text()

### Community 160 - "Command guidance"
Cohesion: 0.50
Nodes (3): Command guidance, No-argument routing: the context-aware menu, Workflow questions

## Knowledge Gaps
- **1097 isolated node(s):** `{ getDb }`, `{ ingredients }`, `eslintConfig`, `fs`, `fs` (+1092 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 1256 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **28 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `live()` connect `benchCounts.ts` to `Command guidance`, `initGlobalBar`, `Button`, `ui.tsx`?**
  _High betweenness centrality (0.318) - this node is a cross-community bridge._
- **Why does `init()` connect `initGlobalBar` to `Command guidance`, `live.md`, `resumeSession`, `live-browser.js`, `Init flow`, `syncPageChatFocus`, `connectSSE`, `updatePendingCounter`, `Neon`, `createLiveBrowserDomHelpers`, `onAnnotDown`?**
  _High betweenness centrality (0.309) - this node is a cross-community bridge._
- **Why does `Commands` connect `initGlobalBar` to `benchCounts.ts`, `impeccable/SKILL.md`?**
  _High betweenness centrality (0.240) - this node is a cross-community bridge._
- **What connects `{ getDb }`, `{ ingredients }`, `eslintConfig` to the rest of the system?**
  _1097 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `FormulaBench.tsx` be split into smaller, more focused modules?**
  _Cohesion score 0.09086918349429324 - nodes in this community are weakly interconnected._
- **Should `resumeSession` be split into smaller, more focused modules?**
  _Cohesion score 0.06802721088435375 - nodes in this community are weakly interconnected._
- **Should `actions/feeds.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.11397849462365592 - nodes in this community are weakly interconnected._