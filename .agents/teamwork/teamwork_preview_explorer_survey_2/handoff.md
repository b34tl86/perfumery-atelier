# Handoff Report — Survey 2: New Search Integrations (FormulaBench, AccordBench, ShoppingClient)

## 1. Observation

### 1.1 FormulaBench.tsx (`src/components/FormulaBench.tsx`)
- **Component State & Mutations**:
  - `components` is managed in local state at line 130:
    ```tsx
    const [components, setComponents] = useState<Component[]>(formula.components);
    ```
  - State updates are performed via `mutate` at lines 182–185:
    ```tsx
    const mutate = (fn: (draft: Component[]) => Component[]) => {
      setComponents((c) => fn([...c]));
      setDirty(true);
    };
    ```
  - Row editing directly relies on array indices in `components`:
    - Parts input (lines 1001–1006):
      ```tsx
      onChange={(e) =>
        mutate((d) => {
          d[idx] = { ...d[idx], parts: Number(e.target.value) };
          return d;
        })
      }
      ```
    - DilutionPicker (lines 1016–1024):
      ```tsx
      onChange={(next, previous) =>
        mutate((d) => {
          const parts = holdNeat && next > 0 && previous > 0
            ? Number((((d[idx].parts || 0) * previous) / next).toFixed(3))
            : d[idx].parts;
          d[idx] = { ...d[idx], dilution: next, parts };
          return d;
        })
      }
      ```
    - Comment field (lines 1039–1045):
      ```tsx
      onChange={(e) =>
        mutate((d) => {
          d[idx] = { ...d[idx], comment: e.target.value };
          return d;
        })
      }
      ```
    - Row deletion (line 1071):
      ```tsx
      onClick={() => mutate((d) => d.filter((_, k) => k !== idx))}
      ```
    - Row replacement modal trigger (line 1063):
      ```tsx
      onClick={() => setSwappingTarget({ idx, refId: c.refId })}
      ```
    - Checkbox selection (lines 948–964):
      `selected` is a `Set<number>` storing array indices of `components`.

- **Calculations & Normalization Logic**:
  - `totalParts` is calculated from the complete `components` array at line 389:
    ```tsx
    const totalParts = components.reduce((s, c) => s + (c.parts || 0), 0);
    ```
  - `analysis` and `scaled` are computed over the entire formula at lines 175–180:
    ```tsx
    const analysis = useMemo(
      () => analyseFormula(components, ingredients, accords, { concentration, alcoholPricePerG }),
      [components, ingredients, accords, concentration, alcoholPricePerG],
    );
    const scaled = useMemo(() => scaleToMass(analysis, batchSize), [analysis, batchSize]);
    ```
  - `normaliseTo` (lines 236–243):
    ```tsx
    const normaliseTo = (target: number) => {
      const total = components.reduce((sum, c) => sum + (c.parts || 0), 0);
      if (total <= 0) return;
      const factor = target / total;
      mutate((d) =>
        d.map((c) => ({ ...c, parts: Number(((c.parts || 0) * factor).toFixed(3)) })),
      );
    };
    ```
  - `normaliseAround` (lines 251–258):
    ```tsx
    const normaliseAround = (idx: number, targetParts: number) => {
      const current = components[idx]?.parts || 0;
      if (current <= 0 || targetParts <= 0) return;
      const factor = targetParts / current;
      mutate((d) =>
        d.map((c) => ({ ...c, parts: Number(((c.parts || 0) * factor).toFixed(3)) })),
      );
    };
    ```
  - Each rendered row computes its percentages and weigh grams against the full formula's `totalParts` (lines 923, 931):
    ```tsx
    const pct = totalParts > 0 ? ((c.parts || 0) / totalParts) * 100 : 0;
    const g = totalParts > 0 ? ((c.parts || 0) / totalParts) * batchSize : 0;
    ```
  - The table footer displays total parts for the whole formula (lines 1123–1136):
    ```tsx
    <tr className="bg-ink-850 font-semibold">
      {selecting && <Td dense className="w-8 shrink-0" />}
      <Td dense className="min-w-[130px] sm:min-w-[180px]">Total</Td>
      <Td align="right" mono dense className="w-16 sm:w-20 shrink-0">{n2(totalParts)}</Td>
      ...
      <Td align="right" mono dense className="whitespace-nowrap w-14 sm:w-16 shrink-0">100.00</Td>
      ...
      <Td align="right" mono dense className="text-jade whitespace-nowrap w-16 sm:w-20 shrink-0">{grams(batchSize)}</Td>
      <Td align="right" mono dense className="whitespace-nowrap w-16 sm:w-20 shrink-0">{money(analysis.costPerGCompound * batchSize)}</Td>
    </tr>
    ```
  - Toolbar location for controls (lines 731–780):
    Contains `sortOption` and `normOption` dropdowns in a left flex group, and batch controls on the right.

