# Milestone 1 Handoff Report: Unified SearchInput Component & Migrations

## 1. Observation

### 1.1 Requirements & Scope
- **Objective**: Implement Milestone 1 (F1, F2) from `PROJECT.md` and `DISPATCH.md`:
  1. Create `<SearchInput>` in `src/components/ui.tsx` conforming to interface specifications.
  2. Replace raw search inputs across 8 client components:
     - `src/components/LibraryClient.tsx`
     - `src/components/ShoppingClient.tsx` (BatchPickerModal search)
     - `src/components/DashboardSearch.tsx` (Compositions & Materials panels)
     - `src/components/ComponentPicker.tsx`
     - `src/components/ImportMaterialPicker.tsx`
     - `src/components/SettingsClient.tsx`
     - `src/components/FormulasClient.tsx`
     - `src/components/IngredientsClient.tsx`
- **Exclusions**: Did not touch `FormulaBench.tsx`, `AccordBench.tsx`, or `InspiredOilsClient.tsx` (reserved for M2/M3).

### 1.2 Implemented Changes
1. **`src/components/ui.tsx`** (Lines 380–474):
   - Defined `export interface SearchInputProps extends Omit<InputHTMLAttributes<HTMLInputElement>, "size">`:
     ```tsx
     export interface SearchInputProps
       extends Omit<InputHTMLAttributes<HTMLInputElement>, "size"> {
       value: string;
       onClear?: () => void;
       containerClassName?: string;
       showIcon?: boolean;
       showClear?: boolean;
       children?: ReactNode;
       ref?: Ref<HTMLInputElement>;
     }
     ```
   - Implemented `export function SearchInput(...)`:
     - Container styles: `relative flex items-center gap-1.5 rounded border border-ink-700 bg-ink-950 px-2.5 py-1 text-xs text-bright transition-colors focus-within:border-jade focus-within:ring-1 focus-within:ring-jade/20`.
     - Inner `<input>` styles: `w-full bg-transparent border-0 outline-none p-0 text-xs text-bright placeholder:text-mute focus:outline-none focus:ring-0`.
     - Forwarded `ref` directly to `<input ref={ref}>`.
     - Magnifying glass icon SVG displayed when `showIcon={true}` (default).
     - Clear button (`×`) rendered when `showClear={true}` (default) and `Boolean(value)`.
     - Clear action triggers `onClear?.()` and synthetic `onChange({ target: { value: "" }, currentTarget: { value: "" } })`.
     - Pressing `Escape` when value is non-empty calls `e.stopPropagation()` and triggers the clear action.
2. **`src/components/LibraryClient.tsx`** (Lines 18, 388–405):
   - Imported `SearchInput` from `./ui`.
   - Replaced raw `<input>` with `<SearchInput>` including `value`, `onChange`, `onClear`, and `placeholder`.
3. **`src/components/ShoppingClient.tsx`** (Lines 7, 814–823):
   - Imported `SearchInput` from `./ui`.
   - Replaced custom icon/input/clear button wrapper in `BatchPickerModal` with `<SearchInput autoFocus value={batchSearch} onChange={...} onClear={...} placeholder="Search formulas and accords…" aria-label="Search formulas and accords" />`.
4. **`src/components/DashboardSearch.tsx`** (Lines 14, 202–208, 366–372):
   - Imported `SearchInput` from `./ui`.
   - Replaced Compositions panel search input with `<SearchInput>` and `onClear`.
   - Replaced Materials panel search input with `<SearchInput>` and `onClear`.
5. **`src/components/ComponentPicker.tsx`** (Lines 5, 123–144):
   - Imported `SearchInput` from `./ui`.
   - Replaced combobox `<input>` with `<SearchInput>` passing `ref={boxRef}`, `role="combobox"`, `aria-*`, `onKeyDown`, and `onClear`.
