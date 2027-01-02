# Transfers and recovery

Read this to change the owner of a role, replace an owner that cannot respond, or repair records that disagree. [Continuity](continuity.md) covers the commands, keys and checkpoints. Changing the lead always needs the user's authorization.

Example after a lead checkpoint at generation 1, once the named transfer is approved and writes stopped.

```json
{
  "action":"offer", "key":"orchestrator", "generation":1,
  "actor":{"host":"codex","session":"run7-lead1"},
  "target":{"host":"claude","session":"run7-lead2"},
  "userApproval":"User approved lead2 for run7 in decision D4",
  "quiescence":"Dispatch paused, shared edits saved, no pending lead commands"
}
```

Checkpoint first, then:

1. **Offer.** Pick a permitted replacement with confirmed capacity. Use the planner, existing worker cap and [tab rules](worker-tabs.md). A receiving session starts as a read-only observer. Stop outgoing writes, flush state, reconcile queued commands and drain affected jobs. Record evidence in quiescence. [Close](core.md#closing-a-worker) the workers that are no longer needed, and list the rest for the new lead. Workers started as your Core children end when your session does, unless they were started with `--outlive-parent`. So before you retire, let each of those finish, or save its handoff and agree with the new lead on a replacement. After offer, neither session may direct the role. An outgoing owner may cancel with action cancel and current generation if acceptance has not committed. No time-based takeover.
2. **Accept.** The named target sends action accept with its own actor, key, current generation, quiescence and verified evidence. Compare the actual Git diff, untracked work, project files, agent identities, jobs, ledger and approvals. Resolve conflicts before acting. Verify review independence and required seats. Keep all previous authors and add each new contributor before accepting their work. Never substitute a different platform for a named review seat. Recheck status after acceptance, notify workers of the new lead and generation, update run.json and checkpoint promptly. Retire only the outgoing owned session after acknowledgment, and only once none of its child workers is still needed.
3. **Recover.** If the owner cannot respond, stop dependent work. Require explicit userApproval for the replacement, verified evidence and quiescence confirming the old terminal, processes and outstanding writes have stopped. If replacing an already nominated target also supply targetStopped evidence. Use action recover with current generation. Silence, idle state or a usage warning alone proves nothing. If safety is unclear, remain read-only.
4. **Reconcile.** The per-key JSON in handoffs is authoritative for ownership. Markdown is a generated view. Compare its generation with status. Preserve run.json for authors, reviews, active workers and approvals. Resolve mismatches against live evidence and user intent before resuming. A failed write may have committed JSON. Read status before retrying. If .ownership-lock remains, never break it based on age. Confirm no writer is active, inspect records and obtain authorization before clearing an abandoned lock. Regenerate stale Markdown with a fresh owner checkpoint after reconciliation.
