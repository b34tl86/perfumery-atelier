# Graph Report - Perfumery  (2026-10-05)

## Corpus Check
- cluster-only mode — file stats not available

## Summary
- 907 nodes · 2842 edges · 44 communities (32 shown, 12 thin omitted)
- Extraction: 100% EXTRACTED · 0% INFERRED · 0% AMBIGUOUS · INFERRED: 10 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `687a8270`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- Community 0
- Community 1
- Community 2
- Community 3
- Community 4
- Community 5
- Community 6
- Community 7
- Community 8
- Community 9
- Community 10
- Community 11
- Community 12
- Community 13
- Community 14
- Community 15
- Community 16
- Community 17
- Community 18
- Community 19
- Community 20
- Community 21
- Community 22
- Community 23
- Community 24
- Community 25
- Community 26
- Community 27
- Community 28
- Community 29
- Community 30
- Community 31
- Community 32
- Community 33
- Community 34
- Community 35
- Community 36
- Community 37
- Community 38
- Community 39
- Community 40
- Community 41
- Community 42
- Community 43

## God Nodes (most connected - your core abstractions)
1. `getDb()` - 58 edges
2. `Button()` - 51 edges
3. `Panel()` - 50 edges
4. `labelize()` - 47 edges
5. `react` - 44 edges
6. `Th()` - 40 edges
7. `Empty()` - 39 edges
8. `TableWrap()` - 39 edges
9. `Td()` - 39 edges
10. `FormulaBench()` - 38 edges

## Surprising Connections (you probably didn't know these)
- `Need` --references--> `Ingredient`  [EXTRACTED]
  src/components/ShoppingClient.tsx → src/db/schema.ts
- `issuesFor()` --calls--> `toDraft()`  [EXTRACTED]
  tests/material-draft.test.ts → src/lib/materialDraft.ts
- `issuesFor()` --calls--> `validate()`  [EXTRACTED]
  tests/material-draft.test.ts → src/lib/materialDraft.ts
- `LibraryItem` --references--> `Component`  [EXTRACTED]
  src/components/LibraryClient.tsx → src/db/schema.ts
- `WhereUsed` --calls--> `getDb()`  [EXTRACTED]
  src/db/queries.ts → src/db/index.ts

## Import Cycles
- None detected.

## Communities (44 total, 12 thin omitted)

### Community 0 - "Community 0"
Cohesion: 0.09
Nodes (92): nextConfig, next, bulkDelete(), dynamic, EvaluationsPage(), metadata, Dashboard(), dynamic (+84 more)

### Community 1 - "Community 1"
Cohesion: 0.05
Nodes (82): deleteIngredient(), lookupWhereUsed(), EnrichSource, Group(), MaterialEditor(), MaterialEditorState, NOTE_COLOUR, same() (+74 more)

### Community 2 - "Community 2"
Cohesion: 0.14
Nodes (40): adjustStock(), branchAccord(), branchFormula(), bulkEditIngredients(), clearRateOverride(), compoundDilution(), createQuickIngredient(), deleteAccord() (+32 more)

### Community 3 - "Community 3"
Cohesion: 0.05
Nodes (25): fs, code, fs, code, fs, code, fs, code (+17 more)

### Community 4 - "Community 4"
Cohesion: 0.10
Nodes (33): ai, @ai-sdk/google, @ai-sdk/openai, askModel(), enrichMaterial(), EnrichResult, extractAndParseJson(), lookupMaterialOnline() (+25 more)

### Community 5 - "Community 5"
Cohesion: 0.10
Nodes (29): dmMono, dmSans, EMPTY_COUNTS, maxDuration, metadata, RootLayout(), viewport, CommandPalette() (+21 more)

### Community 6 - "Community 6"
Cohesion: 0.10
Nodes (25): react-dom, run(), FORMATS, ExportFormat, Need, nextActionId(), OrderListModal(), ShoppingClient() (+17 more)

### Community 7 - "Community 7"
Cohesion: 0.12
Nodes (32): zod, Extracted, extractFromDocument(), ExtractResult, ImportClient(), applyDoc(), onFile(), readText() (+24 more)

### Community 8 - "Community 8"
Cohesion: 0.10
Nodes (26): AccordsPage(), dynamic, metadata, dynamic, FormulasPage(), metadata, dynamic, ImportPage() (+18 more)

### Community 9 - "Community 9"
Cohesion: 0.14
Nodes (21): drizzle-orm, createDb(), DEFAULT_SETTINGS, FeedItemRow, accords, Batch, batches, evaluations (+13 more)

### Community 10 - "Community 10"
Cohesion: 0.19
Nodes (20): addMaterialDilution(), bulkEnrichIngredient(), AccordBench(), BATCH_PRESETS, DilutionPicker(), BulkEditModal(), getCostQtyServerSnapshot(), getCostQtySnapshot (+12 more)

### Community 11 - "Community 11"
Cohesion: 0.08
Nodes (21): allowScripts, omniroute@3.8.50, name, private, version, better-auth, dotenv-cli, drizzle-kit (+13 more)

### Community 12 - "Community 12"
Cohesion: 0.16
Nodes (19): BalanceDonut(), createParticles(), DEFAULT_CYCLE_COLORS, FormulaVisuals(), FRAGRANCE_FAMILY_PALETTE, getFamilyColor(), getSmoothPath(), Legend() (+11 more)