6. **`src/components/ImportMaterialPicker.tsx`** (Lines 6, 182–206):
   - Imported `SearchInput` from `./ui`.
   - Replaced material picker `<input>` with `<SearchInput>` passing `ref={inputRef}`, `showIcon={false}`, `showClear={false}`, and dynamic `containerClassName` reflecting `isWishlist` / `isDropped` states.
7. **`src/components/SettingsClient.tsx`** (Lines 3, 196–203):
   - Imported `SearchInput` from `@/components/ui`.
   - Replaced custom fixatives search `<input>` with `<SearchInput>` and `onClear`.
8. **`src/components/FormulasClient.tsx`** (Lines 13, 137–143):
   - Imported `SearchInput` from `./ui`.
   - Replaced formulas list `<input>` with `<SearchInput containerClassName="w-48 mr-2" ... />`.
9. **`src/components/IngredientsClient.tsx`** (Lines 11, 385–392):
   - Imported `SearchInput` from `./ui`.
   - Replaced materials catalog `<input>` with `<SearchInput>` and `onClear`.

### 1.3 Verification Tool Commands & Outputs
- **`git grep -l "SearchInput" src/components/`**:
  ```
  src/components/ComponentPicker.tsx
  src/components/DashboardSearch.tsx
  src/components/FormulasClient.tsx
  src/components/ImportMaterialPicker.tsx
  src/components/IngredientsClient.tsx
  src/components/LibraryClient.tsx
  src/components/SettingsClient.tsx
  src/components/ShoppingClient.tsx
  src/components/ui.tsx
  ```
  Total count: 9 files (8 migrated consumers + 1 host definition, satisfying the ">= 8 files" requirement).

- **`npx tsc --noEmit`**:
  ```
  Exit code: 0
  Stdout: (empty)
  Stderr: (empty)
  ```

- **`npm run build`**:
  ```
  > perfumery-atelier@0.1.0 build
  > next build

  ▲ Next.js 16.3.6 (Turbopack)
  - Environments: .env.local
  ✓ Running next.config.ts took 14ms
  - Experiments (use with caution):
    · serverActions

    Creating an optimized production build ...
  ✓ Compiled successfully in 387ms
    Finished TypeScript in 1137ms    ✓ Finished TypeScript in 1137ms 
    Collecting page data using 7 workers in 399ms    ✓ Collecting page data using 7 workers in 399ms 
  ✓ Generating static pages using 7 workers (5/5) in 202ms
    Finalizing page optimization in 7ms    ✓ Finalizing page optimization in 7ms 

  Route (app)
  ┌ ƒ /
  ├ ○ /_not-found
  ├ ƒ /accords
  ├ ƒ /accords/[id]
  ├ ƒ /evaluations
  ├ ƒ /feeds
  ├ ƒ /formulas
  ├ ƒ /formulas/[id]
  ├ ƒ /formulas/compare
  ├ ƒ /import
  ├ ƒ /ingredients
  ├ ƒ /inspired-oils
  ├ ○ /offline
  ├ ƒ /production
  ├ ƒ /settings
  ├ ƒ /shopping
  └ ○ /ui-playground

  Exit code: 0
  ```

- **`E2E_FULL_ACCEPTANCE=true npx tsx --test tests/e2e-search-oils.test.ts`**:
  ```
  ▶ Tier 1: Feature Coverage
    ▶ R1: Unified Search Component in ui.tsx
      ✔ T1.R1.01: renders magnifying glass search icon by default (3.892334ms)
      ✔ T1.R1.02: renders clear button (×) when value is non-empty (0.48875ms)
      ✔ T1.R1.03: clicking clear button calls onClear and synthetic onChange with empty value (0.171834ms)
      ✔ T1.R1.04: pressing Escape key triggers clearing and stops event propagation (0.125708ms)
      ✔ T1.R1.05: complies with dark mode IDE styling tokens and neutralizes input styles (0.24175ms)
      ✔ T1.R1.06: Global SearchInput usage across >= 8 components (0.508917ms)
    ✔ R1: Unified Search Component in ui.tsx (5.955875ms)
    ...
  ℹ tests 50
  ℹ suites 12
  ℹ pass 50
  ℹ fail 0
  ℹ cancelled 0
  ℹ skipped 0
  ℹ todo 0
  ℹ duration_ms 173.939584
  Exit code: 0
  ```

