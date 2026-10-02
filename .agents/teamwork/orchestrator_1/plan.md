# Plan — UI Search Unification & Inspired Oils Enhancements

## Overview
Implement global `<SearchInput>` component and integrate it across 8+ views/components, add filtering logic to Formula/Accord/Shopping views, add bulk delete for Inspired Oils, and optimize fixative layout/dose auto-population.

## Phase 0: Survey
- Spawn 3 parallel Explorers:
  - Explorer 1: Inspect `src/components/ui.tsx`, `LibraryClient.tsx`, `ShoppingClient.tsx`, `DashboardSearch.tsx`, `ComponentPicker.tsx`, `ImportMaterialPicker.tsx`, `SettingsClient.tsx` (R1 requirements, styling conventions, dark mode IDE aesthetics).
  - Explorer 2: Inspect `FormulaBench.tsx`, `AccordBench.tsx`, `ShoppingClient.tsx` (R2 requirements, state management, normalization safety when filtering components).
  - Explorer 3: Inspect Inspired Oils module: `InspiredOils` table / view, Costing Dashboard modal, delete mutation / API, fixative list layout, Iso E Super / Fixateur 505 buttons (R3 and R4 requirements).

## Phase 1: Architecture & Decomposition
- Synthesize explorer findings into `PROJECT.md` with:
  - Architecture & Code Layout
  - Feature Inventory (complete enumeration of R1, R2, R3, R4)
  - Milestones & Interface Contracts
- Dual Track setup:
  - E2E Testing Track: spawn Test Writer / Test Orchestrator to create comprehensive test harness (`TEST_INFRA.md`, tests, `TEST_READY.md`).
  - Implementation Track: decompose into focused milestones.

## Phase 2: Implementation & Verification Loop
- For each milestone:
  - Spawn Explorer -> Worker -> Reviewer -> Challenger -> Forensic Auditor
  - Gate evaluation: strict AND (all approve, clean audit)
- Final Milestone:
  - Phase 1: 100% E2E test pass (Tiers 1-4)
  - Phase 2: Adversarial coverage hardening (Tier 5)

## Phase 3: Completion & Victory Claim
- Human report to user / parent agent.
