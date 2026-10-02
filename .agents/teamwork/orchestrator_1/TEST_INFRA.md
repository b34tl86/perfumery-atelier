# Test Infrastructure & Specification: Perfumery E2E & Functional Testing

## 1. Overview
This document defines the testing architecture, runner configurations, test directory structure, tier taxonomy, and execution commands for the **Perfumery UI Search Unification and Inspired Oils Enhancements** (Requirements R1, R2, R3, R4).

---

## 2. Test Frameworks & Execution Environment

The project employs a dual-mode test runner architecture:

1. **High-Speed Deterministic Test Runner (`tsx --test`)**:
   - **Engine**: Node.js native test runner (`node:test`) executed via TypeScript execute (`tsx --test`).
   - **Target**: `tests/e2e-search-oils.test.ts`.
   - **Scope**: Requirements R1–R4 covering Tiers 1–4, testing interface contracts, calculation invariants, non-destructive filtering logic, bulk delete operations, dosage presets, component token compliance, and edge/boundary conditions.
   - **Dependencies**: Zero external server dependencies; executes headless in < 1 second.
   - **Command**:
     ```bash
     npx tsx --test tests/e2e-search-oils.test.ts
     ```

2. **End-to-End Browser Test Runner (`@playwright/test`)**:
   - **Engine**: Playwright v1.63 with Chromium engine (`playwright.config.ts`).
   - **Target**: `tests/e2e-search-oils.spec.ts` and `tests/visual.spec.ts`.
   - **Scope**: Full interactive browser automation across real Next.js DOM trees (keyboard focus, Escape key clearing, checkbox clicks with event bubbling, modal transitions).
   - **Command**:
     ```bash
     npx playwright test tests/e2e-search-oils.spec.ts
     ```

---

## 3. Test Suite Directory Layout

```
Perfumery/
├── tests/
│   ├── e2e-search-oils.test.ts        # Comprehensive 4-tier executable test suite (node:test + tsx)
│   ├── e2e-search-oils.spec.ts        # Playwright browser E2E test suite
│   ├── visual.spec.ts                 # Visual snapshot regression tests
│   └── visual.spec.ts-snapshots/      # Baseline visual snapshot assets
├── playwright.config.ts               # Playwright configuration (Chromium, baseURL http://localhost:3000)
├── TEST_INFRA.md                      # Test infrastructure architecture (this file)
└── TEST_READY.md                      # Test readiness declaration and execution results
```

---

## 4. Test Tier Architecture

### Tier 1: Feature Coverage (>=5 test cases per feature)
- **R1: Unified Search Component (`SearchInput`)**:
  1. Renders magnifying glass search icon (`<svg>` with circle and line).
  2. Renders clear button (`×`) when input value is non-empty.
  3. Clear button click clears value and triggers `onClear` / `onChange`.
  4. Pressing `Escape` key clears value and prevents propagation.
  5. Neutralizes global input styles with dark mode IDE tokens (`border-ink-700 bg-ink-950 px-2.5 py-1 text-xs text-bright focus-within:border-jade`).
  6. Verified usage in >= 8 target component files.
- **R2: Bench & Shopping Search Integrations**:
  1. `FormulaBench`: Local search filters displayed component rows matching ingredient/accord name, CAS, family, note, or comment.
  2. `FormulaBench`: Calculation invariant — `totalParts`, line percentage `pct`, weigh grams `g`, and batch mass scaling are computed over the full formula, NEVER over filtered rows.
  3. `FormulaBench`: Mutation invariant — editing parts, dilution, or removing a row in filtered view mutates the original index in `components`.
  4. `AccordBench`: Local search filters displayed lines without mutating accord or recalculating normalizations.
  5. `ShoppingClient`: Main view shortfall filtering matches material name, CAS, supplier, olfactive family, and requirement reasons.
- **R3: Inspired Oils Bulk Delete**:
  1. Table header renders "Select All" checkbox.
  2. Clicking "Select All" toggles all visible/filtered oils in selection set.
  3. Row checkbox click stops event propagation (`e.stopPropagation()`) so Costing Dashboard modal is not triggered.
  4. Icon-based bulk delete button (trash icon) appears in the toolbar when `selected.size > 0`.
  5. Bulk delete invocation deletes selected records via database action (`deleteInspiredOils` or `bulkDelete`) and resets selection.
