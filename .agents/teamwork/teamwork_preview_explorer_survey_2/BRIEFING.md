# BRIEFING — 2026-10-02T06:03:00Z

## Mission
Investigate R2 (New Search Integrations): FormulaBench.tsx, AccordBench.tsx, and ShoppingClient.tsx. Analyze component listing, filtering, calculations, normalization logic, and how local search filtering can be introduced without breaking normalizations, plus main shopping list search integration.

## 🔒 My Identity
- Archetype: explorer
- Roles: investigation, synthesis, handoff
- Working directory: /Users/techadmin/Documents/Perfumery/.agents/teamwork/teamwork_preview_explorer_survey_2
- Original parent: 429bc37e-5348-4733-ab34-31acbe7fb91b
- Milestone: survey / investigation

## 🔒 Key Constraints
- Read-only investigation — do NOT implement
- Target scope: FormulaBench.tsx, AccordBench.tsx, ShoppingClient.tsx
- Output report to /Users/techadmin/Documents/Perfumery/.agents/teamwork/teamwork_preview_explorer_survey_2/handoff.md
- Update progress.md as work proceeds
- Notify orchestrator with send_message when finished

## Current Parent
- Conversation ID: 429bc37e-5348-4733-ab34-31acbe7fb91b
- Updated: not yet

## Investigation State
- **Explored paths**:
  - `src/components/FormulaBench.tsx`
  - `src/components/AccordBench.tsx`
  - `src/components/ShoppingClient.tsx`
  - `src/components/ui.tsx`
  - `src/app/globals.css`
  - `src/components/LibraryClient.tsx`, `ComponentPicker.tsx`, `ImportMaterialPicker.tsx`, `SettingsClient.tsx`, `DashboardSearch.tsx`, `InspiredOilsClient.tsx`
- **Key findings**:
  - `FormulaBench` and `AccordBench` use direct array index mutations (`d[idx] = ...`, `d.filter((_, k) => k !== idx)`, `selected.has(idx)`).
  - To prevent breaking row mutations and deletions, local search filtering MUST wrap components with their original index: `components.map((c, index) => ({ component: c, index })).filter(...)`.
  - Normalization (`normaliseTo`, `normaliseAround`), `totalParts`, `analysis`, and summary footer rows must remain computed across the entire `components` list so ratios and percentages (`pct`) are preserved accurately.
  - `ShoppingClient.tsx` already has an ad-hoc modal search in `BatchPickerModal` (which will be upgraded to `<SearchInput>` for R1), but the main purchasing table currently lacks search filtering completely.
  - In `ShoppingClient.tsx`, adding `<SearchInput>` to the main filter bar right next to the supplier name dropdown filters `filteredNeeds` cleanly across name, CAS, family, supplier, and requirement reasons without altering plan totals.
- **Unexplored areas**: None within the assigned survey scope.

## Key Decisions Made
- Fully documented 5-component handoff report in `handoff.md` with explicit line references and proposed drop-in snippets.
- Preserved all mathematical and state invariants for normalizations and formula batch scaling.

## Artifact Index
- handoff.md — Final investigation and handoff report
- progress.md — Liveness heartbeat and progress tracker
- DISPATCH.md — Incoming dispatches
