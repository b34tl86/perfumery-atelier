# Test Infrastructure & Specification: Perfumery E2E & Functional Testing

## 1. Overview & Architecture

This document defines the testing architecture, runner configurations, directory layout, tier taxonomy, forensic integrity invariants, and milestone progression lifecycle for the **Perfumery UI Search Unification and Inspired Oils Enhancements** (Requirements R1, R2, R3, R4).

The test suite employs a dual-runner architecture designed for fast feedback, high determinism, and full browser automation:

1. **High-Speed Deterministic Test Runner (`node:test` via `tsx --test`)**:
   - **Target**: `tests/e2e-search-oils.test.ts` and `tests/m1-challenger-deep.test.ts`.
   - **Role**: Unit tests, contract verification, styling token compliance, calculation invariance, mutation index integrity, and edge/boundary conditions.
   - **Performance**: Zero external server dependencies; executes in < 200ms.
   - **Execution**:
     ```bash
     npx tsx --test tests/e2e-search-oils.test.ts
     npx tsx --test tests/m1-challenger-deep.test.ts
     ```

2. **End-to-End Browser Automation Runner (`@playwright/test`)**:
   - **Target**: `tests/e2e-search-oils.spec.ts` and `tests/visual.spec.ts`.
   - **Role**: Full browser DOM interaction, keyboard navigation, event bubbling / stop propagation, modal interactions, and geometric layout positioning.
   - **Engine**: Chromium via Playwright v1.63 (`playwright.config.ts`).
   - **Execution**:
     ```bash
     CI=1 npx playwright test tests/e2e-search-oils.spec.ts
     ```

---

## 2. Mandatory Forensic Integrity Invariants

To prevent testing anti-patterns, false positive attestations, and compliance failures, all test suites must strictly adhere to the following four integrity invariants:

### Invariant 1: No Self-Certifying Mock Closures (Tautological Tests Forbidden)
- Tests must import and execute authentic application modules, components, or pure utility functions.
- **PROHIBITED**: Writing a local simulation of application logic (e.g., an inline `mockDeleteAction` array filter or a local `handleQuickSelect` closure inside the test body) and asserting against that local closure.
- Tests written before a milestone's code is implemented must use `it.todo(description)` in Node.js test runner to honestly reflect planned work rather than producing a false 100% passing report.

### Invariant 2: No Environmental Bypasses
- Acceptance criteria must be asserted unconditionally.
- **PROHIBITED**: Using environment flags (such as `process.env.E2E_FULL_ACCEPTANCE === "true"`) to weaken assertion thresholds during normal development runs (e.g., lowering a requirement from 8 migrated files to 1).
- If a requirement specifies `>= 8` files, the test must unconditionally assert `assert.ok(migratedFiles.length >= 8)`.

### Invariant 3: No Conditional Assertion Guards in Browser Tests
- Browser automation tests must never wrap expectations inside conditional checks (`if (await elem.isVisible())`).
- If a UI element or behavior is part of a requirement, its presence and state must be unconditionally asserted (`await expect(elem).toBeVisible()`).
- Unimplemented milestone browser tests must be staged using `test.describe.skip("[Pending Milestone X]", () => { ... })`, ensuring that the runner reports them as `skipped` rather than falsely `passed`.

### Invariant 4: Honest Milestone Gating
- Milestone gate reports must strictly distinguish between:
  - **Passed**: Functionality implemented in application code and verified by genuine tests.
  - **Todo / Staged**: Specifications defined and verified syntactically, awaiting milestone implementation.
  - **Failed**: Implemented features failing assertions.
- A milestone is only READY when 100% of its in-scope requirements pass without mocks, bypasses, or conditional guards.

---

## 3. Directory Layout & Artifact Taxonomy

```
Perfumery/
├── tests/
│   ├── e2e-search-oils.test.ts        # 50-test deterministic suite (11 active M1 + 39 staged M2/M3 todo)
│   ├── m1-challenger-deep.test.ts     # 18-test deep empirical challenger suite for M1
│   ├── e2e-search-oils.spec.ts        # Playwright browser spec (unconditional assertions, milestone-gated)
│   ├── visual.spec.ts                 # Visual snapshot regression spec
│   └── visual.spec.ts-snapshots/      # Golden image baseline snapshots
├── playwright.config.ts               # Playwright configuration (Chromium, baseURL http://localhost:3000)
├── TEST_INFRA.md                      # Test infrastructure architecture & integrity rules (this file)
└── TEST_READY.md                      # Milestone readiness declaration and empirical verification evidence
```

