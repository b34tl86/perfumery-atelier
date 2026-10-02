# Handoff Report: Inspired Oils Bulk Delete (R3) & Fixatives / Layout (R4)

**Agent**: `teamwork_preview_explorer_survey_3`  
**Working Directory**: `/Users/techadmin/Documents/Perfumery/.agents/teamwork/teamwork_preview_explorer_survey_3`  
**Handoff Type**: Hard (Task Complete)

---

## 1. Observation

### 1.1 Architecture & File Mapping for Inspired Oils
1. **Page Entry Point**:
   - File: `src/app/inspired-oils/page.tsx` (lines 1–16)
   - Server Component (`export const dynamic = "force-dynamic"`) that fetches:
     ```ts
     const [oils, ingredients, settings] = await Promise.all([
       listInspiredOils(),
       listIngredients(),
       getSettings(),
     ]);
     return <InspiredOilsClient oils={oils} ingredients={ingredients} settings={settings} />;
     ```
2. **Database Schema & Constraints**:
   - File: `src/db/schema.ts` (lines 342–366)
   - Table `inspired_oils` defined with:
     ```ts
     export const inspiredOils = pgTable("inspired_oils", {
       id: text("id").primaryKey(),
       deletedAt: timestamp("deleted_at", { withTimezone: true }),
       name: text("name").notNull(),
       description: text("description"),
       supplier: text("supplier"),
       quantity: doublePrecision("quantity").notNull().default(0),
       price: doublePrecision("price").notNull().default(0),
       date: timestamp("date", { withTimezone: true }).notNull().defaultNow(),
       targetVolume: doublePrecision("target_volume").notNull().default(50),
       concentratePercent: doublePrecision("concentrate_percent").notNull().default(30),
       bottleCost: doublePrecision("bottle_cost").notNull().default(2.5),
       boxCost: doublePrecision("box_cost").notNull().default(1.25),
       laborCost: doublePrecision("labor_cost").notNull().default(0.85),
       overheadPercent: doublePrecision("overhead_percent").notNull().default(12),
       targetMargin: doublePrecision("target_margin").notNull().default(70),
       additives: jsonb("additives").$type<{ ingredientId: string; percentage: number }[]>().notNull().default(sql`'[]'::jsonb`),
       createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
       updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
     });
     ```
   - No other tables contain foreign keys referencing `inspired_oils.id`.
3. **Database Queries**:
   - File: `src/db/queries.ts` (lines 240–242)
     ```ts
     export async function listInspiredOils() {
       return getDb().select().from(inspiredOils).where(isNull(inspiredOils.deletedAt)).orderBy(desc(inspiredOils.updatedAt));
     }
     ```
4. **Server Actions for Deletion & Mutation**:
   - File: `src/app/actions/index.ts` (lines 38–41):
     ```ts
     export async function deleteInspiredOil(id: string) {
       await getDb().update(inspiredOils).set({ deletedAt: new Date() }).where(eq(inspiredOils.id, id));
       revalidateAll();
     }
     ```
   - Lines 764–795: `bulkDelete(type: "ingredients" | "formulas" | "accords", ids: string[])`:
     - Does **not** include `"inspiredOils"` (or `"inspired"`).
     - Uses `db.delete(...)` for hard deleting formulas, accords (when unused), and ingredients (when unused).

### 1.2 Inspired Oils Table Rendering & Row Selection (R3)
- File: `src/components/InspiredOilsClient.tsx` (lines 100–143):
  ```tsx
  <TableWrap>
    <thead>
      <tr>
        <Th>OIL</Th>
        <Th align="right">SUPPLIER</Th>
        <Th align="right">BATCH SIZE</Th>
        <Th align="right">COST/ML</Th>
      </tr>
    </thead>
    <tbody>
      {paginatedRows.map((o) => (
        <Tr 
          key={o.id} 
          className="group cursor-pointer hover:bg-ink-900/40 transition-colors" 
          onClick={() => setSelectedOil(o)}
        >
          <Td className="max-w-[320px]">
            <div className="flex flex-col">
              <div className="flex items-center gap-2">
                <span className="font-medium text-bright group-hover:text-jade transition-colors truncate">
                  {o.name}
                </span>
                ...
  ```
  - **No selection state** exists for multi-item selection.
  - **No checkboxes** exist in table header or rows.
  - Clicking any row triggers `setSelectedOil(o)`, opening the Costing Dashboard modal.
  - No bulk delete button or trigger exists in the top toolbar or table footer.

