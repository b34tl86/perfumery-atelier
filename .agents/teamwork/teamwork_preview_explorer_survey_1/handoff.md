# Codebase Survey & Search Unification Architecture Handoff

## 1. Observation

### 1.1 Project Setup, Build, Lint, and Test Systems
- **Package Configuration** (`package.json`):
  - Next.js: `16.3.6` (App router, Turbopack)
  - React: `19.2.8`, React DOM: `19.2.8`
  - TypeScript: `^5` with strict compiler options in `tsconfig.json` (`strict: true`, `target: ES2017`, `moduleResolution: bundler`, path alias `@/*` -> `./src/*`)
  - Tailwind CSS: `@tailwindcss/postcss: ^4`, `tailwindcss: ^4`
  - Database: `drizzle-orm: ^0.45.3`, `@neondatabase/serverless: ^1.1.0`, `pg: ^8.23.0`
  - Test Runners:
    - `@playwright/test: ^1.63.0` (`playwright.config.ts`, testDir: `./tests`, project: Desktop Chrome)
    - `tests/visual.spec.ts` executes visual regression tests against `/formulas` and `/ui-playground` (requires running local dev server at `http://localhost:3000`)
    - Layout validation script: `scripts/check-layout.mjs` runs Puppeteer against 8 routes at 412px viewport width to catch horizontal overflow.
- **Verification Commands Executed**:
  - `npx tsc --noEmit`: Exited 0 with no errors.
  - `npm run build`: Exited 0. Compiled successfully in 878ms, generated static and dynamic routes without error.
  - `npm run lint`: Exited 1 with 1 error and 23 warnings:
    - Error in `src/components/FormulaVisuals.tsx:169:7`: `'data' is never reassigned. Use 'const' instead prefer-const`.
    - Warnings across `accords/page.tsx`, `formulas/page.tsx`, `FormulaBench.tsx`, `FormulaMeta.tsx`, `MaterialModal.tsx`, `ShoppingClient.tsx`, `ImportMaterialPicker.tsx` regarding unused variables and React hook dependency arrays.

### 1.2 UI Component Design Patterns & Global Styling
- **`src/app/globals.css` Design Tokens & Base Styles**:
  - Surfaces: `--color-ink-950: #07080a` (body canvas), `--color-ink-900: #0d1014` (panel/card surface), `--color-ink-850: #13181f` (nested surface/table header), `--color-ink-800: #1a2028` (hover surface).
  - Borders: `--color-ink-700: #242d38` (standard border), `--color-ink-600: #2e3a47` (muted), `--color-ink-500: #3c4d5c` (ghost/disabled).
  - Text: `--color-bright: #dde4ed` (primary text), `--color-dim: #8fa1b3` (secondary text), `--color-mute: #5a6b7a` (ghost/labels/placeholders).
  - Primary Accent: Botanical Jade `--color-jade: #5ec893`, `--color-jade-dim: #2e6147`, `--color-jade-muted: #1a3b2a`.
  - Global Input Rule (`globals.css:93-110`):
    ```css
    input, select, textarea {
      background: var(--color-ink-900);
      border: 1px solid var(--color-ink-700);
      border-radius: 4px;
      padding: 5px 8px;
      color: var(--color-bright);
      width: 100%;
      font-size: 12px;
      font-family: var(--font-sans);
    }
    input:focus, select:focus, textarea:focus {
      outline: none;
      border-color: var(--color-jade-dim);
    }
    ```
- **Existing `src/components/ui.tsx` Primitives**:
  - Provides: `DataSection`, `Panel`, `Stat`, `NoteTag`, `StatusTag`, `Tag`, `PyramidBar`, `Info`, `InfoGrid`, `Unset`, `Meter`, `Button`, `LinkButton`, `Empty`, `TableWrap`, `Th`, `Td`, `Tr`.
  - Iconography: All icons are lightweight inline `<svg>` elements with 10px-14px bounding boxes; no third-party icon libraries (`lucide-react` is not installed).

### 1.3 Survey of Existing Search Inputs
Direct code inspection of search inputs currently implemented across the codebase:

1. **`src/components/LibraryClient.tsx` (Lines 387-398)**:
   ```tsx
   <div className="flex flex-wrap items-end gap-2 border-b border-ink-700 px-3 py-2">
     <div className="min-w-[180px] flex-1">
       <label>Search</label>
       <input
         value={search}
         onChange={(e) => {
           setSearch(e.target.value);
           setPage(1);
         }}
         placeholder={`Search ${tab}...`}
       />
     </div>
   ```