---

## 2. Logic Chain

1. **Global CSS Neutralization**:
   - `globals.css` sets global rules on all `<input>` elements (`background: var(--color-ink-900)`, `border: 1px solid var(--color-ink-700)`, `padding: 5px 8px`).
   - The `<SearchInput>` component neutralizes these on the inner `<input>` element with `bg-transparent border-0 outline-none p-0 focus:outline-none focus:ring-0`.
   - The outer wrapper controls borders (`border border-ink-700`), background (`bg-ink-950`), padding (`px-2.5 py-1`), typography (`text-xs text-bright`), and interactive state (`focus-within:border-jade focus-within:ring-1 focus-within:ring-jade/20`).

2. **Clearing Mechanics & Keyboard Navigation**:
   - Clearing must support both consumers that provide explicit `onClear` and consumers that only supply standard `onChange`.
   - `handleClear` invokes `onClear?.()` and creates a synthetic `ChangeEvent` with `{ target: { value: "" } }` passed to `onChange`.
   - `handleKeyDown` intercepts `Escape` when value is present, calling `e.stopPropagation()` and executing `handleClear()`. This prevents premature modal closures while providing clear-on-escape UX.

3. **Ref Forwarding & React 19 Compatibility**:
   - Components like `ComponentPicker` and `ImportMaterialPicker` rely on managing input focus via ref.
   - Using React 19 native ref passing on `<SearchInput>` (`ref?: Ref<HTMLInputElement>`) preserves all DOM imperative handle interactions without breaking type safety.

4. **Scope Discipline**:
   - Modifications were strictly bounded to the 9 authorized files (`ui.tsx` + 8 target consumers).
   - Downstream files for M2 (`FormulaBench.tsx`, `AccordBench.tsx`, `ShoppingClient` main view) and M3 (`InspiredOilsClient.tsx`, `src/app/actions/index.ts`) were untouched to prevent merge conflicts with parallel workers.

---

## 3. Caveats

- In `ShoppingClient.tsx`, only the `BatchPickerModal` search input was migrated; the main view materials filter is scheduled for Milestone 2.
- In `ImportMaterialPicker.tsx`, `showIcon={false}` and `showClear={false}` were specified to preserve its specialized combobox dropdown chevron and wishlist/dropped visual styling inside the narrow 256px column.
- Pre-existing lint warnings in unrelated files (such as `FormulaVisuals.tsx:169`) remain unedited to uphold write ownership boundaries.

---

## 4. Conclusion

Milestone 1 is completely implemented and verified:
- Reusable `<SearchInput>` is established in `src/components/ui.tsx`.
- All 8 target components have been migrated from raw inputs to `<SearchInput>`.
- Strict typing, Next.js build compilation, and the full 50-test E2E test suite pass with 0 errors.

---

## 5. Verification Method

To independently verify Milestone 1:

1. **Typecheck & Production Build**:
   ```bash
   npx tsc --noEmit
   npm run build
   ```
   *Expected result*: Both exit with code 0.

2. **File Migration Count Verification**:
   ```bash
   git grep -l "SearchInput" src/components/ | wc -l
   ```
   *Expected result*: Outputs `9` (8 consumers + `ui.tsx`).

3. **E2E & Unit Test Execution**:
   ```bash
   E2E_FULL_ACCEPTANCE=true npx tsx --test tests/e2e-search-oils.test.ts
   ```
   *Expected result*: All 50 tests pass with exit code 0.