---

### 1.2 AccordBench.tsx (`src/components/AccordBench.tsx`)
- **Component State & Mutations**:
  - `components` state at line 122:
    ```tsx
    const [components, setComponents] = useState<Component[]>(accord.components);
    ```
  - Mutate helper at lines 200–203:
    ```tsx
    const mutate = (fn: (draft: Component[]) => Component[]) => {
      setComponents((c) => fn([...c]));
      setDirty(true);
    };
    ```
  - Row rendering at line 818: `components.map((c, idx) => { ... })`.
  - Operations identical to `FormulaBench.tsx` using index `idx`:
    - Parts input: line 898: `d[idx] = { ...d[idx], parts: Number(e.target.value) }`
    - DilutionPicker: line 918: `d[idx] = { ...d[idx], dilution: next, parts }`
    - Comment: line 937: `d[idx] = { ...d[idx], comment: e.target.value }`
    - Remove button: line 957: `d.filter((_, k) => k !== idx)`
    - Checkbox selection: line 854: `selected.has(idx)`
- **Calculations & Normalization Logic**:
  - `totalParts`: line 358 (`components.reduce((s, c) => s + (c.parts || 0), 0)`).
  - `analysis`: line 193 (`analyseFormula(components, ingredients, accords, { concentration: 100, alcoholPricePerG })`).
  - `scaled`: line 198 (`scaleToMass(analysis, batchSize)`).
  - `normaliseTo`: lines 206–213.
  - `normaliseAround`: lines 221–228.
  - Row percentages `pct` and weigh grams `g` calculated using `totalParts` (lines 823, 831).
  - Table footer: lines 1004–1017 showing `n2(totalParts)`, `100.00`, `grams(batchSize)`, `money(analysis.costPerGCompound * batchSize)`.
  - Toolbar controls: lines 630–678 with `sortOption` and `normOption` selects.

---

### 1.3 ShoppingClient.tsx (`src/components/ShoppingClient.tsx`)
- **Structure & Existing Search**:
  - Modal search (`batchSearch`) exists in the `BatchPickerModal` ("Add to batch plan" modal) at lines 814–839:
    ```tsx
    <div className="flex items-center gap-2 rounded border border-ink-700 bg-ink-900 px-3 py-2 focus-within:border-jade transition-colors">
      <svg ...>...</svg>
      <input
        autoFocus
        type="text"
        value={batchSearch}
        onChange={(e) => setBatchSearch(e.target.value)}
        placeholder="Search formulas and accords…"
        ...
      />
    </div>
    ```
    *(Note: Per R1, this input must be unified to `<SearchInput>`.)*
  - **Main Shopping List View** (lines 940–1270):
    - Displays calculated purchasing requirements (`filteredNeeds`) from inventory and batch plan.
    - Has **NO search input** currently!
    - Filter bar (lines 943–1000) currently has:
      - Left: Supplier filter pills (`all`, `with`, `without`, `ordered`, `skipped`).
      - Right: Item count (`filteredNeeds.length / needs.length`) and supplier name `<select>`.
    - Column headers (lines 1003–1041): sortable by `name`, `shortfall`, `order`, `supplier`.
    - Rows (lines 1052–1241): Renders each material shortfall with supplier assignment, urgency, ordering status (`Ordered`, `Received`), and skip toggles.
  - `filteredNeeds` computation (lines 524–576):
    Filters by `supplierFilter` (`with`, `without`, `ordered`, `skipped`), `supplierNameFilter` (specific supplier name), and sorts by `sortField` and `sortDir`.

