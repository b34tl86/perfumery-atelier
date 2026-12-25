# Compare: two recipe lists side by side

**Why:** the current compare table is confusing. It lists each material once and leads with percentages, so you cannot see the two recipes or what was changed.

**Goal:** see both full recipes next to each other, line by line, and spot every difference at a glance. Applies to formulas and accords.

## Approaches

1. One merged table, a row per material with A and B columns. Easy to scan across, but does not read as two recipes.
2. **Picked by the owner:** two separate full recipe lists side by side, with materials that have no match listed too. The risk is that matching materials do not line up; the order below solves that.

## Design

- Two lists replace the "Material share delta" table. Each is headed by its formula's name and version.
- Each list starts with **In both**: shared materials, in the same order on both sides, so a material sits on the same line left and right. Largest amount in A first, then by name.
- Below that, each list has **Only in this one**: its materials with no match in the other, largest first. If there are none, it says so.
- **Weights meet in the middle (owner's request).** The left list reads name then weight, the right list reads weight then name, so the two weights of a material are directly next to each other. The difference follows at the far right.
- A row shows the material name, its strength if diluted, its weight in parts (1 part = 1 g), and its percentage in smaller text.
- Shared rows where the amount or strength differs are tinted on both sides. The difference column says how, for example "+5.00" or "10% → 20%". The meaning never relies on colour alone.
- A row whose percentage moved only because the rest of the formula changed is not marked.
- **Move up / down (owner's request).** Only unmatched materials have up and down buttons; shared materials keep their fixed order. An unmatched material moves on its own within its side's "Only in" list, so it can be placed opposite a material on the other side.
- Two unmatched materials placed opposite each other by hand show their weight difference, marked as a manual match. Unmatched materials that merely land on the same line do not.
- **Comment column (owner's request).** Editable, at the far right.
- Each list ends with its total parts and material count.
- Search filters both lists together, so lines stay matched.
- On a phone the lists do not stack, because that would separate the weights. The shared material name goes on its own line with the two weights and the difference beneath it.

## Calls made by the builder

- Comments are the existing per-line comments on the formula or accord sheet, not a separate store. A shared row edits B's comment and shows A's beneath it in small text. An unmatched material edits its own formula's comment, so a manual match has one box per material. Saves on leaving the box. If a material has several lines in one formula, the first line's comment is used. A material that comes only through an accord shows its comment read-only.
- The manual order and matches are remembered per compared pair in this browser only. They never change the formulas. "Reset order" restores the default. Move buttons are hidden while searching.

- Accords inside a formula stay opened up into their materials, as today.
- A strength change counts as a change. Today it reads as "Same".
- Column sorting is removed, because sorting one list would break the matching lines.
- Cost, IFRA, rating, structure and family sections stay below, unchanged.

## Not included

Comparing more than two, editing weights from this page, or changing the comparison on the formula's own page.

## Checks

Tests for: shared order, unmatched materials on each side, strength-only change, untouched dose with a moved percentage, moving an unmatched material, a manual match, reset, and a comment saving to the right formula without changing anything else in it. Then a look at both compare pages at desktop and phone width.
