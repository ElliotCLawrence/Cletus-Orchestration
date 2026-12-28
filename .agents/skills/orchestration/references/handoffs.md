# Handoffs

For milestone briefs, transfer or recovery use [continuity](continuity.md). The lead keeps one record per run. Update it when scope, ownership, evidence or decisions change. Reconcile it with live work before resuming an interrupted run.

| Ticket | Depends on | Owner and host | Allowed writes | Revision | Criteria | State and evidence |
| --- | --- | --- | --- | --- | --- | --- |
| B2 | B1 interface v2 | Builder, Claude Code | editor view and its unit test | base plus current diff | A1 | Ready after interface review |
| T1 | B1 and B2 | Tester, Antigravity | retry integration test only | integrated candidate | A1 | Waiting for candidate |

Record the launch ID before dispatch. Track the live worker ID, desktop tab and actual parent separately from the role. Include requested and observed model/effort, fallback reasons and unresolved usage limits. Record approvals with their scope. Link findings to the ticket and revision. A worker's handoff means ready for evaluation. Only the lead marks acceptance.

## Example dispatch

> Use agent-builder for run 7, ticket B2 only. Do not delegate. Work in the current repo against design v2, criterion A1. A failed save must retain the draft and allow retry. B1 owns the API. Edit only the editor view and its unit test. Do not commit or push. Report any interface mismatch before changing it. Return changed paths, checks and outcomes, remaining risks and open jobs to the lead.

## Message forms

- **Question** — Run, ticket, blocking decision, evidence, options, recommendation and independent work continuing.
- **Decision** — Owner, answer, affected criteria, revised contract and checks to repeat. Send to all affected workers.
- **Finding** — ID, severity, revision, location, reproduction, expected and observed results, requested fix and recheck.
- **Handoff** — Ticket, revision or diff identity, short evidence-first summary (changed paths, exact checks and outcomes, missing evidence, blockers, active jobs) without duplicate history dumps. Include per-ticket calls/cache/auto-reviews/rework only when already observed from existing evidence.
- **Lesson** — Observation, verified correction, proposed rule, scope, destination and approval status.

Batch compatible frozen revisions for one independent review/test pass and return one consolidated fix pass per revision rather than piecemeal churn.

## Example correction loop

Tester T1 observes that a failed save clears the draft. Lead reopens B2 with finding F1. Builder fixes it and adds a failing-then-passing unit test. Reviewer verifies F1 on the new diff. Tester repeats T1 on the integrated version and checks duplicate submissions. Lead records A1 as passed only when that evidence is available. Learner proposes a reusable lesson only if the test leaves a broader gap.
