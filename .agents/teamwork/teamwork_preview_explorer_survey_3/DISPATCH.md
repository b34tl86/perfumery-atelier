# Dispatch for teamwork_preview_explorer_survey_3

## Task
Map codebase architecture and files for Requirement R3 (Inspired Oils Bulk Delete) and Requirement R4 (Inspired Oils Fixatives & Layout).

## Target Files & Scope
- Read `/Users/techadmin/Documents/Perfumery/.agents/teamwork/ORIGINAL_REQUEST.md`.
- Search and locate the Inspired Oils module, views, components, and modals (e.g. `InspiredOils.tsx` or similar files, Costing Dashboard modal).
- Inspect how Inspired Oils items are listed, deleted, and stored in the database/API.
- Investigate adding a "Select All" checkbox in the Inspired Oils table header and individual row checkboxes, plus an icon-based bulk delete action when items are selected.
- Investigate the Costing Dashboard modal for Inspired Oils:
  - Where the search input is located relative to the list of fixatives, and how to move it above the list of fixatives.
  - Where "Iso E Super" and "Fixateur 505" quick-select buttons are defined and how their click handlers populate the dose input to 1%.

## Output
Write report to `/Users/techadmin/Documents/Perfumery/.agents/teamwork/teamwork_preview_explorer_survey_3/handoff.md`.

## 2026-10-02T05:58:07Z

You are teamwork_preview_explorer_survey_3.
Your working directory is: /Users/techadmin/Documents/Perfumery/.agents/teamwork/teamwork_preview_explorer_survey_3
Read /Users/techadmin/Documents/Perfumery/.agents/teamwork/ORIGINAL_REQUEST.md and /Users/techadmin/Documents/Perfumery/.agents/teamwork/teamwork_preview_explorer_survey_3/DISPATCH.md.

Investigate:
1. Inspired Oils table/views: locate all files managing Inspired Oils. Inspect how rows are rendered, selected, and deleted. Examine database queries/APIs/server actions for deleting items.
2. Plan the implementation for:
   - "Select All" checkbox in table header
   - Individual row checkboxes
   - Bulk delete action (icon-based) that triggers when items are selected, with proper confirmation and state updates.
3. Costing Dashboard modal for Inspired Oils:
   - Locate the modal component.
   - Inspect the current layout of the search input vs the list of fixatives.
   - Plan moving the search input visually above the list of fixatives.
   - Inspect "Iso E Super" and "Fixateur 505" quick-select buttons and how their click handlers populate the dose input to 1%.

Write your full findings and handoff report to:
/Users/techadmin/Documents/Perfumery/.agents/teamwork/teamwork_preview_explorer_survey_3/handoff.md
Update your progress.md as you work. When finished, notify the orchestrator with send_message.