2. **`src/components/ShoppingClient.tsx` (Lines 814-839)**:
   ```tsx
   <div className="px-4 py-2.5 border-b border-ink-800 shrink-0">
     <div className="flex items-center gap-2 rounded border border-ink-700 bg-ink-900 px-3 py-2 focus-within:border-jade transition-colors">
       <svg width="12" height="12" viewBox="0 0 12 12" fill="none" className="text-mute shrink-0">
         <circle cx="5" cy="5" r="3.5" stroke="currentColor" strokeWidth="1.5"/>
         <path d="M8 8l2.5 2.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"/>
       </svg>
       <input
         autoFocus
         type="text"
         value={batchSearch}
         onChange={(e) => setBatchSearch(e.target.value)}
         placeholder="Search formulas and accords…"
         className="flex-1 bg-transparent outline-none text-[12px] text-bright placeholder:text-mute"
         aria-label="Search formulas and accords"
       />
       {batchSearch && (
         <button
           type="button"
           onClick={() => setBatchSearch("")}
           className="text-mute hover:text-dim transition-colors text-xs leading-none"
           aria-label="Clear search"
         >
           ×
         </button>
       )}
     </div>
   </div>
   ```
3. **`src/components/DashboardSearch.tsx` (Lines 200-206 & 363-369)**:
   - Compositions Search:
     ```tsx
     <div className="min-w-[180px] flex-1">
       <input
         value={q}
         onChange={(e) => setQ(e.target.value)}
         placeholder="Search formulas and accords — name, code, brief, or a material inside…"
       />
     </div>
     ```
   - Materials Search:
     ```tsx
     <div className="min-w-[180px] flex-1">
       <input
         value={q}
         onChange={(e) => setQ(e.target.value)}
         placeholder="Search materials — name, synonym, CAS, supplier, family, descriptor…"
       />
     </div>
     ```
4. **`src/components/ComponentPicker.tsx` (Lines 121-143)**:
   ```tsx
   <div className="relative min-w-[220px] flex-1">
     <label htmlFor="component-search">Add component</label>
     <input
       id="component-search"
       ref={boxRef}
       value={query}
       role="combobox"
       aria-expanded={open}
       aria-controls="component-results"
       autoComplete="off"
       placeholder="Search name, CAS, maker or accord…"
       onChange={(e) => {
         setQuery(e.target.value);
         setChosen(null);
         setOpen(true);
         setCursor(0);
       }}
       onFocus={() => setOpen(true)}
       onBlur={() => window.setTimeout(() => setOpen(false), 120)}
       onKeyDown={(e) => {
         if (e.key === "Escape") return setOpen(false);
         ...
       }}
     />
   ```
5. **`src/components/ImportMaterialPicker.tsx` (Lines 180-220)**:
   ```tsx
   <input
     ref={inputRef}
     type="text"
     value={open ? query : getDisplayLabel()}
     placeholder={open ? "Type name or CAS# to filter…" : "Select or search material…"}
     onFocus={() => { setOpen(true); setQuery(""); setHighlightIdx(0); }}
     onChange={(e) => { setQuery(e.target.value); setHighlightIdx(0); if (!open) setOpen(true); }}
     onKeyDown={handleKeyDown}
     className={`w-full rounded border px-2.5 py-1 text-xs transition-colors outline-none pr-7 ...`}
   />
   ```
6. **`src/components/SettingsClient.tsx` (Lines 197-204)**:
   ```tsx
   <div className="relative mt-2">
     <input 
       type="text" 
       value={fixativeSearch}
       onChange={e => setFixativeSearch(e.target.value)}
       placeholder="Search your library to add a fixative..." 
       className="w-full bg-ink-950 border border-ink-700 rounded px-3 py-2 text-[12px]" 
     />
   ```
7. **`src/components/InspiredOilsClient.tsx` (Lines 87-94 & Lines 453-463)**:
   - Oils table search:
     ```tsx
     <input
       type="search"
       value={search}
       onChange={(e) => handleSearchChange(e.target.value)}
       placeholder="Search inspired oils..."
       className="w-full bg-ink-950 border border-ink-700 rounded-full px-3 pr-3 py-1.5 text-xs text-bright focus:border-jade outline-none transition-colors"
     />
     ```
   - Costing Dashboard Additive search:
     ```tsx
     <input 
       type="text" 
       value={selectedAdditiveId ? (ingredients.find((i) => i.id === selectedAdditiveId)?.name || "") : additiveSearch}
       onChange={e => {
         setSelectedAdditiveId("");
         setAdditiveSearch(e.target.value);
       }}
       placeholder="Type material name..."
       className="w-full bg-ink-900 border border-ink-700 rounded p-2 text-bright text-sm"
     />
     ```