---

## 4. Test Tier Architecture

### Tier 1: Feature Coverage (>=5 test cases per feature)
- **R1: Unified Search Component (`SearchInput` in `ui.tsx`)**:
  - `T1.R1.01`: Renders magnifying glass search icon (`<svg>` with circle and line) by default.
  - `T1.R1.02`: Renders clear button (`×`) when input value is non-empty.
  - `T1.R1.03`: Clicking clear button calls `onClear` and dispatches synthetic `onChange` with empty string.
  - `T1.R1.04`: Pressing `Escape` key resets input value to `""` and invokes `e.stopPropagation()`.
  - `T1.R1.05`: Dark mode IDE styling tokens (`border-ink-700 bg-ink-950 px-2.5 py-1 text-xs text-bright focus-within:border-jade`) and input neutralization (`bg-transparent border-0 outline-none p-0`).
  - `T1.R1.06`: Unconditional check verifying usage across `>= 8` target component files.
- **R2: Bench & Shopping Search Integrations (FormulaBench, AccordBench, ShoppingClient)**:
  - `T1.R2.01`: `FormulaBench` component search filters displayed rows non-destructively.
  - `T1.R2.02`: `FormulaBench` Calculation Invariant: `totalParts`, line percentage `(parts / totalParts) * 100`, and batch scaling remain identical regardless of active filter.
  - `T1.R2.03`: `FormulaBench` Mutation Invariant: mutating a row in filtered view maps to true `idx` in `components` array without index shifting.
  - `T1.R2.04`: `AccordBench` local search filters displayed rows while calculations and `normaliseTo` operate over the full accord.
  - `T1.R2.05`: `ShoppingClient` main view shortfall filtering matches material name, CAS, supplier, olfactive family, and reason tags.
- **R3: Inspired Oils Bulk Delete**:
  - `T1.R3.01`: Inspired Oils table renders "Select All" checkbox in header.
  - `T1.R3.02`: Row checkbox selection toggles individual IDs into Set.
  - `T1.R3.03`: Row checkbox click stops event propagation (`e.stopPropagation()`) so Costing Dashboard modal is not triggered.
  - `T1.R3.04`: Icon-based bulk delete action button (trash icon) renders only when `selected.size > 0`.
  - `T1.R3.05`: Bulk delete action deletes selected records via database server action (`deleteInspiredOils` or `bulkDelete("inspiredOils")`) and resets selection.
- **R4: Inspired Oils Fixatives & Layout**:
  - `T1.R4.01`: Costing Dashboard modal contains Search Additive input.
  - `T1.R4.02`: Search Additive input visually sits ABOVE Quick Select Fixatives in DOM hierarchy (verified geometrically via `boundingBox().y`).
  - `T1.R4.03`: Clicking "Iso E Super" quick-select button automatically populates dose input to `1` (1%).
  - `T1.R4.04`: Clicking "Fixateur 505" quick-select button automatically populates dose to `1` (1%).
  - `T1.R4.05`: Other fixatives (e.g. Ambroxan) preserve custom doses.

### Tier 2: Boundary & Corner Cases (>=5 test cases per feature)
- **R1 Boundaries**: Empty query, whitespace query, regex special characters, case-insensitivity, rapid clear/retype stress.
- **R2 Boundaries**: Zero-match search, exact CAS with hyphens, single-component & zero-parts formula scaling, `normaliseTo` on filtered formula, `normaliseAround` on anchored component.
- **R3 Boundaries**: Select All on empty list, 1 item toggle, indeterminate state, filtered select all, active modal cleanup.
- **R4 Boundaries**: Existing dose override to 1%, case-insensitivity, custom fixatives parsing, zero-match additive search, fractional decimal doses.