- **R4: Inspired Oils Fixatives & Layout**:
  1. Costing Dashboard modal renders Search Additive input.
  2. Search Additive input visually sits ABOVE the quick-add fixatives list in DOM hierarchy.
  3. Quick-select button for "Iso E Super" automatically sets dose input to `1` (1%).
  4. Quick-select button for "Fixateur 505" automatically sets dose input to `1` (1%).
  5. Quick-select sets `selectedAdditiveId` and clears additive search query.

### Tier 2: Boundary & Corner Cases (>=5 test cases per feature)
- **R1 Boundary**:
  1. Empty search string (`""`) handles rendering gracefully without clear button.
  2. Whitespace-only string (`"   "`) does not throw errors and trims appropriately.
  3. Special regex characters (`[`, `(`, `*`, `+`, `?`, `\`, `^`, `$`) do not trigger regex syntax errors.
  4. Case-insensitivity preserves uppercase, lowercase, and mixed-case search inputs.
  5. Long search strings (200+ characters) render and clear smoothly.
- **R2 Boundary**:
  1. Search matching zero results renders an informative empty state message without breaking table structure.
  2. Search with single-component formula and zero-parts formula handles calculations without division-by-zero (`NaN`).
  3. `normaliseTo` and `normaliseAround` preserve true proportions of all formula lines even when filtered.
  4. Rapid query alternation (typing and deleting) maintains component array order and indexing.
  5. Filtering by exact CAS with hyphens (`"54464-57-2"`) correctly matches target material.
- **R3 Boundary**:
  1. "Select All" with empty table (0 items) is disabled or handles cleanly.
  2. "Select All" with 1 item present toggles that single item.
  3. Indeterminate state: unchecking one item when all are selected sets checkbox `indeterminate = true`.
  4. Bulk delete with 1 item vs all items executes correctly.
  5. Selection when search filter is active operates exclusively on visible filtered items.
- **R4 Boundary**:
  1. Existing dose override: if user has typed a dose (e.g. `2.5`), clicking "Iso E Super" overrides dose to `1`.
  2. Fixative name case-insensitivity: matches "iso e super", "ISO E SUPER", "Fixateur 505", "fixateur 505".
  3. Custom fixatives setting with whitespace and empty tokens handles parsing safely.
  4. Additive search dropdown shows "No materials found" when query matches no materials.
  5. Decimal dose handling and bounds validation.

### Tier 3: Cross-Feature Combinations (Pairwise)
1. **Search + Select All + Bulk Delete**: Searching inspired oils table, selecting all visible filtered rows, and executing bulk delete removes only the filtered items while leaving non-matching oils intact.
2. **Filter + Edit Row + Clear Filter**: Filtering FormulaBench components, changing parts of a visible row, and clearing search confirms that non-filtered rows were untouched and the edited row has the updated parts value.
3. **Shopping Shortfall Filter + Supplier Filter**: Applying both text search and supplier status pills in ShoppingClient correctly computes the intersection of criteria.
4. **Fixative Preset + Additive Search Transition**: Clicking "Iso E Super" (auto-dosing 1%), then switching to custom additive search, verifies that selection and dose state remain synchronized.
5. **AccordBench Filter + Normalization**: Filtering accord lines and executing `normaliseTo(100)` correctly normalizes the entire accord to 100 parts, not just the visible items.

### Tier 4: Real-World Scenarios
1. **Full Formulation Workflow**: Loading a multi-ingredient perfume formula in FormulaBench, searching for specific aroma chemicals, adjusting dosage, and confirming that totalParts, relative percentages, and scaled batch weight remain 100% accurate.
2. **Catalog Cleanup & Deletion Workflow**: Navigating to Inspired Oils catalog, searching by supplier, checking all matching results with Select All, triggering bulk delete, and verifying DB deletion.
3. **Costing Dashboard Fixative Dosing Workflow**: Opening Costing Dashboard for an inspired oil, inspecting the additive selector layout (search above fixatives), clicking "Fixateur 505", confirming the 1% preset, and adding to the formulation.
4. **Purchasing Replenishment Workflow**: Opening Shopping List, searching for a specific shortage by CAS and material name, verifying accurate shortfall and order calculation.

---

## 5. Verification Commands

Run unit & contract tests:
```bash
npx tsx --test tests/e2e-search-oils.test.ts
```

Run TypeScript compilation check:
```bash
npx tsc --noEmit
```

Run Playwright browser tests (with dev server on http://localhost:3000):
```bash
npx playwright test tests/e2e-search-oils.spec.ts
```
