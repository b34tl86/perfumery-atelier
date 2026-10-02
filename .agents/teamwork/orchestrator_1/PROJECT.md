# Project: Perfumery UI Search Unification & Inspired Oils Enhancements

## Architecture
- **Framework**: Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS v4.
- **Data Layer**: Drizzle ORM over PostgreSQL / Neon. Server Actions for mutations (`src/app/actions/index.ts`), query helpers in `src/db/queries.ts`.
- **UI Design System**: Dark mode IDE aesthetic (ink-950 canvas, ink-900 panels, ink-700 borders, bright text, jade accent).

## Code Layout
- `src/components/ui.tsx`: Core UI primitives; host of reusable `<SearchInput>` component.
- `src/components/LibraryClient.tsx`: Library material & formula list search.
- `src/components/ShoppingClient.tsx`: Purchasing planning, BatchPickerModal search, and main view shortfall filter.
- `src/components/DashboardSearch.tsx`: Dashboard quick-search tabs for compositions and materials.
- `src/components/ComponentPicker.tsx`: Autocomplete combobox for adding ingredients/accords to benches.
- `src/components/ImportMaterialPicker.tsx`: Material matching input for formula import.
- `src/components/SettingsClient.tsx`: Settings configuration and custom fixatives search.
- `src/components/FormulaBench.tsx`: Fragrance formula formulation bench, normalization and calculations.
- `src/components/AccordBench.tsx`: Fragrance accord formulation bench, normalization and calculations.
- `src/components/InspiredOilsClient.tsx`: Inspired Oils catalog, table selection, bulk delete, and Costing Dashboard modal.
- `src/components/FormulasClient.tsx`: Formulas catalog search.
- `src/components/IngredientsClient.tsx`: Ingredients inventory search.
- `src/app/actions/index.ts`: Next.js Server Actions including `deleteInspiredOil`, `deleteInspiredOils`, `bulkDelete`.

## Feature Inventory
| # | Feature | Description | Milestone | Source |
|---|---------|-------------|-----------|--------|
| F1 | Reusable SearchInput Component | Create `<SearchInput>` in `src/components/ui.tsx` overriding global input styles, supporting value, onChange, onClear, clear button, icon, and ref forwarding. | M1 | R1 |
| F2 | Core Search Input Migrations | Replace raw inputs with `<SearchInput>` in LibraryClient, ShoppingClient (modal), DashboardSearch, ComponentPicker, ImportMaterialPicker, SettingsClient, FormulasClient, IngredientsClient, and InspiredOilsClient table search (>= 8 files). | M1 | R1 |
| F3 | FormulaBench Search Integration | Add `<SearchInput>` and non-destructive local filtering to `FormulaBench.tsx` without corrupting totalParts, normaliseTo, normaliseAround, or array index row mutations. | M2 | R2 |
| F4 | AccordBench Search Integration | Add `<SearchInput>` and non-destructive local filtering to `AccordBench.tsx` without corrupting normalizations, calculations, or array index row mutations. | M2 | R2 |
| F5 | ShoppingClient Main View Search | Add `<SearchInput>` and filtering to `ShoppingClient.tsx` main shortfall list across material, CAS, supplier, family, and reasons. | M2 | R2 |
| F6 | Inspired Oils Bulk Delete | Add "Select All" header checkbox, row checkboxes (with stopPropagation), and icon-based bulk delete action in `InspiredOilsClient.tsx` backed by database deletion in `src/app/actions/index.ts`. | M3 | R3 |
| F7 | Inspired Oils Fixatives & Layout | Reorganize Costing Dashboard modal in `InspiredOilsClient.tsx` so Search Additive sits above Quick Select Fixatives; auto-populate dose to 1% for "Iso E Super" and "Fixateur 505". | M3 | R4 |
| F8 | E2E Testing Suite & Hardening | Complete 4-tier requirement-driven opaque-box test suite + Tier 5 adversarial verification validating all acceptance criteria. | M4 | AC |

## Milestones
| # | Name | Scope | Dependencies | Status |
|---|------|-------|-------------|--------|
| M1 | SearchInput Component & Migrations | F1, F2: `ui.tsx`, `LibraryClient.tsx`, `ShoppingClient.tsx`, `DashboardSearch.tsx`, `ComponentPicker.tsx`, `ImportMaterialPicker.tsx`, `SettingsClient.tsx`, `FormulasClient.tsx`, `IngredientsClient.tsx` | none | PLANNED |
| M2 | Bench & Shopping Search Integrations | F3, F4, F5: `FormulaBench.tsx`, `AccordBench.tsx`, `ShoppingClient.tsx` (main view) | M1 | PLANNED |
| M3 | Inspired Oils Bulk Delete & Fixatives | F6, F7: `InspiredOilsClient.tsx`, `src/app/actions/index.ts` | M1 | PLANNED |
| M4 | Final E2E Test Suite & Hardening | F8: Pass 100% E2E tests (Tiers 1-4) and Tier 5 adversarial coverage | M1, M2, M3 | PLANNED |

## Interface Contracts

### `<SearchInput>` Component Contract (`src/components/ui.tsx`)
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
export function SearchInput(props: SearchInputProps): React.JSX.Element;
```
- Invariant: Neutralizes global `input` CSS rules (`bg-transparent border-0 outline-none p-0 focus:outline-none focus:ring-0 w-full`).
- Visual: Dark mode IDE aesthetic, `border border-ink-700 bg-ink-950 px-2.5 py-1 text-xs text-bright focus-within:border-jade`.
- Behavior: Typing fires `onChange`. Clicking `×` or pressing `Escape` clears value.

### FormulaBench & AccordBench Filtering Contract
```tsx
// Mapping preserving true original index:
const filteredComponents = useMemo(() => {
  const mapped = components.map((c, index) => ({ component: c, index }));
  if (!searchQuery.trim()) return mapped;
  const q = searchQuery.toLowerCase().trim();
  return mapped.filter(({ component: c }) => ...);
}, [components, searchQuery, ingredients, accords]);

// Render loop:
{filteredComponents.map(({ component: c, index: idx }) => ( ... ))}
```
- Invariant: `totalParts`, `normaliseTo`, `normaliseAround`, `analysis`, and footer totals MUST be computed over all `components`, NOT `filteredComponents`.
- Invariant: All mutations (`d[idx] = ...`), deletions (`filter((_, k) => k !== idx)`), and row anchors MUST use `idx` (the original index in `components`).

### Inspired Oils Bulk Delete API Contract (`src/app/actions/index.ts`)
```tsx
export async function deleteInspiredOils(ids: string[]): Promise<void>;
export async function bulkDelete(
  type: "ingredients" | "formulas" | "accords" | "inspiredOils",
  ids: string[]
): Promise<void>;
```
- Invariant: Deletes records where `inspiredOils.id IN (ids)`. Revalidates cache via `revalidateAll()`.
- Stop propagation: Row checkbox click MUST call `e.stopPropagation()` so it never triggers opening the Costing Dashboard modal.

### Inspired Oils Costing Dashboard Fixatives Contract (`src/components/InspiredOilsClient.tsx`)
- Invariant: Search Additive input is rendered visually ABOVE the Quick Select Fixatives list.
- Invariant: Clicking "Iso E Super" or "Fixateur 505" quick-select buttons sets `selectedAdditiveId` AND automatically calls `setAdditiveDose("1")` (1%).
