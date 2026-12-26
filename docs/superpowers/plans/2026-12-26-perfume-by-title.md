# Perfume Photo and Description by Title Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [x]`) syntax for tracking.

**Goal:** From a formula's or inspired oil's title, draft a description of the original perfume, link to it on Fragrantica, and keep a photo the owner adds.

**Architecture:** One shared `PerfumeLookup` control calls a server action that asks the configured AIs in turn. Its text goes into the existing Brief or Description box and is saved with the form. Oil photos use the existing attachments table and photo route.

**Tech Stack:** Next.js 16, React, zod, Vercel AI SDK, Drizzle, `tsx --test`.

**Spec:** Agreed in conversation on 2026-12-26; the constraints below record it.

## Global Constraints

- The app never requests a Fragrantica page or picture: their terms forbid automated access (section 5.3). It only shows a link the owner opens.
- The AI answers without web search, in its own words. The screen says it is from memory and must be checked.
- Nothing is saved until the owner saves the form. Text already written is kept; the draft goes below it.
- No database migration and no new dependency. No text under 11px.

## Review Focus

- The AI does not know the perfume: say so, never invent one (Task 1).
- A name such as "Type 55" or "Oud Mood" must not be stripped to nothing or cut inside a word (Task 1).
- Enter in the title box inside the brief form must search, not submit the form (Task 2).
- A file that is not a picture is refused by the server, whatever its name (Task 1).
- The oil's details save but its photo does not: say which part failed (Task 2).

### Task 1: Lookup and photo storage

**Files:** Create `src/lib/perfumeLookup.ts`, `src/app/actions/perfume.ts`, `tests/perfume-lookup.test.ts`. Modify `src/lib/askAssistant.ts`, `src/app/actions/extract.ts`, `src/app/actions/photo.ts`.

**Produces:** `perfumeTitle(name, supplier?)`, `fragranticaSearch(title)`, `Perfume` (zod), `describePerfume(p)`, `failureKind(error)`, `findPerfume(title)`, `saveOilPhoto(oilId, dataUrl | null)`.

- [x] Write the tests, see them fail, implement, see them pass.

### Task 2: The control in both windows

**Files:** Create `src/components/PerfumeLookup.tsx`, `src/components/downscale.ts`. Modify `src/components/FormulaMeta.tsx`, `src/components/InspiredOilsClient.tsx`, `src/app/inspired-oils/page.tsx`.

- [x] Add the lookup above Brief and above the oil's Description; paste or choose a photo in both; show an oil's photo in its window, list and cards.
- [x] Verify in a browser at 1366 px and 390 px with saving blocked, then run types, lint, all tests and a build.

## Changed after first use

- The description goes straight into the text box, with Undo, because a separate Use button was missed and the text was lost.
- The perfumer is left out: three lookups of one perfume named three different people.
- Find photo searches Open Beauty Facts (CC BY-SA) and the owner picks the picture.