8. **`src/components/FormulasClient.tsx` (Lines 137-142)**:
   ```tsx
   <input
     type="search"
     placeholder="Search formulas..."
     value={search}
     onChange={(e) => setSearch(e.target.value)}
   />
   ```
9. **`src/components/IngredientsClient.tsx` (Lines 384-390)**:
   ```tsx
   <label>Search</label>
   <input
     value={q}
     onChange={(e) => handleSearchChange(e.target.value)}
     placeholder="name, CAS, supplier, origin, tag, descriptor…"
   />
   ```
10. **`src/components/CommandPalette.tsx` (Lines 102-124)**:
    Modal command search with custom bottom-bordered styling.

### 1.4 Integration Targets for Requirements R2, R3, R4
- **Requirement R2 (FormulaBench, AccordBench, ShoppingClient main view)**:
  - `src/components/FormulaBench.tsx`: Table header at line 862 renders `<thead>`. Adding a search filter in the toolbar above the table (e.g. adjacent to batch size selection) allows local filtering of `components`. Lines 918-945 compute `totalParts`, `pct`, `g`, and `cost`. Filtering must filter the displayed rows only without altering `totalParts` or line weight sums.
  - `src/components/AccordBench.tsx`: Table header at line 760 renders `<thead>`. Similar to `FormulaBench`, a search filter input should be added in the toolbar to filter displayed lines by name while preserving full accord normalizations.
  - `src/components/ShoppingClient.tsx`: Materials order list header at lines 943-1000 has supplier filters but lacks a text filter. Adding `<SearchInput>` allows filtering `filteredNeeds` by material name, CAS, or supplier without altering aggregate total costs.
- **Requirement R3 (Inspired Oils Bulk Delete)**:
  - `src/components/InspiredOilsClient.tsx`:
    - Table header (lines 100-108) needs a "Select All" checkbox.
    - Table row (lines 110-141) needs an individual row checkbox.
    - An icon-based delete button (e.g. trash icon) should appear when `selected.size > 0`.
    - Server action: In `src/app/actions/index.ts:764`, `bulkDelete` only accepts `"ingredients" | "formulas" | "accords"`. It does not support inspired oils. An action for inspired oils (`bulkDeleteInspiredOils` or expanding `bulkDelete` to accept `"inspired"`) is needed.
- **Requirement R4 (Costing Dashboard Fixatives & Layout)**:
  - `src/components/InspiredOilsClient.tsx:448-515`:
    - Additive search currently sits above quick-add fixatives, but quick-add button clicks (line 504) do:
      `setSelectedAdditiveId(ing.id); setAdditiveSearch("");`
    - They do not populate `additiveDose`. For "Iso E Super" and "Fixateur 505", clicking the quick-select button must set `setAdditiveDose("1")` (1%).

---

## 2. Logic Chain

1. **Overriding Global Input Styles**:
   - *Observation*: `globals.css` sets global rules on `input` (`background: var(--color-ink-900)`, `border: 1px solid var(--color-ink-700)`, `padding: 5px 8px`, `width: 100%`).
   - *Deduction*: When creating `<SearchInput>` in `src/components/ui.tsx`, wrapping `<input>` in a container requires the inner `<input>` to explicitly neutralize these global styles (`bg-transparent border-0 outline-none p-0 focus:outline-none focus:ring-0 w-full`). The outer container should manage borders, background (`bg-ink-950` or `bg-ink-900`), and focus rings (`focus-within:border-jade focus-within:ring-1 focus-within:ring-jade/20`).

2. **Component Interface Design for Broadest Compatibility**:
   - *Observation*: Every single search input across the codebase currently passes an `onChange` event handler expecting a standard `React.ChangeEvent<HTMLInputElement>` (e.g. `(e) => setSearch(e.target.value)`). In addition, `ComponentPicker` and `ImportMaterialPicker` pass an input `ref` (`boxRef`, `inputRef`), and combobox aria attributes.
   - *Deduction*: `<SearchInput>` must:
     a) Forward `ref` to the `<input>` element (supported natively in React 19 as a prop).
     b) Accept all standard `React.InputHTMLAttributes<HTMLInputElement>`.
     c) Support an optional `onClear?: () => void` callback, while also dispatching a synthetic `onChange` event if `onClear` is not supplied, allowing automatic clearing when the clear button or `Escape` key is triggered.
     d) Accept `containerClassName?: string` to permit layout customization in tight flex bars.

