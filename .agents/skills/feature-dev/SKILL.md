---
name: feature-dev
description: Guided 7-phase feature development workflow with codebase exploration, clarifying questions, architecture design, implementation, and quality review. Use when developing new features or planning major changes.
---

# Feature Development Workflow

Guided feature development with deep codebase understanding, explicit architecture design, and quality review.

Follow a systematic 7-phase approach: understand the codebase deeply, identify and resolve all underspecified details, design elegant architectures with trade-offs, implement with precision, and verify quality.

## Core Principles

- **Ask clarifying questions**: Identify all ambiguities, edge cases, and underspecified behaviors. Ask specific, concrete questions rather than making assumptions. Wait for user answers before proceeding with implementation.
- **Understand before acting**: Read and comprehend existing code patterns, boundaries, and abstractions first.
- **Simple and elegant**: Prioritize readable, maintainable, architecturally sound code adhering to existing project standards.
- **Track progress**: Explicitly state phases and checklist items as you progress.

---

## Phase 1: Discovery

**Goal**: Understand what needs to be built.

1. Clarify the user request:
   - What problem is being solved?
   - What should the feature do?
   - Are there specific constraints, dependencies, or conventions?
2. Summarize understanding and confirm with the user before proceeding.

---

## Phase 2: Codebase Exploration

**Goal**: Understand relevant existing code and patterns at both high and low levels.

1. Trace through the codebase:
   - Identify entry points (APIs, UI components, server actions, database schema).
   - Map existing architecture layers (presentation → business logic → persistence).
   - Find similar or related existing features to follow established patterns.
2. Read the key files to build deep context.
3. Present a concise summary of findings, architectural touchpoints, and existing patterns discovered.

---

## Phase 3: Clarifying Questions

**Goal**: Fill in gaps and resolve all ambiguities before designing.

1. Review findings against the feature requirements.
2. Identify underspecified aspects:
   - Edge cases & validation rules
   - Error handling & feedback states
   - Scope boundaries & backwards compatibility
   - Performance or UI/UX preferences
3. Present all questions to the user in a clear, organized list and confirm decisions.

---

## Phase 4: Architecture Design

**Goal**: Formulate clean implementation approaches with clear trade-offs.

1. Evaluate viable implementation approaches:
   - **Minimal Changes**: Smallest footprint, maximum reuse.
   - **Clean Architecture**: Optimal maintainability, clean abstractions.
   - **Pragmatic Balance**: Fast, high-quality, seamless integration.
2. Formulate a decisive architecture blueprint specifying:
   - Components & files to create or modify
   - Data flow and state management
   - Step-by-step build sequence
3. Share the proposed approach and trade-offs with the user.

---

## Phase 5: Implementation

**Goal**: Build the feature following the chosen architecture.

1. Verify prerequisites and read all target files.
2. Implement changes methodically in logical sequence.
3. Follow project conventions strictly (e.g. Next.js, React 19, Tailwind CSS, Drizzle ORM).
4. Maintain clean, well-commented code that preserves existing comments and docs.

---

## Phase 6: Quality Review

**Goal**: Ensure code is simple, correct, type-safe, and adhering to conventions.

1. Verify:
   - Functional correctness and edge-case handling.
   - Simplicity, DRY principles, and readability.
   - Type-safety and build integrity (`npm run build` / linting).
2. Report verification results and address any issues found.

---

## Phase 7: Summary

**Goal**: Document what was accomplished.

1. Summarize:
   - What was built and key decisions made.
   - Files created or modified.
   - Next steps or verification instructions for the user.

