# Dispatch for teamwork_preview_test_writer_1 (E2E Testing Track)

## Objective
Design and implement a comprehensive, requirement-driven, opaque-box E2E test suite for the Perfumery UI Search Unification and Inspired Oils Enhancements, following the 4-tier methodology.

## Input Files
- `/Users/techadmin/Documents/Perfumery/.agents/teamwork/ORIGINAL_REQUEST.md` (Read this first)
- `/Users/techadmin/Documents/Perfumery/.agents/teamwork/orchestrator_1/PROJECT.md`

## Methodology & Tiers
1. **Tier 1: Feature Coverage (>=5 per feature)**
   - R1: Unified Search Component in `ui.tsx` (renders icon, clear button, dark mode IDE style, triggers onChange, clears on Escape/click).
   - R1: Global SearchInput usage across >= 8 components (`LibraryClient`, `ShoppingClient`, `DashboardSearch`, `ComponentPicker`, `ImportMaterialPicker`, `SettingsClient`, `FormulasClient`, `IngredientsClient`, `InspiredOilsClient`).
   - R2: FormulaBench local search component filtering without mutating formula or recalculating `totalParts`.
   - R2: AccordBench local search component filtering without mutating accord or recalculating normalizations.
   - R2: ShoppingClient main view shortfall filtering across material, CAS, supplier, family, reason.
   - R3: Inspired Oils "Select All" checkbox in table header, row checkboxes with stopPropagation.
   - R3: Inspired Oils icon-based bulk delete action removing selected records from database.
   - R4: Inspired Oils Costing Dashboard modal search input visually sitting ABOVE quick-add fixatives.
   - R4: "Iso E Super" and "Fixateur 505" quick-select buttons auto-populating dose to 1%.

2. **Tier 2: Boundary & Corner Cases (>=5 per feature)**
   - Empty search queries, whitespace only, special regex characters in search (`[`, `(`, `*`, `+`).
   - Case-insensitivity (e.g. "ISO E SUPER", "iso e super", "Iso E Super").
   - Filter matching zero results (rendering clean empty state message without crashing or breaking table structure).
   - "Select All" with 0 items, 1 item, all items, indeterminate state when toggling one item.
   - Rapid clearing and retyping.

3. **Tier 3: Cross-Feature Combinations (Pairwise)**
   - Searching then selecting all visible items then deleting.
   - Searching components in FormulaBench, modifying dose of a filtered row, ensuring other rows remain intact.
   - Quick-selecting fixative at 1%, then typing custom search additive.

4. **Tier 4: Real-World Scenarios**
   - End-to-end workflow: open formula, search for component, verify normalization percentages; navigate to inspired oils, select multiple oils, perform bulk delete; open costing dashboard, verify search position and 1% dose preset.

## Deliverables
1. Write `/Users/techadmin/Documents/Perfumery/.agents/teamwork/orchestrator_1/TEST_INFRA.md` (and copy to project root `/Users/techadmin/Documents/Perfumery/TEST_INFRA.md`).
2. Write executable test suite in `tests/` or standalone test scripts (e.g. `tests/e2e-search-oils.test.ts` or runnable via `npm test` / node / playwright).
3. Verify tests can be executed.
4. When test suite is ready, publish `/Users/techadmin/Documents/Perfumery/.agents/teamwork/orchestrator_1/TEST_READY.md` (and copy to project root `/Users/techadmin/Documents/Perfumery/TEST_READY.md`).
5. Write your handoff report to `/Users/techadmin/Documents/Perfumery/.agents/teamwork/teamwork_preview_test_writer_1/handoff.md`.


## 2026-10-02T06:06:47Z
Sender: 429bc37e-5348-4733-ab34-31acbe7fb91b
Content:
You are teamwork_preview_test_writer_1 leading the E2E Testing Track.
Your working directory is: /Users/techadmin/Documents/Perfumery/.agents/teamwork/teamwork_preview_test_writer_1
Read /Users/techadmin/Documents/Perfumery/.agents/teamwork/ORIGINAL_REQUEST.md, /Users/techadmin/Documents/Perfumery/.agents/teamwork/orchestrator_1/PROJECT.md, and /Users/techadmin/Documents/Perfumery/.agents/teamwork/teamwork_preview_test_writer_1/DISPATCH.md.

Design and create a comprehensive, requirement-driven, opaque-box E2E test suite covering Tiers 1-4 across all features (R1, R2, R3, R4) and acceptance criteria:
- Tier 1: Feature Coverage (>=5 per feature)
- Tier 2: Boundary & Corner Cases (>=5 per feature)
- Tier 3: Cross-Feature Combinations (pairwise)
- Tier 4: Real-World Scenarios

Deliverables:
1. Create TEST_INFRA.md in /Users/techadmin/Documents/Perfumery/.agents/teamwork/orchestrator_1/TEST_INFRA.md and copy to project root /Users/techadmin/Documents/Perfumery/TEST_INFRA.md.
2. Implement executable tests in tests/ (e.g. tests/e2e-search-oils.test.ts or Playwright tests).
3. Verify tests can be executed.
4. Publish TEST_READY.md in /Users/techadmin/Documents/Perfumery/.agents/teamwork/orchestrator_1/TEST_READY.md and copy to project root /Users/techadmin/Documents/Perfumery/TEST_READY.md.
5. Write handoff report to /Users/techadmin/Documents/Perfumery/.agents/teamwork/teamwork_preview_test_writer_1/handoff.md.

Update your progress.md regularly. When finished, notify the orchestrator with send_message.
