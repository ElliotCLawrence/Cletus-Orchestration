# Visible Herdr desktop workers

The default tabs profile uses one named tab per new worker in the lead's current project space, keeping the selected tab and focus unchanged. This covers worker tabs only. Do not create new spaces, change settings, move existing terminals or split panes. Apply this procedure only to tabs. For other layouts see [profile](profile.md). Native tasks, one-shot CLI calls and TUI agents are separate from desktop tabs.

## Launch once

1. Verify the [Core caller](core.md) first. Load herdr-app and check `herdr-app commands`, `herdr-app ls` and `herdr-app status`. Match the verified lead's terminal address to exactly one tab and space on the requested machine. Verify the resolved project root. Do not infer the target from focus. If ambiguous, stale, remote without authorization or unsupported, stop and ask. Never silently start a hidden worker instead.
2. Choose a short unique name like `B2 builder agy r7a` including the ticket, role, platform and run-specific launch ID. Record the intended name, launch ID, existing tabs, space and time in the run ledger before issuing a command. Keep the generated name exactly as returned. Check the ledger and existing tabs for matching workers on resume, including renamed or differently capitalized tabs. Reuse its tab for follow-ups.
3. Use `herdr-app do tab.new` once with **one JSON argument**. Use a proper JSON serializer and pass the result as one argument without shell interpolation. Supply an explicit space ID, absolute folder, name, focus=false, interactive argv array and initial task. Use the [planner](model-selection.md) arguments after the executable. The example below is illustrative, with placeholder values to replace.

```json
{
  "space": "REPLACE_WITH_VERIFIED_SPACE",
  "folder": "REPLACE_WITH_ABSOLUTE_PROJECT_ROOT",
  "name": "B2 builder agy r7a",
  "focus": false,
  "argv": ["agy", "--model", "gemini-helium-medium"],
  "task": "REPLACE_WITH_THE_FULL_DISPATCH"
}
```

   The optional [tab helper](../scripts/tab.cjs) exports a pure Node function. Pass the verified lead record with identityVerified set to true only after independent verification, the fresh layout from herdr-app ls, folder, ticket, launchId, full task and planner request. **Only the head manager launches and retires worker tabs.** Include request.run.active from a fresh live count (including zero, excluding the head manager and the one pending reservation currently being launched, and including all other active task managers, leaf workers and remaining pending reservations against the single global cap—so at cap 7 excluding head a reserved seventh worker launches with `active: 6`, while an unreserved eighth sees `active: 7` and is blocked) and the authorized run settings. `tab.cjs` permits at most one bounded `task-manager` tab per ticket/slice when a global slot is authorized (cap >= 4) while rejecting duplicate `task-manager` tabs for the same ticket and continuing to reject a second `orchestrator` tab. For design-review include seat (codex, claude or agy). Read the returned notes, refresh expired evidence and confirm low capacity before launch. Use only the returned payload field as the app argument. Reconcile against the run ledger even if a tab was renamed. For a verified request, the Node call is `execFileSync("herdr-app", ["do", "tab.new", JSON.stringify(payload)], {encoding:"utf8"})` from node:child_process. Never use shell interpolation.

   Use the task field for initial delivery only. Do not also run hc run, supply a second initial prompt or immediately issue hc send. For Codex include --no-daemon. Never include credentials or untrusted flags. Use the verified executable path if the desktop environment cannot resolve the name.

4. Read the receipt. Reconcile `herdr-app ls` with the original tab set, expected space, launch name, pane and terminal. Check `hc get <terminal>` for the live program, project root, creation time and PID. Record actual parent information. Desktop launches need not be Core children of the lead. Check the actual turn and assignment before declaring success. Report the tab name and address so the user can find the worker.
5. If a command times out or the response is lost, inspect the layout and Core records read-only using that launch ID. Never retry or start a background substitute while the first result is uncertain. Ask the user if ownership, delivery or identity remains unresolved. Leave trust dialogs and approvals for the user.
6. Use Core for messages and bounded waits by verified address. Do not rely on child-only waits or automatic parent reporting for desktop-created tabs. Read the actual handoff. Keep each tab available while work is active, and have the head manager retire completed owned worker or task-manager tabs promptly once accepted and background jobs are reconciled so global slots stay free. At release recheck the receipt, name, PID, creation time, original parent, tab and pane membership. Never close a tab that gained unrelated work or has been taken over. Retire only the owned worker under the existing cleanup policy. Leave any extra UI changes to the user. If the user requests tabs remain open, report them as retained.