### 1.3 Costing Dashboard Modal Layout & Fixatives (R4)
- File: `src/components/InspiredOilsClient.tsx` (lines 448–515):
  ```tsx
  {/* Additive Selector */}
  <div className="space-y-3 border-b border-ink-800 pb-6">
    <div className="flex gap-2 items-start">
      <div className="flex-1 relative">
        <label className="text-[11px] font-medium text-mute mb-1 block">Search Additive:</label>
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
        ...
      </div>
      
      <div className="w-24">
        <label className="text-[11px] font-medium text-mute mb-1 block">Dose (%)</label>
        <input type="number" step="0.01" value={additiveDose} onChange={e => setAdditiveDose(e.target.value)} className="w-full bg-ink-900 border border-ink-700 rounded p-2 text-bright text-sm" placeholder="1.50" />
      </div>
      <div className="pt-5">
        <Button variant="primary" onClick={handleAddAdditive}>Add</Button>
      </div>
    </div>
    
    {/* Quick Add Fixatives */}
    <div>
      <div className="text-[11px] font-medium text-mute mb-1.5 font-medium">Quick Select Fixatives:</div>
      <div className="flex flex-wrap gap-2">
        {(settings?.customFixatives || "Iso E Super, Ambroxan, Ambrocenide, Javanol, Galaxolide, Ethylene Brassylate, Fixateur 505").split(",").map((f: string) => f.trim()).filter(Boolean).map((f: string) => {
          const ing = ingredients.find((i) => i.name.toLowerCase() === f.toLowerCase() || i.name.toLowerCase().includes(f.toLowerCase()));
          if (!ing) return null;
          return (
            <button 
              key={f}
              onClick={() => {
                setSelectedAdditiveId(ing.id);
                setAdditiveSearch("");
              }}
              className="px-2 py-1 text-[11px] rounded border border-ink-700 bg-ink-900 hover:bg-ink-800 text-dim hover:text-bright transition-colors"
            >
              {ing.name}
            </button>
          );
        })}
      </div>
    </div>
  </div>
  ```
  - **Layout**: "Search Additive" is squeezed horizontally into a 3-column row with `Dose (%)` (`w-24`) and `Add` button (`pt-5`).
  - **Quick Select Fixatives**: Rendered underneath that entire 3-column flex container.
  - **Quick Select Button Click Handler**:
    `onClick={() => { setSelectedAdditiveId(ing.id); setAdditiveSearch(""); }}`
    Currently does **not** populate `additiveDose`. `additiveDose` remains empty or whatever was typed prior.

---

## 2. Logic Chain

### 2.1 R3: Bulk Delete & Checkbox Architecture
1. **Row click collision avoidance**:
   - Because `Tr` has `onClick={() => setSelectedOil(o)}`, row checkbox `Td` (or the input itself) must call `e.stopPropagation()` on click to prevent the Costing Dashboard modal from opening when the user checks a row.
2. **Table Header "Select All"**:
   - Selecting all should manage a `Set<string>` of selected IDs.
   - Using standard pattern from `LibraryClient.tsx` (lines 470–482):
     - `checked={allFilteredSelected}`
     - `ref={(el) => { if (el) el.indeterminate = someFilteredSelected && !allFilteredSelected; }}`
     - Toggling adds all filtered IDs to `selected` if not all selected, or clears them if all were selected.
3. **Bulk Delete Trigger (Icon-based)**:
   - When `selected.size > 0`, display a delete action featuring a trash icon.
   - Primary placement: Top header toolbar alongside "Add New Oil", so it is immediately visible without scrolling.
   - Secondary enhancement: Floating bottom action bar (matching `LibraryClient.tsx` / `IngredientsClient.tsx`) for accessibility on long lists.
   - Icon: Standard Lucide-style trash SVG (`<svg viewBox="0 0 24 24" ...><path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/><line x1="10" y1="11" x2="10" y2="17"/><line x1="14" y1="11" x2="14" y2="17"/></svg>`).
