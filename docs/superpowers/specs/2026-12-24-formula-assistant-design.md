# Formula Assistant — Design

Date: 2026-12-24 · Status: draft for owner approval

## Intent

Today the AI only looks up materials and scans documents. It never sees a formula. The owner wants to ask about the formula on screen ("make it fresher", "why is it weak after 2 hours", "make it cheaper") and get changes they can use.

Success: on a real formula, the owner asks a question, understands the answer, ticks the changes they like, sees what those changes do to cost, IFRA and the pyramid, applies them, and saves.

## Decisions the owner made

- The formula assistant comes first. Recreating perfumes, filling the library and repairing today's AI are separate plans.
- **The owner approves each change.** The AI only suggests. Nothing changes on the sheet until ticked and applied, and nothing is saved until **Save formula**.

## Behaviour

1. A grey **Ask AI** button in the formula header opens a panel at the top of the side column. Closing and reopening it keeps the answer.
2. Five ready questions: `Make it fresher`, `Make it last longer`, `Make it cheaper`, `What is out of balance?`, `Replace what is out of stock`. Or type a question, up to 1000 characters.
3. The AI sees the sheet **as it is on screen**, unsaved edits included; the brief, notes and latest 5 evaluations; the app's own figures; and every material that is owned, not deleted, not archived and in stock.
4. The answer is plain text plus a list of changes: set a line's parts or dilution, add a material, remove a line. Each has a reason. All start unticked.
5. For the ticked changes the panel shows before → after for cost per gram, IFRA, top / heart / base and fade hour. **The app calculates these, never the AI.** Going over an IFRA limit is shown in the danger colour, naming the material.
6. **Apply** changes the sheet and offers **Undo** until the sheet is next edited.
7. If the sheet changed after the question was asked, Apply is off and the panel says `The sheet changed since this answer. Ask again.`
8. Follow-up questions remember the last 3 exchanges. The conversation is not stored; leaving the page clears it.

## Rules

- The AI may only use materials on its list and strengths the owner keeps. Anything else is dropped, and the panel says how many suggestions were left out.
- A material with no IFRA limit on file is described to the AI as `no limit recorded`, never as unrestricted.
- Providers are tried in the existing order (`getAICandidates`). The panel names the model that answered.
- Failures come back as `{ ok: false, error }`, not thrown: Next hides thrown messages in production.
- The panel says, before anything is sent: `Sends this formula, its notes and your in-stock material list to your AI provider.` Supplier names, API keys and other formulas are never sent.

## Non-goals

Accords page, inspired oils, buying suggestions for materials not owned, stored conversations, streaming answers, automatic saving, database changes.
