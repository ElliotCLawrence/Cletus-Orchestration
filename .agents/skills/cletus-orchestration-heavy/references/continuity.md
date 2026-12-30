# Switching agents without losing the project

For a coordinated project, include local checkpoints in the initial staffing proposal. Ask once if project storage is unclear. For an approved project use the [local workspace](profile.md) under its confirmed root. Keep it local and Git-ignored. If declined, use the agreed tracker or give the user a copyable brief and disclose that automatic recovery from this folder is unavailable. Never store credentials, raw conversations, private reasoning or personal usage details.

## A living project brief

Update the [dashboard fields](dashboard.md) alongside the brief. The lead owns **.orchestration/CURRENT.md**. Write the first checkpoint before delegating. Refresh after a plan change, assignment, significant decision, review, test result, ownership change or blocker, before long work and when pausing. Batch minor updates. The manual frequency setting limits routine updates to user requests. Always checkpoint before an agreed transfer. Keep the brief short and link to details by project-relative path and revision.

| Field | What the next agent needs |
| --- | --- |
| objective | User outcome, scope, constraints, project root |
| plan | Plan of record in project.md, milestone, completed work, dependencies and acceptance IDs |
| design | technical-design.md version, contracts, open design questions |
| revision | Branch, commit, dirty and untracked files, intended ownership and any worktrees |
| progress | What works, what failed, what is blocked and why, plus last check-in timestamp (check first on resume if >15 min overdue) |
| agents | Each role, platform, unique session, ticket, allowed writes, tab or terminal, live jobs and last verified state |
| decisions | decisions.md references, user choices and reasons |
| reviews | All authors, required reviewers, findings, remaining seats and version-specific waivers |
| tests | Commands, results, failing cases, revisions and unverified checks |
| approvals | Scope and evidence of approvals, pending questions, budget and release restrictions |
| next | First safe action, owner, verification step and stop conditions |

Use "none" or "unknown" where accurate. Keep the plan, technical design, decisions and run.json current separately. Workers maintain their own scoped handoffs and report changes to the lead. Only the lead updates shared records. A fresh lead should need the brief, referenced evidence and live checks, without the previous chat.

## Subscription pressure

Check [fresh subscription signals](usage-management.md) at milestones, before long assignments and on a warning. Workers report usage pressure to the lead immediately. Use the smallest remaining percentage across applicable subscription windows on that host. Never use remaining context, token totals, elapsed time or an unrelated model limit. With no reliable data keep milestone checkpoints and allow manual transfer. No background monitor is installed.

| Default remaining | Action |
| --- | --- |
| Above 30% | Continue normally |
| Above 20% through 30% | Prefer another eligible platform for new work |
| 10% through 20% | Checkpoint, finish only a bounded safe step and identify a replacement |
| Above 0% below 10% | Freeze at a safe boundary, offer transfer and verify acceptance |
| 0% or confirmed exhaustion | Use the last confirmed record for recovery if the owner cannot respond |

Apply the planner's usage actions using the active profile. At checkpoint or worse stop assigning new work there, including review seats. Defer unavailable required reviews under the [review protocol](review.md). For worker automatic mode, the lead may replace a worker within approved staffing, access and cost limits. Ask mode requires user consent. Manual waits for a direct request. Always obtain user authorization for lead changes and emergency recovery. An explicit request for a named transfer counts. If no eligible successor is available, save state and report the block.

## Commands and ownership

From the installed cletus-orchestration-heavy skill directory, substitute absolute paths. Initialize once only for an approved project. For existing v2 workspaces without handoffs, start with a verified owner checkpoint. Never initialize a second ledger for the same project.

```sh
node scripts/workspace.cjs init ROOT
node scripts/handoff.cjs template
node scripts/handoff.cjs apply ROOT INPUT.json
node scripts/handoff.cjs status ROOT
```

Fill the template in a private UTF-8 JSON file with a unique filename under the ignored folder. Use one key **orchestrator** for the single head manager (writes `CURRENT.md` and owns project-wide leadership—never create duplicate project ownership) or a stable lowercase role-ticket such as **builder-b1** or **task-manager-s1** (for a bounded task manager slice under `handoffs/`, never `CURRENT.md` or `run.json`). Use a unique session ID per launch, distinct from reusable tab names. First generation is 0. Every successful action increments it. Read status before each action. Supply the current generation and the acting session. Example after a lead checkpoint at generation 1, once the named transfer is approved and writes stopped.

```json
{
  "action":"offer", "key":"orchestrator", "generation":1,
  "actor":{"host":"codex","session":"run7-lead1"},
  "target":{"host":"claude","session":"run7-lead2"},
  "userApproval":"User approved lead2 for run7 in decision D4",
  "quiescence":"Dispatch paused, shared edits saved, no pending lead commands"
}
```

1. **Checkpoint.** Use action checkpoint with all summary fields. Verify owner and generation before every dispatch, edit or external action. A frozen or superseded owner must stop. The helper coordinates cooperating agents. It cannot verify identities, stop processes or grant permission.
2. **Offer.** Pick a permitted replacement with confirmed capacity. Use the planner, existing worker cap and [tab rules](worker-tabs.md). A receiving session starts as a read-only observer. Stop outgoing writes, flush state, reconcile queued commands and drain affected jobs. Record evidence in quiescence. After offer, neither session may direct the role. An outgoing owner may cancel with action cancel and current generation if acceptance has not committed. No time-based takeover.
3. **Accept.** The named target sends action accept with its own actor, key, current generation, quiescence and verified evidence. Compare the actual Git diff, untracked work, project files, agent identities, jobs, ledger and approvals. Resolve conflicts before acting. Verify review independence and required seats. Keep all previous authors and add each new contributor before accepting their work. Never substitute a different platform for a named review seat. Recheck status after acceptance, notify workers of the new lead and generation, update run.json and checkpoint promptly. Retire only the outgoing owned session after acknowledgment.
4. **Recover.** If the owner cannot respond, stop dependent work. Require explicit userApproval for the replacement, verified evidence and quiescence confirming the old terminal, processes and outstanding writes have stopped. If replacing an already nominated target also supply targetStopped evidence. Use action recover with current generation. Silence, idle state or a usage warning alone proves nothing. If safety is unclear, remain read-only.
5. **Reconcile.** The per-key JSON in handoffs is authoritative for ownership. Markdown is a generated view. Compare its generation with status. Preserve run.json for authors, reviews, active workers and approvals. Resolve mismatches against live evidence and user intent before resuming. A failed write may have committed JSON. Read status before retrying. If .ownership-lock remains, never break it based on age. Confirm no writer is active, inspect records and obtain authorization before clearing an abandoned lock. Regenerate stale Markdown with a fresh owner checkpoint after reconciliation.

## Resume from another client

> Use heavy orchestration in this project. Read .orchestration/CURRENT.md and check handoff status, the plan of record, technical design, decisions, live agents and Git changes. Summarize the next safe step. Take over only after verifying ownership and authorization. Preserve existing approvals and outstanding reviews.