4. **Confirmation & Deletion Mechanism**:
   - User confirmation required: `if (!confirm(`Are you sure you want to delete ${selected.size} inspired oil(s)?`)) return;`
   - State reset: `setSelected(new Set())`.
   - If currently opened `selectedOil?.id` is among deleted items, close modal via `setSelectedOil(null)`.
   - Server deletion:
     - Acceptance criteria: *"Selecting multiple Inspired Oils and clicking the delete icon removes them from the database."*
     - We can provide either/both:
       a) `export async function deleteInspiredOils(ids: string[])` in `src/app/actions/index.ts` executing `await db.delete(inspiredOils).where(inArray(inspiredOils.id, ids)); revalidateAll();`.
       b) Extend `bulkDelete(type, ids)` to handle `type === "inspiredOils"`.
       c) If soft-delete is preferred to match `deleteInspiredOil(id)`, `await db.update(inspiredOils).set({ deletedAt: new Date() }).where(inArray(inspiredOils.id, ids))`. However, hard delete physically removes records matching the exact wording of the acceptance criteria. We recommend `await db.delete(inspiredOils)` (or updating `deleteInspiredOil` and `bulkDelete` consistently).

### 2.2 R4: Costing Dashboard Modal Layout & Fixative Dosing
1. **Layout Reorganization**:
   - Current layout locks `Search Additive` inside `flex gap-2 items-start` alongside `Dose (%)` and `Add`.
   - To have the search input visually sit at the top of the quick-add fixatives:
     - Group the selection controls logically:
       - **Section 1 (Material Selection)**:
         - Top: `Search Additive` input (with full width or dedicated input block, plus dropdown suggestions).
         - Below Search: `Quick Select Fixatives` pill buttons.
       - **Section 2 (Dosing & Submission)**:
         - Dedicated action row with `Dose (%)` input, `Add Additive` button, and indicator of currently selected additive name.
2. **Auto-populating Dose for "Iso E Super" and "Fixateur 505"**:
   - In `InspiredOilsClient.tsx`, the fixative name comes from `(settings?.customFixatives || ...).split(",")` and matches against `ing.name`.
   - Matching condition:
     ```ts
     const lowerF = f.toLowerCase();
     const lowerName = ing.name.toLowerCase();
     const isOnePercent = lowerF === "iso e super" || lowerF === "fixateur 505" ||
                          lowerName === "iso e super" || lowerName === "fixateur 505";
     ```
   - In the button `onClick`:
     ```ts
     setSelectedAdditiveId(ing.id);
     setAdditiveSearch("");
     if (isOnePercent) {
       setAdditiveDose("1");
     }
     ```
   - When clicked, `additiveDose` is set to `"1"`. Since the dose input binds `value={additiveDose}`, it immediately reflects `1` on screen.

---

## 3. Caveats

1. **Hard Delete vs Soft Delete**:
   - `src/db/schema.ts` includes `deletedAt: timestamp("deleted_at", { withTimezone: true })`.
   - `src/db/queries.ts:listInspiredOils` filters `where(isNull(inspiredOils.deletedAt))`.
   - `src/app/actions/index.ts:deleteInspiredOil(id)` sets `deletedAt: new Date()` (soft-delete).
   - But `bulkDelete` for formulas and accords uses `db.delete(...)` (hard-delete), and Acceptance Criteria specifies: *"removes them from the database"*.
   - Either `db.delete(inspiredOils)` or `db.update(inspiredOils).set({ deletedAt: new Date() })` will hide items from `listInspiredOils()`. To strictly remove records from the database table, `db.delete(inspiredOils)` should be used.
2. **Indeterminate Checkbox Support**:
   - HTML checkboxes require JavaScript `element.indeterminate = true` to show the partial dash state; React doesn't support an `indeterminate` HTML attribute directly. Using `ref={(el) => { if (el) el.indeterminate = ... }}` handles this cleanly.
3. **Pre-existing Lint Warning**:
   - `src/components/InspiredOilsClient.tsx:78:9`: `'safeAlcoholPrice' is assigned a value but never used` is pre-existing and does not affect runtime.

---

## 4. Conclusion & Actionable Implementation Plan

### 4.1 Plan for Server Actions (`src/app/actions/index.ts`)
Add `deleteInspiredOils` and extend `bulkDelete`:
```ts
// In src/app/actions/index.ts
import { inArray } from "drizzle-orm"; // add to imports if not already present

export async function deleteInspiredOils(ids: string[]) {
  const db = getDb();
  for (const id of ids) {
    await db.delete(inspiredOils).where(eq(inspiredOils.id, id));
  }
  revalidateAll();
}
```
And in `bulkDelete`:
```ts
export async function bulkDelete(type: "ingredients" | "formulas" | "accords" | "inspiredOils", ids: string[]) {
  const db = getDb();
  ...
  } else if (type === "inspiredOils") {
    for (const id of ids) {
      await db.delete(inspiredOils).where(eq(inspiredOils.id, id));
    }
  }
  revalidateAll();
}
```

