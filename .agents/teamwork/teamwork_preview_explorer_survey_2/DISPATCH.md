# Dispatch for teamwork_preview_explorer_survey_2

## Task
Map codebase architecture and files for Requirement R2 (New Search Integrations in FormulaBench, AccordBench, and ShoppingClient).

## Target Files & Scope
- Read `/Users/techadmin/Documents/Perfumery/.agents/teamwork/ORIGINAL_REQUEST.md`.
- Inspect `FormulaBench.tsx`, `AccordBench.tsx`, and `ShoppingClient.tsx`.
- Examine how Formula components/rows and Accord components/rows are rendered, edited, and how normalizations/totals are calculated.
- Analyze how to introduce local filtering search state using `<SearchInput>` such that:
  - Users can filter visible rows/components by name, CAS, category, etc.
  - Normalizations, totals, formulas, and data edits remain completely intact and unbroken when filtering is active.
- Examine `ShoppingClient.tsx` main view search integration vs category/store filters.

## Output
Write report to `/Users/techadmin/Documents/Perfumery/.agents/teamwork/teamwork_preview_explorer_survey_2/handoff.md`.

## 2026-10-02T05:58:07Z
From parent:
You are teamwork_preview_explorer_survey_2.
Your working directory is: /Users/techadmin/Documents/Perfumery/.agents/teamwork/teamwork_preview_explorer_survey_2
Read /Users/techadmin/Documents/Perfumery/.agents/teamwork/ORIGINAL_REQUEST.md and /Users/techadmin/Documents/Perfumery/.agents/teamwork/teamwork_preview_explorer_survey_2/DISPATCH.md.

Investigate:
1. FormulaBench.tsx: component listing, filtering, editing, calculations, normalization logic, and how local search filtering can be introduced without breaking normalizations.
2. AccordBench.tsx: component listing, filtering, editing, calculations, normalization logic, and how local search filtering can be introduced without breaking normalizations.
3. ShoppingClient.tsx: how the main shopping list view is structured, how items are displayed and filtered, and how the new SearchInput fits into it.

Write your full findings and handoff report to:
/Users/techadmin/Documents/Perfumery/.agents/teamwork/teamwork_preview_explorer_survey_2/handoff.md
Update your progress.md as you work. When finished, notify the orchestrator with send_message.
