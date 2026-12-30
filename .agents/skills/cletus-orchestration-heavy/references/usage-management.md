# Adaptive usage management

The default is Adaptive with a Balanced starting point. Select balanced in the personal profile for fixed preference order. All strategies respect author exclusions, availability, exhausted capacity, explicit host requirements and supported effort. A role's ordered aliases represent the team's preferred tradeoff among suitability and cost. They are not a price list.

## Use only observed signals

Use the client's current quota display, an explicit rate-limit response or the user's current report. Never infer a remaining percentage from session length, compare unrelated providers' units, or ask for credentials. Refresh at milestones, warnings and before long assignments. Omit missing data.

The optional --signals file is a short-lived snapshot supplied by the lead. Use a trusted location outside the repository. Avoid saving raw account data. Use a current timestamp with timezone instead of the illustrative date below.

```json
{
  "observedAt": "2026-12-27T05:00:00Z",
  "hosts": {
    "codex": { "available": true, "quota": "low", "remaining": [24, 83] },
    "claude": { "quota": "unknown" },
    "agy": {
      "available": true, "quota": "ok",
      "models": {
        "gemini-helium": ["low", "medium", "high", "xhigh"],
        "gemini-4-neon": ["low", "medium", "high", "xhigh"]
      }
    }
  }
}
```

- Use the oldest observation time in the snapshot. Older than maxAgeMinutes (default 15 minutes) or future observations are ignored. Recheck before dispatch. A stale report does not lift an explicit user restriction. Malformed input stops planning.
- available=false means unavailable to this task. Quota is ok, unknown, low (provider warning or user says conserve) or exhausted (usage blocked). If a limit is model-specific, remove only the affected combination from the eligible models. The optional models object is an allowlist of configured base IDs and supported efforts for that host. Omit the object if unverified. An empty object excludes all models there.
- Balanced and Adaptive lead defaults to `gpt-6.3-astra` Low (`astra`); optional explicit `--prefer astra62|sol62|terra61` (`gpt-6.2-astra`, `gpt-6.2-sol`, `gpt-6.1-terra`, Low) applies only to `orchestrator` under Adaptive (Balanced ignores `--prefer`) and never affects other roles. For context hygiene, use short handoffs, milestone batches within the shared contract, compact decision/evidence checkpoints, bounded waits, minimal terminal tails, and no repeated raw logs. Propose fresh lead context at milestones only with user approval. Never waive required reviews or bypass approvals, and verify the actual launch model and effort.
- Adaptive defers low-quota hosts when an eligible alternative exists. Missing data preserves Balanced order without claiming capacity. Avoid optional agents under pressure. If only a low-quota host can fill a required seat, check capacity and keep its work focused. If exhausted, complete the available reviews and follow the missing-review procedure.
- For an equivalent task, use --prefer only when supported by a verified outcome in this run or previously approved guidance. It breaks ties within eligible capacity, never overrides a blocked seat. The Learner may propose updating the role order or efforts after comparing correctness, rework and observed usage. Ask before saving any lesson or policy change.

## Subscription windows

Use remaining for an array of current remaining percentages for applicable subscription windows on one host. For example, [24, 83] means the tighter window has 24 percent left. Omit the array when unknown. Never include context percentages. Use the oldest observation timestamp and discard a snapshot after any window resets. Never assume that a reset restored capacity. Apply host-wide limits only to the relevant host.

Run `node scripts/plan.cjs orchestrator --signals SNAPSHOT.json` from the skill folder. Read usage for each enabled host, even when no worker is planned. Follow [continuity](continuity.md) for prefer-other, checkpoint, transfer and recover. Explicit exhaustion takes precedence. At or below the preparation threshold the planner withholds new assignments. Low percentage warnings favor alternatives across strategies. Use `node configure.cjs --handoffs` in the trusted checkout to change the thresholds and automation preferences.

## Report

Keep one short ledger row per worker with ticket, role, host, requested and actual model/effort, observed quota if known, substitution reason and outcome. When already available from existing evidence, also note per-ticket calls, cache hits, auto-reviews and rework counts—never collect raw logs, account data, or extra workers just to produce metrics. Summarize unusual escalations, blocked work and remaining risks. Do not run another agent just to produce this accounting.