---

## 2. Logic Chain

### 2.1 Preserving Normalizations and Index Safety in FormulaBench & AccordBench
1. **Mathematical Invariant**:
   - `totalParts` defines the 100% basis for the entire fragrance formula / accord.
   - If row rendering calculates `pct = (c.parts / totalParts) * 100` and `g = (c.parts / totalParts) * batchSize`, `totalParts` MUST NOT be recalculated over only filtered components.
   - If `totalParts` were recalculated over the filtered subset, the visible rows' percentages would inflate to sum to 100%, destroying the perfumer's formula proportions and ratios.
   - Normalization functions `normaliseTo(target)` and `normaliseAround(idx, targetParts)` must always scale all components in the underlying formula, not just the visible items.
2. **Indexing & Mutation Safety**:
   - Both `FormulaBench` and `AccordBench` perform mutations (`mutate(d => { d[idx] = ... })`), row deletions (`d.filter((_, k) => k !== idx)`), and row replacements (`setSwappingTarget({ idx, refId })`) using array indices.
   - If a naive filter like `components.filter(...).map((c, idx) => ...)` is used, `idx` becomes the index within the filtered slice, NOT the original index in `components`.
   - Modifying row 0 in a filtered view would overwrite whatever component was at index 0 of the entire formula!
   - **Remedy**: We must wrap components with their original index prior to filtering:
     ```tsx
     const filteredComponents = useMemo(() => {
       const mapped = components.map((c, index) => ({ component: c, index }));
       if (!searchQuery.trim()) return mapped;
       const q = searchQuery.toLowerCase().trim();
       return mapped.filter(({ component: c }) => {
         const name = nameOf(c).toLowerCase();
         const ing = c.kind === "ingredient" ? ingredients.find((i) => i.id === c.refId) : undefined;
         const cas = ing?.cas?.toLowerCase() ?? "";
         const family = ing?.family?.toLowerCase() ?? "";
         const note = ing?.note?.toLowerCase() ?? "";
         const comment = c.comment?.toLowerCase() ?? "";
         return name.includes(q) || cas.includes(q) || family.includes(q) || note.includes(q) || comment.includes(q);
       });
     }, [components, searchQuery, ingredients, accords]);
     ```
     When mapped:
     ```tsx
     {filteredComponents.map(({ component: c, index: idx }) => (
       ...
     ))}
     ```
     `idx` remains the exact index in `components`, maintaining 100% safety for all mutations, selections, deletions, and anchor targets.

3. **Select All & Batch Operations**:
   - When filtering is active, checking "Select All" should select only the visible filtered items:
     `setSelected(new Set(filteredComponents.map(f => f.index)))`.
   - Indeterminate state:
     `checked = filteredComponents.length > 0 && filteredComponents.every(f => selected.has(f.index))`.

4. **UI Placement in Benches**:
   - Both `FormulaBench` and `AccordBench` feature a clean sub-header toolbar above the components table:
     - `FormulaBench.tsx` line 731: `<div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 border-b border-ink-800 bg-ink-850/50 px-3 py-2 sm:px-4 sm:py-2.5">`
     - `AccordBench.tsx` line 630: `<div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-ink-800 bg-ink-850/50 px-4 py-2.5">`
   - Placing `<SearchInput>` in the left controls group next to `Sort by…` and `Normalise…` fits seamlessly into the existing workflow without cluttering the workbench or requiring extra vertical space.

### 2.2 ShoppingClient Main View Integration
1. **Search Query in `filteredNeeds`**:
   - A new state `const [materialSearch, setMaterialSearch] = useState("");` should be introduced.
   - `filteredNeeds` will filter `needs` across:
     - Material name (`n.ingredient.name`)
     - CAS number (`n.ingredient.cas`)
     - Olfactive family (`n.ingredient.family`)
     - Supplier names (`n.ingredient.suppliers.map(s => s.name).join(" ")`)
     - Requirement reason tags (`n.reasons.join(" ")` - e.g. "Low stock", "Wishlist", or specific formula name).