### Tier 3: Cross-Feature Combinations (Pairwise)
- `T3.PAIR.01`: Search Inspired Oils -> Select All Filtered -> Bulk Delete -> Verify only filtered records deleted.
- `T3.PAIR.02`: FormulaBench Search -> Edit Filtered Row Parts -> Clear Search -> Invariants hold (original index updated, other rows intact, totalParts updated).
- `T3.PAIR.03`: ShoppingClient Text Search + Supplier Filter Intersection.
- `T3.PAIR.04`: Costing Dashboard: Quick-Select 1% Preset -> Switch to Additive Search -> Verify state sync.
- `T3.PAIR.05`: AccordBench Filter -> NormaliseTo(100) -> Clear Filter -> All lines scaled proportionally to 100.

### Tier 4: Real-World Scenarios
- `T4.REAL.01`: Fragrance Formulation Lifecycle: Search -> Adjust -> Scale -> Clear.
- `T4.REAL.02`: Catalog Cleanup Scenario: Filter Obsolete Supplier -> Select All -> Bulk Delete.
- `T4.REAL.03`: Costing Fortification Scenario: Open Costing -> Fixateur 505 (1%) -> Add Additive.
- `T4.REAL.04`: Purchasing Replenishment Scenario: Search CAS -> Match Reason -> Plan Order.

---

## 5. Milestone Progression Execution Lifecycle

### Gate 1: Milestone 1 Verification (Current)
Commands to execute and verify:
```bash
# 1. Deterministic unit & contract suite (11 pass, 39 todo, 0 fail)
npx tsx --test tests/e2e-search-oils.test.ts

# 2. Challenger deep empirical suite (18 pass, 0 fail)
npx tsx --test tests/m1-challenger-deep.test.ts

# 3. TypeScript compilation
npx tsc --noEmit

# 4. Next.js production build
npm run build

# 5. Playwright browser suite (2 pass, 5 skipped, 0 fail)
CI=1 npx playwright test tests/e2e-search-oils.spec.ts --reporter=list
```
**Gate Requirement**: Exit code 0 across all commands; unconditional migration check >= 8 files; 0 self-certifying tests.

### Gate 2: Milestone 2 Implementation & Verification
When implementing Milestone 2:
1. `worker_m2` implements F3 (`FormulaBench.tsx`), F4 (`AccordBench.tsx`), F5 (`ShoppingClient.tsx` main shortfall list).
2. `worker_m2` unskips R2 tests in `tests/e2e-search-oils.test.ts` (converting `it.todo` to genuine tests importing and asserting on component filtering and calculation helpers).
3. `worker_m2` unskips R2 suite in `tests/e2e-search-oils.spec.ts` (`test.describe.skip` -> `test.describe`).
4. Commands:
   ```bash
   npx tsx --test tests/e2e-search-oils.test.ts # Expect 23 pass, 27 todo, 0 fail
   CI=1 npx playwright test tests/e2e-search-oils.spec.ts --grep "R1|R2" # Expect 4 pass
   npx tsc --noEmit
   npm run build
   ```

### Gate 3: Milestone 3 Implementation & Verification
When implementing Milestone 3:
1. `worker_m3` implements F6 (`InspiredOilsClient.tsx` Select All, row checkboxes with `stopPropagation`, toolbar delete button; `src/app/actions/index.ts` `deleteInspiredOils` and `bulkDelete("inspiredOils")`).
2. `worker_m3` implements F7 (`InspiredOilsClient.tsx` Costing modal: Search Additive positioned above Quick Select Fixatives; auto-dose 1% on Iso E Super and Fixateur 505).
3. `worker_m3` unskips R3 & R4 tests in `tests/e2e-search-oils.test.ts` and browser tests in `tests/e2e-search-oils.spec.ts`.
4. Commands:
   ```bash
   npx tsx --test tests/e2e-search-oils.test.ts # Expect 50 pass, 0 todo, 0 fail
   CI=1 npx playwright test tests/e2e-search-oils.spec.ts # Expect 7 pass, 0 skipped, 0 fail
   npx tsc --noEmit
   npm run build
   ```

### Gate 4: Final Acceptance & Hardening
Full test suite, visual snapshot regression, adversarial testing, and final forensic audit validation.
