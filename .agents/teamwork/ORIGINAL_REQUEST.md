# Original User Request

## 2026-10-02T05:56:40Z

Implement UI search unification across the Perfumery application and enhance the Inspired Oils module with bulk actions and default fixative behaviors.

Working directory: /Users/techadmin/Documents/Perfumery

## Requirements

### R1. Unified Search Component
Create a reusable `<SearchInput>` component in `src/components/ui.tsx` that overrides default global input styles. Replace existing search inputs in `LibraryClient`, `ShoppingClient`, `DashboardSearch`, `ComponentPicker`, `ImportMaterialPicker`, and `SettingsClient` with this unified component.

### R2. New Search Integrations
Add the new `<SearchInput>` and local filtering logic to the Formula sheet (`FormulaBench.tsx`), Accord sheet (`AccordBench.tsx`), and Shopping List main view (`ShoppingClient.tsx`).

### R3. Inspired Oils Bulk Delete
Add a "Select All" checkbox in the Inspired Oils table header and individual row checkboxes. Implement a bulk delete action (icon-based) that triggers when items are selected.

### R4. Inspired Oils Fixatives & Layout
In the Costing Dashboard modal for Inspired Oils, move the search input above the list of fixatives. Make "Iso E Super" and "Fixateur 505" quick-select buttons automatically populate the dose input to 1%.

## Acceptance Criteria

### Unification & Layout
- [ ] The global `SearchInput` component is used in at least 8 files and matches the application's dark mode IDE aesthetic.
- [ ] Formula and Accord components lists can be filtered via search without breaking normalizations.
- [ ] Costing Dashboard additive search visually sits at the top of the quick-add fixatives.

### Functionality
- [ ] Selecting multiple Inspired Oils and clicking the delete icon removes them from the database.
- [ ] Clicking "Iso E Super" in the quick-add fixatives list automatically sets the dose input to `1`.