2. **Placement**:
   - In the filter bar at line 943 of `ShoppingClient.tsx`:
     The filter bar already has supplier status pills on the left and the supplier `<select>` dropdown with the count on the right.
     Adding `<SearchInput>` directly to the right cluster (beside the supplier `<select>`) preserves the compact single-line filter bar.
3. **Modal Search Unification**:
   - The search input in `BatchPickerModal` (lines 814–839) should also be swapped to `<SearchInput>` to fulfill Requirement R1 in the same file.

---

## 3. Caveats

1. **Accord Sub-Rows in Bench**:
   - In `FormulaBench` and `AccordBench`, when an accord component has child ingredients (when expanded via `expandedAccords`), searching filters the top-level dosed components. If a user searches for an ingredient that only exists *inside* an accord, matching can either match the accord if any sub-ingredient matches, or only match direct components. Matching direct components + accord name + comment is simplest, but checking if any sub-ingredient of the accord matches provides the best UX.
2. **Empty State Display**:
   - If a search query yields no matches, the bench table should render a clean empty message row (`<tr><td colSpan={...} className="...">No components match "{searchQuery}"</td></tr>`) rather than leaving an empty table body or collapsing the table headers.
3. **SearchInput Props & Styling**:
   - The `<SearchInput>` in `src/components/ui.tsx` should support `value`, `onChange`, `placeholder`, `className`, and an optional `onClear` or built-in clear button (`×`). It must override the default `input` styles from `globals.css` (which apply full width and border-ink-700).

---

## 4. Conclusion & Concrete Implementation Proposals

### 4.1 Proposed `SearchInput` in `src/components/ui.tsx`
```tsx
export function SearchInput({
  value,
  onChange,
  placeholder = "Search…",
  className = "",
  autoFocus = false,
  ariaLabel = "Search",
}: {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  className?: string;
  autoFocus?: boolean;
  ariaLabel?: string;
}) {
  return (
    <div
      className={`flex items-center gap-1.5 rounded border border-ink-700 bg-ink-900 px-2.5 py-1 text-xs text-bright transition-colors focus-within:border-jade focus-within:ring-1 focus-within:ring-jade/40 ${className}`}
    >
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
      <input
        type="text"
        autoFocus={autoFocus}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        aria-label={ariaLabel}
        className="!w-full !min-w-0 !bg-transparent !p-0 !border-0 !outline-none text-xs text-bright placeholder:text-mute focus:!outline-none focus:!border-0 focus:!ring-0"
      />
      {value && (
        <button
          type="button"
          onClick={() => onChange("")}
          className="text-mute hover:text-bright text-xs leading-none shrink-0 px-0.5"
          aria-label="Clear search"
        >
          ×
        </button>
      )}
    </div>
  );
}
```

### 4.2 Proposed Integration for `FormulaBench.tsx`
1. **Import `SearchInput`**:
   Add `SearchInput` to the `ui` import list at line 20.
2. **State & Filtered Mapping**:
   ```tsx
   const [searchQuery, setSearchQuery] = useState("");

   const filteredComponents = useMemo(() => {
     const mapped = components.map((c, index) => ({ component: c, index }));
     if (!searchQuery.trim()) return mapped;
     const q = searchQuery.toLowerCase().trim();
     return mapped.filter(({ component: c }) => {
       const name = nameOf(c).toLowerCase();
       const ing = c.kind === "ingredient" ? ingredients.find((i) => i.id === c.refId) : undefined;
       const cas = ing?.cas?.toLowerCase() ?? "";
       const family = ing?.family?.toLowerCase() ?? "";
       const note = ing?.note?.toLowerCase() ?? "";
       const comment = c.comment?.toLowerCase() ?? "";
       return name.includes(q) || cas.includes(q) || family.includes(q) || note.includes(q) || comment.includes(q);
     });
   }, [components, searchQuery, ingredients, accords]);
   ```
3. **Toolbar SearchInput (line 733)**:
   ```tsx
   <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 text-xs">
     <SearchInput
       value={searchQuery}
       onChange={setSearchQuery}
       placeholder="Filter components…"
       className="w-36 sm:w-44"
     />
     <select value={sortOption} ... />
     <select value={normOption} ... />
   </div>
   ```
