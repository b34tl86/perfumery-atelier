# Dispatch for teamwork_preview_worker_m1 (Milestone 1)

## Objective
Implement Milestone 1:
- F1: Create reusable `<SearchInput>` component in `src/components/ui.tsx`.
- F2: Migrate existing search inputs to `<SearchInput>` in:
  - `src/components/LibraryClient.tsx`
  - `src/components/ShoppingClient.tsx` (BatchPickerModal search)
  - `src/components/DashboardSearch.tsx` (Compositions & Materials panels)
  - `src/components/ComponentPicker.tsx`
  - `src/components/ImportMaterialPicker.tsx`
  - `src/components/SettingsClient.tsx`
  - `src/components/FormulasClient.tsx`
  - `src/components/IngredientsClient.tsx`

## Required Inputs
- Read `/Users/techadmin/Documents/Perfumery/.agents/teamwork/ORIGINAL_REQUEST.md` before starting work.
- Read `/Users/techadmin/Documents/Perfumery/.agents/teamwork/orchestrator_1/PROJECT.md`.
- Read `/Users/techadmin/Documents/Perfumery/.agents/teamwork/teamwork_preview_explorer_survey_1/handoff.md` for exact line-by-line findings and component specification.

## MANDATORY INTEGRITY WARNING
DO NOT CHEAT. All implementations must be genuine. DO NOT hardcode test results, create dummy/facade implementations, or circumvent the intended task. A teamwork_preview_auditor will independently verify your work. Integrity violations WILL be detected and your work WILL be rejected.

## Write Ownership
You exclusively own:
- `src/components/ui.tsx`
- `src/components/LibraryClient.tsx`
- `src/components/ShoppingClient.tsx` (batch picker modal search only)
- `src/components/DashboardSearch.tsx`
- `src/components/ComponentPicker.tsx`
- `src/components/ImportMaterialPicker.tsx`
- `src/components/SettingsClient.tsx`
- `src/components/FormulasClient.tsx`
- `src/components/IngredientsClient.tsx`

Do NOT modify `FormulaBench.tsx`, `AccordBench.tsx`, or `InspiredOilsClient.tsx` in this milestone.

## Verification Requirements
You MUST run:
1. `npx tsc --noEmit`
2. `npm run build`
Both commands must pass with exit code 0.
Document commands and full outputs in your handoff report.

## Deliverables
Write report to `/Users/techadmin/Documents/Perfumery/.agents/teamwork/teamwork_preview_worker_m1/handoff.md`.
Notify orchestrator when done.

## 2026-10-02T06:06:47Z
You are teamwork_preview_worker_m1.
Your working directory is: /Users/techadmin/Documents/Perfumery/.agents/teamwork/teamwork_preview_worker_m1
Read /Users/techadmin/Documents/Perfumery/.agents/teamwork/ORIGINAL_REQUEST.md, /Users/techadmin/Documents/Perfumery/.agents/teamwork/orchestrator_1/PROJECT.md, and /Users/techadmin/Documents/Perfumery/.agents/teamwork/teamwork_preview_worker_m1/DISPATCH.md.

MANDATORY INTEGRITY WARNING:
DO NOT CHEAT. All implementations must be genuine. DO NOT hardcode test results, create dummy/facade implementations, or circumvent the intended task. A teamwork_preview_auditor will independently verify your work. Integrity violations WILL be detected and your work WILL be rejected.

Your task:
Implement Milestone 1:
1. Create <SearchInput> in src/components/ui.tsx following the specification in /Users/techadmin/Documents/Perfumery/.agents/teamwork/teamwork_preview_explorer_survey_1/handoff.md.
2. Replace raw search inputs with <SearchInput> across:
   - src/components/LibraryClient.tsx
   - src/components/ShoppingClient.tsx (BatchPickerModal search)
   - src/components/DashboardSearch.tsx (Compositions and Materials panels)
   - src/components/ComponentPicker.tsx
   - src/components/ImportMaterialPicker.tsx
   - src/components/SettingsClient.tsx
   - src/components/FormulasClient.tsx
   - src/components/IngredientsClient.tsx

Run verification:
`npx tsc --noEmit` and `npm run build`.
Both must pass with exit code 0.

Write your handoff report to:
/Users/techadmin/Documents/Perfumery/.agents/teamwork/teamwork_preview_worker_m1/handoff.md
Update progress.md as you work. When finished, notify the orchestrator with send_message.