### 4.2 Plan for Table Header & Row Checkboxes (`src/components/InspiredOilsClient.tsx`)
1. **State Addition**:
   ```tsx
   const [selected, setSelected] = useState<Set<string>>(new Set());

   const allFilteredSelected = filtered.length > 0 && filtered.every((o) => o.id && selected.has(o.id));
   const someFilteredSelected = filtered.some((o) => o.id && selected.has(o.id));

   const toggleSelectAll = () => {
     setSelected((prev) => {
       const next = new Set(prev);
       if (allFilteredSelected) {
         filtered.forEach((o) => { if (o.id) next.delete(o.id); });
       } else {
         filtered.forEach((o) => { if (o.id) next.add(o.id); });
       }
       return next;
     });
   };

   const toggleOne = (id: string) => {
     setSelected((prev) => {
       const next = new Set(prev);
       if (next.has(id)) next.delete(id);
       else next.add(id);
       return next;
     });
   };
   ```

2. **Bulk Delete Handler**:
   ```tsx
   const handleBulkDelete = async () => {
     if (selected.size === 0) return;
     const count = selected.size;
     if (!confirm(`Are you sure you want to delete ${count} selected inspired oil${count > 1 ? "s" : ""}?`)) return;
     const ids = Array.from(selected);
     setSelected(new Set());
     if (selectedOil?.id && selected.has(selectedOil.id)) {
       setSelectedOil(null);
     }
     await deleteInspiredOils(ids);
   };
   ```

3. **Header Toolbar Icon-based Button**:
   Adjacent to "Add New Oil":
   ```tsx
   {selected.size > 0 && (
     <button
       type="button"
       onClick={handleBulkDelete}
       title={`Delete ${selected.size} selected oils`}
       className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-danger hover:text-white bg-danger/10 hover:bg-danger/20 border border-danger/30 rounded transition-colors"
     >
       <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
         <path d="M3 6h18" />
         <path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6" />
         <path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2" />
         <line x1="10" y1="11" x2="10" y2="17" />
         <line x1="14" y1="11" x2="14" y2="17" />
       </svg>
       <span>Delete ({selected.size})</span>
     </button>
   )}
   ```

4. **Table Header & Row Elements**:
   - `<thead>`:
     ```tsx
     <Th align="center" className="w-10">
       <input
         type="checkbox"
         checked={allFilteredSelected}
         ref={(el) => {
           if (el) el.indeterminate = someFilteredSelected && !allFilteredSelected;
         }}
         onChange={toggleSelectAll}
         disabled={filtered.length === 0}
         aria-label={allFilteredSelected ? "Clear selection" : "Select all oils"}
         className="h-3.5 w-3.5 align-middle accent-jade"
       />
     </Th>
     ```
   - `<tbody>`:
     ```tsx
     <Td align="center" className="w-10" onClick={(e) => e.stopPropagation()}>
       <input
         type="checkbox"
         checked={o.id ? selected.has(o.id) : false}
         onChange={() => o.id && toggleOne(o.id)}
         aria-label={`Select ${o.name}`}
         className="h-3.5 w-3.5 align-middle accent-jade"
       />
     </Td>
     ```

