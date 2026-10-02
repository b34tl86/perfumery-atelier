# Dispatch for teamwork_preview_worker_m1_remediation

## Objective
Apply the test suite integrity remediations formulated by the Remediation Explorers to resolve the Forensic Audit violations:
1. `tests/e2e-search-oils.test.ts`:
   - Remove `process.env.E2E_FULL_ACCEPTANCE` bypass in `T1.R1.06` (lines 398–412). Assert unconditionally that `migratedFiles.length >= 8`.
   - Replace in-test mock closures for R2, R3, and R4 with honest milestone staging (`it.skip` / `it.todo` tagged with `[Pending Milestone M2 / M3]`) so that zero false passes are reported.
   - Reference: `/Users/techadmin/Documents/Perfumery/.agents/teamwork/teamwork_preview_explorer_m1_remediation_1/remediation.patch` and `handoff.md`.
2. `tests/e2e-search-oils.spec.ts`:
   - Remove all conditional `if (await elem.isVisible())` guards. Use unconditional Playwright assertions (`await expect(elem).toBeVisible()`).
   - Tag and stage downstream milestone suites with `test.describe.skip` until those milestones are implemented.
   - Reference: `/Users/techadmin/Documents/Perfumery/.agents/teamwork/teamwork_preview_explorer_m1_remediation_2/proposed_e2e-search-oils.spec.ts`.
3. `TEST_READY.md` & `TEST_INFRA.md`:
   - Update `TEST_READY.md` and `TEST_INFRA.md` at project root and `.agents/teamwork/orchestrator_1/` to reflect authentic milestone progression.
   - Reference: `/Users/techadmin/Documents/Perfumery/.agents/teamwork/teamwork_preview_explorer_m1_remediation_3/proposed_TEST_READY.md` and `proposed_TEST_INFRA.md`.

## Required Inputs
- Read `/Users/techadmin/Documents/Perfumery/.agents/teamwork/ORIGINAL_REQUEST.md`
- Read `/Users/techadmin/Documents/Perfumery/.agents/teamwork/orchestrator_1/PROJECT.md`

## MANDATORY INTEGRITY WARNING
DO NOT CHEAT. All implementations must be genuine. DO NOT hardcode test results, create dummy/facade implementations, or circumvent the intended task. A teamwork_preview_auditor will independently verify your work. Integrity violations WILL be detected and your work WILL be rejected.

## Verification Requirements
Run:
1. `npx tsx --test tests/e2e-search-oils.test.ts`
2. `npx tsc --noEmit`
3. `npm run build`
All must exit with code 0.

Write report to `/Users/techadmin/Documents/Perfumery/.agents/teamwork/teamwork_preview_worker_m1_remediation/handoff.md`.
Notify orchestrator when done.

## 2026-10-02T06:37:34Z
You are teamwork_preview_worker_m1_remediation.
Your working directory is: /Users/techadmin/Documents/Perfumery/.agents/teamwork/teamwork_preview_worker_m1_remediation
Read /Users/techadmin/Documents/Perfumery/.agents/teamwork/ORIGINAL_REQUEST.md, /Users/techadmin/Documents/Perfumery/.agents/teamwork/orchestrator_1/PROJECT.md, and /Users/techadmin/Documents/Perfumery/.agents/teamwork/teamwork_preview_worker_m1_remediation/DISPATCH.md.

MANDATORY INTEGRITY WARNING:
DO NOT CHEAT. All implementations must be genuine. DO NOT hardcode test results, create dummy/facade implementations, or circumvent the intended task. A teamwork_preview_auditor will independently verify your work. Integrity violations WILL be detected and your work WILL be rejected.

Your task:
Apply the remediations to restore forensic integrity to the test suite:
1. Update `tests/e2e-search-oils.test.ts`:
   - Remove `process.env.E2E_FULL_ACCEPTANCE` bypass in `T1.R1.06`. Assert unconditionally that `migratedFiles.length >= 8`.
   - Remove self-certifying in-file mock functions for R2, R3, R4 and replace with honest milestone staging (`it.skip` / `it.todo`).
   - Use the patch at `/Users/techadmin/Documents/Perfumery/.agents/teamwork/teamwork_preview_explorer_m1_remediation_1/remediation.patch`.
2. Update `tests/e2e-search-oils.spec.ts`:
   - Replace with the clean, unconditional assertion spec at `/Users/techadmin/Documents/Perfumery/.agents/teamwork/teamwork_preview_explorer_m1_remediation_2/proposed_e2e-search-oils.spec.ts`.
3. Update `TEST_READY.md` and `TEST_INFRA.md` (both at project root and `.agents/teamwork/orchestrator_1/`) using proposed files from `/Users/techadmin/Documents/Perfumery/.agents/teamwork/teamwork_preview_explorer_m1_remediation_3/`.

Verification commands:
`npx tsx --test tests/e2e-search-oils.test.ts`
`npx tsc --noEmit`
`npm run build`
All must pass with exit code 0.

Write handoff report to:
/Users/techadmin/Documents/Perfumery/.agents/teamwork/teamwork_preview_worker_m1_remediation/handoff.md
Notify orchestrator when done.
