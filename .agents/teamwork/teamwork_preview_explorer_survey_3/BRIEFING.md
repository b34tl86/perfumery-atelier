# BRIEFING — 2026-10-02T06:05:00Z

## Mission
Investigate Inspired Oils module (bulk delete R3) and Costing Dashboard modal (fixatives & layout R4) in Perfumery codebase.

## 🔒 My Identity
- Archetype: explorer
- Roles: investigation, synthesis
- Working directory: /Users/techadmin/Documents/Perfumery/.agents/teamwork/teamwork_preview_explorer_survey_3
- Original parent: 429bc37e-5348-4733-ab34-31acbe7fb91b
- Milestone: Survey & Architecture Mapping for R3 & R4

## 🔒 Key Constraints
- Read-only investigation — do NOT implement
- Scope limited to R3 (Inspired Oils Bulk Delete) and R4 (Inspired Oils Fixatives & Layout)
- Write output to handoff.md and report back to parent via send_message

## Current Parent
- Conversation ID: 429bc37e-5348-4733-ab34-31acbe7fb91b
- Updated: 2026-10-02T06:05:00Z

## Investigation State
- **Explored paths**:
  - `src/app/inspired-oils/page.tsx`
  - `src/components/InspiredOilsClient.tsx`
  - `src/app/actions/index.ts`
  - `src/db/queries.ts`
  - `src/db/schema.ts`
  - `src/components/LibraryClient.tsx`
  - `src/components/IngredientsClient.tsx`
  - `src/components/icons.tsx`
  - `src/components/ui.tsx`
- **Key findings**:
  - `inspired_oils` table defined in `src/db/schema.ts` with `deletedAt`, no incoming foreign keys.
  - `listInspiredOils` filters `where(isNull(deletedAt))`.
  - Single delete `deleteInspiredOil(id)` in `src/app/actions/index.ts` sets `deletedAt: new Date()`.
  - `bulkDelete(type, ids)` in `src/app/actions/index.ts` only supports `"ingredients" | "formulas" | "accords"`.
  - In `InspiredOilsClient.tsx`, rows currently have no checkboxes; clicking row opens modal. Adding checkboxes with `e.stopPropagation()` and header "Select All" with indeterminate state is clean and follows `LibraryClient` patterns.
  - Bulk delete button can be icon-based (trash SVG) shown when `selected.size > 0` in top bar and/or floating pill.
  - In `CostingDashboard`, search input currently sits inline with Dose and Add button, while fixatives are below. Relocating search input above the fixatives and placing Dose/Add in their own action line improves UX.
  - Quick-select buttons for "Iso E Super" and "Fixateur 505" can check name and call `setAdditiveDose("1")` on click.
- **Unexplored areas**: None for R3 and R4.

## Key Decisions Made
- Fully specified implementation diffs/plans for R3 (Select All, row checkboxes, bulk delete icon action, server action updates) and R4 (visual repositioning of search input above fixatives, auto-filling 1% dose for Iso E Super and Fixateur 505).

## Artifact Index
- DISPATCH.md — Task instructions and dispatches
- progress.md — Liveness heartbeat and step logs
- handoff.md — Final investigation report