### 4.3 Plan for Costing Dashboard Modal Layout & Fixatives (`src/components/InspiredOilsClient.tsx`)
In `CostingDashboard`:
```tsx
{/* Additive Selector */}
<div className="space-y-4 border-b border-ink-800 pb-6">
  {/* 1. Additive Search: Visually sits at top of quick-add fixatives */}
  <div className="relative">
    <label className="text-[11px] font-medium text-mute mb-1 block">Search Additive:</label>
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
    
    {!selectedAdditiveId && additiveSearch && (
      <div className="absolute top-full left-0 right-0 mt-1 bg-ink-900 border border-ink-700 rounded shadow-xl z-20 max-h-48 overflow-y-auto">
        {ingredients.filter((i) => i.name.toLowerCase().includes(additiveSearch.toLowerCase())).slice(0, 10).map((i) => (
          <div 
            key={i.id} 
            onClick={() => { setSelectedAdditiveId(i.id); setAdditiveSearch(""); }}
            className="p-2 hover:bg-ink-800 cursor-pointer text-sm flex justify-between"
          >
            <span className="text-bright">{i.name}</span>
            <span className="text-mute">{money(i.pricePerG ?? 0)}/g</span>
          </div>
        ))}
        {ingredients.filter((i) => i.name.toLowerCase().includes(additiveSearch.toLowerCase())).length === 0 && (
          <div className="p-2 text-sm text-dim">No materials found. Add to Library first.</div>
        )}
      </div>
    )}
  </div>
  
  {/* 2. Quick Add Fixatives: Directly below search input */}
  <div>
    <div className="text-[11px] font-medium text-mute mb-1.5 font-medium">Quick Select Fixatives:</div>
    <div className="flex flex-wrap gap-2">
      {(settings?.customFixatives || "Iso E Super, Ambroxan, Ambrocenide, Javanol, Galaxolide, Ethylene Brassylate, Fixateur 505").split(",").map((f: string) => f.trim()).filter(Boolean).map((f: string) => {
        const ing = ingredients.find((i) => i.name.toLowerCase() === f.toLowerCase() || i.name.toLowerCase().includes(f.toLowerCase()));
        if (!ing) return null;
        const isOnePercent =
          f.toLowerCase() === "iso e super" ||
          f.toLowerCase() === "fixateur 505" ||
          ing.name.toLowerCase() === "iso e super" ||
          ing.name.toLowerCase() === "fixateur 505";
        return (
          <button 
            key={f}
            type="button"
            onClick={() => {
              setSelectedAdditiveId(ing.id);
              setAdditiveSearch("");
              if (isOnePercent) {
                setAdditiveDose("1");
              }
            }}
            className={`px-2 py-1 text-[11px] rounded border transition-colors ${
              selectedAdditiveId === ing.id
                ? "border-jade bg-jade/10 text-jade"
                : "border-ink-700 bg-ink-900 hover:bg-ink-800 text-dim hover:text-bright"
            }`}
          >
            {ing.name}
          </button>
        );
      })}
    </div>
  </div>

  {/* 3. Dosing & Add Action Row */}
  <div className="flex gap-2 items-end">
    <div className="w-28">
      <label className="text-[11px] font-medium text-mute mb-1 block">Dose (%)</label>
      <input 
        type="number" 
        step="0.01" 
        value={additiveDose} 
        onChange={e => setAdditiveDose(e.target.value)} 
        className="w-full bg-ink-900 border border-ink-700 rounded p-2 text-bright text-sm" 
        placeholder="1.00" 
      />
    </div>
    <div>
      <Button variant="primary" onClick={handleAddAdditive} disabled={!selectedAdditiveId || !additiveDose}>
        Add Additive
      </Button>
    </div>
    {selectedAdditiveId && (
      <div className="text-xs text-mute pb-2 pl-2">
        Ready to add: <span className="text-bright font-medium">{ingredients.find(i => i.id === selectedAdditiveId)?.name}</span>
      </div>
    )}
  </div>
</div>
```

---

## 5. Verification Method

1. **Compilation Check**:
   ```bash
   npx tsc --noEmit
   ```
   Must exit with code 0 without any type errors.
2. **Code Inspection**:
   - Inspect `src/components/InspiredOilsClient.tsx` to verify:
     - Header `<Th>` has `Select All` checkbox with `onChange={toggleSelectAll}` and `ref` for `indeterminate`.
     - Row `<Td>` has checkbox with `e.stopPropagation()` and `toggleOne(o.id)`.
     - Icon-based delete button (`<TrashIcon />`) renders when `selected.size > 0`.
     - In `CostingDashboard`, search input visually appears above `Quick Select Fixatives`.
     - In `CostingDashboard`, clicking "Iso E Super" or "Fixateur 505" populates `additiveDose` state to `"1"`.
   - Inspect `src/app/actions/index.ts` to verify bulk deletion function `deleteInspiredOils` or `bulkDelete("inspiredOils", ids)` executes database deletion.
3. **Behavioral Invalidation Conditions**:
   - Clicking a row checkbox must NOT trigger row click / open the Costing Dashboard modal.
   - Unchecking one row when all were selected must change the header checkbox to indeterminate.
   - Clicking "Iso E Super" button in quick fixatives must populate the Dose input to `1`.
