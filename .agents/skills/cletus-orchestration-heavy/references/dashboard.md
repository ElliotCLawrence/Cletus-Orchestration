# Project dashboard

Run in a terminal or a Herdr tab using the installed cletus-orchestration-heavy skill's scripts/dashboard.cjs. For a checkout, start from the repository root.

```sh
node .agents/skills/cletus-orchestration-heavy/scripts/dashboard.cjs --demo
node .agents/skills/cletus-orchestration-heavy/scripts/dashboard.cjs "/path/to/project"
node .agents/skills/cletus-orchestration-heavy/scripts/dashboard.cjs "/path/to/project" --watch
```

Without a path the current directory is the project. Watch refreshes every three seconds in an interactive terminal. Press Ctrl+C to stop. An interrupted update, ownership lock or invalid file produces a warning and the last readable snapshot if available. A one-shot read error exits 2.

This view reads only local records. It neither starts agents nor contacts providers. The timestamp is the modification time of run.json. It cannot establish that an agent is alive. Verify live state and ownership before directing workers. A frozen role is awaiting transfer.

## Maintaining the record

With [local checkpoints](continuity.md) approved, the lead updates the existing .orchestration/run.json at assignments, handoffs and milestones. Preserve policy, design, patches, review evidence and worker identity. Keep each worker's role, ticket, status, task and optional tab and blocker current. Use closed only after retirement. Update the complete list of tasks and remove resolved approvals. Save as one consistent update. Only the lead writes this file.

Example fields to integrate into an existing record, using illustrative IDs and a sample observation time. Do not overwrite the ledger or copy example usage into a project.

```json
{
  "project": "Recipe Manager",
  "workers": [
    {"host":"agy","session":"w7","role":"Builder","ticket":"B1","status":"working","task":"Search by ingredient","tab":"B1 builder agy r7"}
  ],
  "tasks": [
    {"id":"D1","status":"done"},
    {"id":"B1","status":"working"},
    {"id":"T1","status":"blocked","blocker":"Missing sample data"}
  ],
  "approvals": ["Approve import format"],
  "signals": {"observedAt":"2026-01-02T12:00:00Z","hosts":{"codex":{"remaining":[18,70]}}}
}
```

- Progress counts unique tasks marked done divided by all listed tasks. Mark done only after acceptance. An absent or empty task list means unknown. Completed workers do not imply completed tasks.
- Worker slots count all non-closed entries in `workers`, including reserved slots but not the lead, against the effective cap (`runCap.maxWorkers` when a valid top-level `runCap` is recorded outside `policy`, otherwise `policy.maxWorkers`). Raises above `policy.maxWorkers` require non-empty `runCap.approval` or the dashboard flags a pending check and enforces `policy.maxWorkers`.
- The ledger supplies pending review checks against its saved policy. Use workspace.cjs status to compare your personal profile before resuming. Handoff records supply owners, generations and transfers. Session labels and task names should be suitable for display.
- Include signals only if the user permits recording brief local [usage observations](usage-management.md). Store no credentials, account details or raw transcripts. Use the oldest observation time. Clear observations at reset. Unknown, expired or future readings cannot establish capacity. The planner uses the lowest applicable percentage and the project's saved handoff thresholds.
- When using `scripts/status.cjs --receipts .orchestration/run.json`, each active worker entry needs real Core receipt fields (`address`, `coreName`, `parent`, `pid`, `created_ms`). `tab`/`name` are desktop tab labels, not Core terminal names; `closed` workers and `pending` reservations without an address are skipped (reported in `skippedClosed`/`skippedPending`), while any other entry without a valid address exits `2`. `scripts/closing.cjs` also checks `closed` workers, so keep their receipts. Workers outside Core have `"transport":"tui"` or `"native"` instead, and `status.cjs` counts them in `skippedOutside`.
- When a project has no approved records, keep it that way. Offer the demo or a read-only status summary instead of initializing files.