### Community 13 - "Community 13"
Cohesion: 0.15
Nodes (18): changeListStatus(), onFile(), read(), debullet(), ExistingMaterial, FIELDS, HEADER_TO_FIELD, ImportReport (+10 more)

### Community 14 - "Community 14"
Cohesion: 0.18
Nodes (15): addFeed(), refreshAllFeeds(), refreshOne(), removeFeed(), toggleFeed(), submit(), FetchedFeed, fetchFeed() (+7 more)

### Community 15 - "Community 15"
Cohesion: 0.11
Nodes (18): compilerOptions, allowJs, esModuleInterop, incremental, isolatedModules, jsx, lib, module (+10 more)

### Community 17 - "Community 17"
Cohesion: 0.11
Nodes (18): dependencies, ai, @ai-sdk/google, @ai-sdk/openai, better-auth, drizzle-orm, fast-xml-parser, @neon/config (+10 more)

### Community 18 - "Community 18"
Cohesion: 0.21
Nodes (10): react, DilutionCalculator(), run(), DonutSlice, base, Icon(), Modal(), Substitutes() (+2 more)

### Community 19 - "Community 19"
Cohesion: 0.17
Nodes (14): Component, Ingredient, ArcPoint, BatchCosting, DiffRow, DiffStatus, EMPTY_PYRAMID, expand() (+6 more)

### Community 21 - "Community 21"
Cohesion: 0.14
Nodes (14): devDependencies, dotenv-cli, drizzle-kit, eslint, eslint-config-next, @playwright/test, puppeteer-core, tailwindcss (+6 more)

### Community 22 - "Community 22"
Cohesion: 0.22
Nodes (12): recharts, BalanceFlask(), CompactTooltip(), CompactTooltipProps, TooltipItem, WAVE_COLOURS, WaveChart(), WaveChartCompact() (+4 more)

### Community 23 - "Community 23"
Cohesion: 0.21
Nodes (10): ComparePage(), dynamic, metadata, dynamic, FormulaPage(), downscale(), FormulaMeta(), chooseImage() (+2 more)

### Community 24 - "Community 24"
Cohesion: 0.27
Nodes (10): dynamic, metadata, fxRates, BASE, ConversionResult, CURRENCIES, CurrencyCode, FALLBACK_RATES (+2 more)

### Community 28 - "Community 28"
Cohesion: 0.30
Nodes (9): AccordPage(), dynamic, AccordMeta(), DataSection(), Info(), InfoGrid(), Unset(), getAccord() (+1 more)

### Community 29 - "Community 29"
Cohesion: 0.26
Nodes (9): BulkEditMap, BulkEditPayload, BulkEditValue, FAMILIES, NOTES, STATUSES, SUBSTRATES, TYPES (+1 more)

### Community 30 - "Community 30"
Cohesion: 0.17
Nodes (11): Accord, Batch, Component, Evaluation, Formula, FormulaStatus, Ingredient, IngredientType (+3 more)

### Community 33 - "Community 33"
Cohesion: 0.20
Nodes (10): scripts, build, check:layout, db:generate, db:push, db:seed, db:studio, dev (+2 more)

### Community 34 - "Community 34"
Cohesion: 0.32
Nodes (6): @neondatabase/serverless, has(), sql, { neon }, run(), sql

### Community 35 - "Community 35"
Cohesion: 0.40
Nodes (4): Choice, ComponentPicker(), add(), reset()

### Community 36 - "Community 36"
Cohesion: 0.50
Nodes (4): dynamic, FeedsPage(), metadata, listFeeds()

### Community 37 - "Community 37"
Cohesion: 0.50
Nodes (4): dynamic, metadata, ProductionPage(), listBatches()

### Community 38 - "Community 38"
Cohesion: 0.50
Nodes (3): eslintConfig, eslint, eslint-config-next

## Knowledge Gaps
- **254 isolated node(s):** `Segment`, `SortKey`, `Additive`, `IngredientLike`, `InspiredOil` (+249 more)
  These have ≤1 connection - possible missing edges. (Counts symbols only; 325 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **12 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `react` connect `Community 18` to `Community 0`, `Community 1`, `Community 35`, `Community 5`, `Community 6`, `Community 7`, `Community 10`, `Community 11`, `Community 12`, `Community 22`, `Community 23`, `Community 28`, `Community 29`?**
  _High betweenness centrality (0.109) - this node is a cross-community bridge._
- **What connects `Segment`, `SortKey`, `Additive` to the rest of the system?**
  _254 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `Community 0` be split into smaller, more focused modules?**
  _Cohesion score 0.08687258687258688 - nodes in this community are weakly interconnected._
- **Why does `next` connect `Community 0` to `Community 1`, `Community 2`, `Community 5`, `Community 6`, `Community 7`, `Community 11`, `Community 14`, `Community 18`, `Community 23`, `Community 28`?**
  _High betweenness centrality (0.054) - this node is a cross-community bridge._
- **Should `Community 1` be split into smaller, more focused modules?**
  _Cohesion score 0.05218365061590145 - nodes in this community are weakly interconnected._
- **Why does `dependencies` connect `Community 17` to `Community 11`?**
  _High betweenness centrality (0.030) - this node is a cross-community bridge._
- **Should `Community 2` be split into smaller, more focused modules?**
  _Cohesion score 0.1406423034330011 - nodes in this community are weakly interconnected._