# BRIEFING — 2026-10-02T06:05:00Z

## Mission
Investigate project architecture, build/test setups, UI component design patterns in `ui.tsx`, existing search inputs across the codebase, candidate integration files to reach >= 8 files for `<SearchInput>`, and determine the exact component specification for `<SearchInput>`.

## 🔒 My Identity
- Archetype: explorer
- Roles: survey, synthesis, architectural analysis
- Working directory: /Users/techadmin/Documents/Perfumery/.agents/teamwork/teamwork_preview_explorer_survey_1
- Original parent: 429bc37e-5348-4733-ab34-31acbe7fb91b
- Milestone: Search Unification & Architecture Survey

## 🔒 Key Constraints
- Read-only investigation — do NOT implement
- Do NOT modify source code files outside of own directory
- Must investigate package.json, test runners, build scripts, linter, TypeScript configs
- Must inspect src/components/ui.tsx and all search inputs across codebase
- Target >= 8 files for SearchInput unification

## Current Parent
- Conversation ID: 429bc37e-5348-4733-ab34-31acbe7fb91b
- Updated: not yet

## Investigation State
- **Explored paths**:
  - `package.json`, `tsconfig.json`, `eslint.config.mjs`, `playwright.config.ts`, `scripts/check-layout.mjs`
  - `src/app/globals.css`, `src/components/ui.tsx`
  - Existing search inputs: `LibraryClient.tsx`, `ShoppingClient.tsx`, `DashboardSearch.tsx`, `ComponentPicker.tsx`, `ImportMaterialPicker.tsx`, `SettingsClient.tsx`, `InspiredOilsClient.tsx`, `FormulasClient.tsx`, `IngredientsClient.tsx`, `CommandPalette.tsx`
  - Target integration files: `FormulaBench.tsx`, `AccordBench.tsx`, `ShoppingClient.tsx` main view
  - Server actions: `src/app/actions/index.ts`
- **Key findings**:
  - Build succeeds in ~4.5s (`npm run build`). `tsc --noEmit` succeeds with 0 errors. ESLint has 1 pre-existing error in `FormulaVisuals.tsx:169` (`prefer-const`).
  - Total of 11 files identified for `<SearchInput>` unification (surpassing >= 8 requirement).
  - Global `input` styles in `globals.css` set fixed background, border, and padding which must be overridden on `<input>` inside `<SearchInput>`.
  - In `InspiredOilsClient.tsx`, bulk delete requires checkbox state and extending server action (`bulkDelete` or new `bulkDeleteInspiredOils`).
  - In `CostingDashboard` (`InspiredOilsClient.tsx`), quick select buttons for "Iso E Super" and "Fixateur 505" must set dose to `1`.
  - In `FormulaBench.tsx` and `AccordBench.tsx`, filtering lines by search query must preserve whole-formula normalizations (`totalParts`, `pct`, `weigh`, `cost`).
- **Unexplored areas**: None. All survey questions answered.

## Key Decisions Made
- Fully specified `<SearchInput>` API and dark mode IDE aesthetic token mapping.
- Documented precise replacement strategies for all 11 target files.

## Artifact Index
- DISPATCH.md — dispatch log
- BRIEFING.md — working memory
- progress.md — liveness tracker
- handoff.md — comprehensive survey report