4. **Table Rendering (line 918)**:
   ```tsx
   {filteredComponents.length === 0 && searchQuery ? (
     <tr>
       <td colSpan={selecting ? 10 : 9} className="px-4 py-8 text-center text-xs text-mute">
         No components match &ldquo;{searchQuery}&rdquo;
       </td>
     </tr>
   ) : (
     filteredComponents.map(({ component: c, index: idx }) => {
       ...
     })
   )}
   ```
   All existing references to `idx`, `c`, `mutate`, `selected.has(idx)`, `setSwappingTarget({ idx, ... })` remain 100% correct because `idx` is the real index in `components`.

### 4.3 Proposed Integration for `AccordBench.tsx`
Identical pattern to `FormulaBench.tsx`:
1. Add `SearchInput` to `ui` imports.
2. Add `searchQuery` state and `filteredComponents` memoized mapping preserving `index`.
3. Add `<SearchInput>` in the toolbar next to sort/normalise selects (line 632).
4. Iterate over `filteredComponents.map(({ component: c, index: idx }) => ...)`.

### 4.4 Proposed Integration for `ShoppingClient.tsx`
1. **Import `SearchInput`**:
   Add `SearchInput` from `./ui`.
2. **Replace Batch Plan Modal Search (line 814)**:
   Replace the raw div/svg/input block with:
   ```tsx
   <div className="px-4 py-2.5 border-b border-ink-800 shrink-0">
     <SearchInput
       autoFocus
       value={batchSearch}
       onChange={setBatchSearch}
       placeholder="Search formulas and accords…"
       ariaLabel="Search formulas and accords"
     />
   </div>
   ```
3. **Add Main View Search State**:
   ```tsx
   const [materialSearch, setMaterialSearch] = useState("");
   ```
4. **Update `filteredNeeds` (line 524)**:
   ```tsx
   if (materialSearch.trim()) {
     const q = materialSearch.toLowerCase().trim();
     list = list.filter((n) => {
       const name = n.ingredient.name.toLowerCase();
       const cas = n.ingredient.cas?.toLowerCase() ?? "";
       const family = n.ingredient.family?.toLowerCase() ?? "";
       const suppliers = n.ingredient.suppliers.map((s) => s.name.toLowerCase()).join(" ");
       const reasons = n.reasons.join(" ").toLowerCase();
       return name.includes(q) || cas.includes(q) || family.includes(q) || suppliers.includes(q) || reasons.includes(q);
     });
   }
   ```
5. **Main View Filter Bar (line 943)**:
   Insert `<SearchInput>` into the right group:
   ```tsx
   <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 bg-ink-900/60 border-b border-ink-800">
     {/* Left: supplier type pills */}
     <div className="flex items-center gap-0.5">
       ...
     </div>

     {/* Right: SearchInput + supplier filter + count */}
     <div className="flex items-center gap-2 ml-auto">
       <SearchInput
         value={materialSearch}
         onChange={setMaterialSearch}
         placeholder="Search materials, CAS, reason…"
         className="w-44 sm:w-56"
       />
       <select value={supplierNameFilter} ...>
         ...
       </select>
       <span className="text-[10px] text-mute tabular-nums">{filteredNeeds.length}/{needs.length}</span>
     </div>
   </div>
   ```

---

## 5. Verification Method

1. **Codebase Inspection**:
   Inspect:
   - `src/components/FormulaBench.tsx`
   - `src/components/AccordBench.tsx`
   - `src/components/ShoppingClient.tsx`
   Verify that all index-sensitive operations (`mutate`, `selected`, `swappingTarget`, `filter`, `anchor`) continue to reference the original array index and that `totalParts`, `normaliseTo`, `normaliseAround`, `analysis`, and footer totals do not depend on the filtered list.
2. **Build and Type Checking**:
   Run TypeScript compilation and Next.js build:
   ```bash
   npm run build
   ```
   or
   ```bash
   npx tsc --noEmit
   ```
3. **Functional Invalidation Conditions**:
   - Any implementation where `totalParts` is recalculated as `filteredComponents.reduce(...)` is INVALID.
   - Any implementation where `mutate((d) => { d[filteredIdx] = ... })` is called with the filtered index is INVALID.
   - Any implementation where normalization functions only modify visible rows is INVALID.
