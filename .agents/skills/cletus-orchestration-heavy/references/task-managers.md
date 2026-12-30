# Task managers

An optional tier for a run with several separate workstreams. Smaller runs stay flat: the lead directs workers itself, which costs less.

**When.** Only in Team or Full mode with a worker cap of at least 4, and only when scale or isolation clearly warrants it. At most one task manager per slice or ticket, and one tier below the lead. Each one takes a slot under the same cap as other workers. The cap is never multiplied per manager.

**What one does.** It runs under `cletus-orchestration-heavy` with the `task-manager` role and manages one slice. It directs only the verified workers assigned to that slice, asks the lead for staffing or retirements, and returns one evidence-first handoff for the slice. It takes cross-slice conflicts, scope or contract changes, interactive prompts and unresolved blockers to the lead.

**What it never does**

- Claim project ownership: `CURRENT.md`, `run.json` or the `orchestrator` key. Its own checkpoint uses a key such as `task-manager-s1` under `handoffs/`.
- Launch or retire sessions, or change slots.
- Change file or contract ownership without the lead's approval.
- Do the work itself, review its own slice, or waive independent review or testing.
- Commit, push, merge or release.

**Launching.** `plan.cjs task-manager` uses the lead's model order and Low effort. The aliases `astra62`, `sol62` and `terra61` do not apply. `tab.cjs` allows one `task-manager` tab per ticket and rejects duplicates. Ask it to load herdr-core and `cletus-orchestration-heavy`, and to read this page and the [shared worker rules](roles.md).