3. **Fulfilling the "Used in at least 8 files" Criterion**:
   - *Observation*: The prompt lists 6 files in R1 (`LibraryClient`, `ShoppingClient`, `DashboardSearch`, `ComponentPicker`, `ImportMaterialPicker`, `SettingsClient`) and 3 in R2 (`FormulaBench`, `AccordBench`, `ShoppingClient`). We also identified existing search inputs in `InspiredOilsClient`, `FormulasClient`, and `IngredientsClient`.
   - *Deduction*: Adopting `<SearchInput>` across all candidate locations yields 11 files:
     1. `src/components/LibraryClient.tsx`
     2. `src/components/ShoppingClient.tsx` (batch picker modal + main view order list)
     3. `src/components/DashboardSearch.tsx` (compositions panel + materials panel)
     4. `src/components/ComponentPicker.tsx`
     5. `src/components/ImportMaterialPicker.tsx`
     6. `src/components/SettingsClient.tsx`
     7. `src/components/FormulaBench.tsx` (R2)
     8. `src/components/AccordBench.tsx` (R2)
     9. `src/components/InspiredOilsClient.tsx` (table search + Costing Dashboard additive search)
     10. `src/components/FormulasClient.tsx`
     11. `src/components/IngredientsClient.tsx`
   This comfortably satisfies and exceeds the acceptance criterion of >= 8 files.

4. **Non-Destructive Local Filtering (R2)**:
   - *Observation*: In `FormulaBench.tsx` and `AccordBench.tsx`, `totalParts` is computed by summing `c.parts` across the entire formula. Line percentages and scale calculations rely on `totalParts`.
   - *Deduction*: Filtering by search must only affect the `.map()` iteration rendering the table rows in the DOM (e.g., `const displayedComponents = components.filter(...)`). It must NOT filter the master `components` state or recalculate `totalParts` based on filtered rows. Any row mutations (change parts, delete line) must reference the true index in `components`.

5. **Backend Alignment for Inspired Oils Bulk Delete (R3)**:
   - *Observation*: `deleteInspiredOil(id)` in `src/app/actions/index.ts:38` sets `deletedAt: new Date()`. `bulkDelete` in line 764 does not support inspired oils.
   - *Deduction*: An action such as `bulkDeleteInspiredOils(ids: string[])` or extending `bulkDelete` to accept `"inspired"` must be exported from `src/app/actions/index.ts` so the bulk delete UI can soft-delete the selected items from the database in a single round-trip.

---

## 3. Caveats

1. **Pre-existing ESLint Error**: `FormulaVisuals.tsx:169` currently has an error (`prefer-const: 'data' is never reassigned`). While unrelated to search unification, `npm run lint` will report this error until corrected.
2. **Combobox Styling in ImportMaterialPicker**: `ImportMaterialPicker.tsx` applies special conditional border and background colors depending on `isWishlist` and `isDropped`. `<SearchInput>` should allow `containerClassName` or `className` overrides so these specialized states are preserved.
3. **Playwright Visual Tests**: `tests/visual.spec.ts` requires a running server (`http://localhost:3000`). In offline or non-server execution, headless unit/typecheck tests (`npx tsc --noEmit` and `npm run build`) should be used as the primary gate.

---

## 4. Conclusion & Component Specification

### 4.1 Specification for `<SearchInput>` in `src/components/ui.tsx`

