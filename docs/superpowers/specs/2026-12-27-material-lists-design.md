# Material lists in Settings: design and plan

**Why:** makers, origins, types, odour families and sub-families should each have one spelling, so filters and searches can be trusted. Today Givaudan is saved four ways.

## What it does

- Settings > Materials & Inventory: "Suppliers" is renamed "Inventory suppliers". Below it, a new "Material lists" section with five lists.
- A list is every name in use, plus names added by hand. A name in use that has not been kept yet is marked "New". "Keep all" clears the marks in one go.
- Add, Rename, Merge, Keep. Remove only when nothing uses the name. Rename and Merge change every material, and accords for odour families.
- Built-in types and odour families cannot be renamed or removed, because icons, colours and lookups rely on them.
- Saving or importing a material reuses the spelling already in the list when only capitals, spaces or punctuation differ.
- Imports and AI lookups keep an unknown type or family as a new one instead of "woody" or "aroma-chemical". A blank one still gets the default.
- Every type and family menu offers the added names. Maker and origin suggest names while typing.
- Lookups give origin as country or region only; the plant goes in the description.

**Not included:** suppliers (shops) keep working as they do. No approval queue. No automatic rewriting of origins already saved.

## Approaches

1. **Chosen by the owner:** work the lists out from the materials and store only the names kept by hand, as JSON in one settings column. It follows how suppliers work.
2. Separate tables that every material links to. Tighter, but every save path and all existing rows would have to change.

## Plan

1. `src/lib/materialLists.ts`: the rules, pure. Test: `tests/material-lists.test.ts`.
2. `settings.material_lists` column (`scripts/add-material-lists.sql`), and names loaded in the root layout.
3. `src/app/actions/materialLists.ts`: add, keep, change, remove. Every write in one batch.
4. `MaterialListsPanel` in Settings; rename the supplier panel; delete `src/app/lists-preview`.
5. Menus, spelling on save and import, lookups.

The column is read by hand (`savedLists` in `src/db/queries.ts`), so every page opens before the script has been run; list changes save only after it. Once it has run, move the column into the schema so backups include it.

## Review focus

- A damaged saved list must not break a page.
- A name differing only in capitals must not become a second entry, but Rename must be able to fix capitals.
- Renaming a family must carry its sub-families along.
- A family used only by an accord must not be removable.
- Deleted materials are renamed too, so restoring one does not bring the old name back.