```tsx
export interface SearchInputProps
  extends Omit<React.InputHTMLAttributes<HTMLInputElement>, "size"> {
  value: string;
  onClear?: () => void;
  containerClassName?: string;
  showIcon?: boolean;
  showClear?: boolean;
  ref?: React.Ref<HTMLInputElement>;
}

export function SearchInput({
  value,
  onChange,
  onClear,
  placeholder = "Search…",
  className = "",
  containerClassName = "",
  showIcon = true,
  showClear = true,
  onKeyDown,
  ref,
  ...props
}: SearchInputProps) {
  const handleClear = () => {
    onClear?.();
    if (onChange) {
      const event = {
        target: { value: "" },
        currentTarget: { value: "" },
      } as React.ChangeEvent<HTMLInputElement>;
      onChange(event);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Escape" && value) {
      e.stopPropagation();
      handleClear();
    }
    onKeyDown?.(e);
  };

  return (
    <div
      className={`relative flex items-center gap-1.5 rounded border border-ink-700 bg-ink-950 px-2.5 py-1 text-xs text-bright transition-colors focus-within:border-jade focus-within:ring-1 focus-within:ring-jade/20 ${containerClassName}`}
    >
      {showIcon && (
        <svg
          width="12"
          height="12"
          viewBox="0 0 12 12"
          fill="none"
          className="text-mute shrink-0"
          aria-hidden="true"
        >
          <circle cx="5" cy="5" r="3.5" stroke="currentColor" strokeWidth="1.5" />
          <path d="M8 8l2.5 2.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
        </svg>
      )}
      <input
        ref={ref}
        type="text"
        value={value}
        onChange={onChange}
        onKeyDown={handleKeyDown}
        placeholder={placeholder}
        className={`w-full bg-transparent border-none outline-none p-0 text-xs text-bright placeholder:text-mute focus:outline-none focus:ring-0 ${className}`}
        {...props}
      />
      {showClear && Boolean(value) && (
        <button
          type="button"
          tabIndex={-1}
          onClick={handleClear}
          aria-label="Clear search"
          className="text-mute hover:text-bright transition-colors shrink-0 p-0.5"
        >
          <svg width="10" height="10" viewBox="0 0 10 10" fill="none" stroke="currentColor" strokeWidth="1.5">
            <path d="M2 2l6 6M8 2l-6 6" strokeLinecap="round" />
          </svg>
        </button>
      )}
    </div>
  );
}
```

### 4.2 Target File Integration Summary Table

| # | File Path | Existing Search Mechanism | Proposed `<SearchInput>` Migration |
|---|-----------|---------------------------|-------------------------------------|
| 1 | `src/components/LibraryClient.tsx` | Line 388: bare `<input>` | Replace with `<SearchInput>` |
| 2 | `src/components/ShoppingClient.tsx` | Line 820: custom div + input + clear button; Line 943: main view | Replace batch picker search; Add `<SearchInput>` to materials filter bar |
| 3 | `src/components/DashboardSearch.tsx` | Line 201 (compositions), Line 364 (materials) | Replace both with `<SearchInput>` |
| 4 | `src/components/ComponentPicker.tsx` | Line 123: combobox input with ref & keynav | Replace with `<SearchInput>` forwarding ref & props |
| 5 | `src/components/ImportMaterialPicker.tsx` | Line 181: mapping input with ref | Replace with `<SearchInput>` using `containerClassName` |
| 6 | `src/components/SettingsClient.tsx` | Line 197: fixative quick search | Replace with `<SearchInput>` |
| 7 | `src/components/FormulaBench.tsx` | None (R2) | Add `<SearchInput>` for non-destructive row filtering |
| 8 | `src/components/AccordBench.tsx` | None (R2) | Add `<SearchInput>` for non-destructive row filtering |
| 9 | `src/components/InspiredOilsClient.tsx` | Line 87 (oils table), Line 453 (additive search) | Replace both; fix fixative quick-add 1% dose (R4); add bulk delete (R3) |
| 10 | `src/components/FormulasClient.tsx` | Line 137: bare `type="search"` input | Replace with `<SearchInput>` |
| 11 | `src/components/IngredientsClient.tsx` | Line 385: bare input | Replace with `<SearchInput>` |

---

## 5. Verification Method

To verify the implementation once applied:
1. **Type Safety & Build Verification**:
   ```bash
   npx tsc --noEmit
   npm run build
   ```
   Both commands must exit with code `0`.
2. **File Count Verification**:
   Verify that `<SearchInput` appears in at least 8 distinct files:
   ```bash
   git grep -l "SearchInput" src/components/ | wc -l
   ```
   Expected count: $\ge 8$ (11 files identified above).
3. **Behavioral Invalidation Checks**:
   - In `FormulaBench` and `AccordBench`: Type in the component search box. Filtered rows should reduce visually, but the total percentage, batch weight, and costs must remain unchanged.
   - In `InspiredOilsClient`: Check multiple oil checkboxes -> trash/delete icon appears -> clicking deletes selected items from DB.
   - In `InspiredOilsClient` Costing Dashboard: Additive search is visually above fixatives. Clicking "Iso E Super" or "Fixateur 505" populates the dose field with `1`.
