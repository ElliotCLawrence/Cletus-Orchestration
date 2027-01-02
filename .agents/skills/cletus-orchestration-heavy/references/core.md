# Core workflow

Use the herdr-core skill and its official manual. For visible window requests separately load herdr-app. Use the older herdr skill only for TUI work. Record the chosen transport in the run ledger.

1. Confirm caller identity before creating workers. Check the current shell's HC_TERMINAL_ID and use `hc get <address>`. Require a live matching address and independent identity evidence as described in herdr-core. A finished parent may still accept launches, leaving children with no reliable return address. If the caller is uncertain stop and report. Never pick a likely-looking entry from a list.
2. **Desktop launches under the tabs setting** use [one visible tab per worker](worker-tabs.md) and the [model plan](model-selection.md). The app creates the terminal. Skip the background examples below. For standalone Core or explicit background work, review `hc templates`. Use a suitable interactive template or a directly installed executable. Capture the project root and worker assignment in the initial request. Examples below use PowerShell variables for an existing approved root and a literal dispatch string. Pick only the clients required. Replace the example flags with the selected model and effort arguments and include --no-daemon exactly once for Codex. Check installed CLI help for supported arguments.

   ```powershell
   hc run --bg --name r7-review --cwd "$root" -- claude --model claude-opus-5-6 --effort high "$dispatch"
   hc run --bg --name r7-test --cwd "$root" -- agy --model gemini-helium-medium --prompt-interactive "$dispatch"
   hc run --bg --name r7-build --cwd "$root" -- codex --no-daemon --model gpt-6.3-astra -c model_reasoning_effort=high "$dispatch"
   ```

   Begin each assignment with the runtime, ticket, role and resolved root. Ask the worker to load herdr-core and its assigned agent-* role skill, confirm the root, return evidence and outstanding jobs, and never launch or retire sessions or approve another agent's prompts. Prefer an answer in its own terminal, which you collect with `hc read`. Include the verified lead address literally for a final `hc send` only when needed and permitted. Do not direct reports to an unverified terminal.
3. Record the [slot reservation](profile.md#counting-slots) before launch, then the launch receipt, parent, PID, creation time, address and name. Check `first_message.sent` (and `reason` when `false`) where present, and run `hc read --lines 0 <address>` early after launch to confirm the prompt submitted and advanced the turn (not left as a pasted draft or blocked on a prompt). Do not resend a possibly delivered task.
4. Follow the [bounded check-ins and stall handling](#bounded-check-ins-and-stall-handling) procedure below during active work, after every send and at handoffs. Before any `hc send <address> "<message>"`, verify identity, readiness and absence of unsent drafts or interactive prompts, then run `hc read --lines 0 <address>` early after sending to confirm the message submitted and advanced the turn. Never use force. Verify a new response on that same worker. For visible tabs use the exact terminal address, never assume a parent relationship. Wait for actual test evidence even if the host looks idle.
5. When a worker's work is accepted, [close it](#closing-a-worker).

## Closing a worker

This is the one rule for when and how a worker ends, whatever it runs in. Only the lead does it, and only for workers this run launched.

**When.** Close a worker as soon as its handoff is accepted and no fix pass or retest for that ticket is waiting for it. Keep a Builder until its change clears review and testing, because fixes go back to the same session. If its slot is needed for the Reviewer or Tester, as in Pair, save its handoff and close it first. Then a new Builder gets any fixes under its own handoff key, such as **builder-b1-2**, and both stay recorded as authors. Close a Reviewer or Tester once its final verdict is recorded. Idle is not finished: a worker that stopped without a handoff needs a [check-in](#bounded-check-ins-and-stall-handling) first. Close a replaced or canceled worker after saving what it has. If the user wants one to stay, record their words as `keepOpen` on its entry in `run.json`.

**After a change of lead.** Workers that an earlier lead started are not yours to end on your own. Once you own the run, name them to the user and ask before closing them.

**How.** These steps are for Core and its tabs. For the older TUI follow [its cleanup](tui.md). For your client's own subagents, end each one the way your client documents, and confirm that it is no longer listed as running or waiting. If your client cannot end one, tell the user instead of calling it closed. Record `"transport":"tui"` or `"native"` on these workers, because they have no Core address to check.

1. Save its handoff and confirm it has no unfinished jobs, unsaved edits or open prompt.
2. Compare the launch receipt with `hc get <address> --json`: PID, creation time, parent and name. For a tab, check that it still holds only this worker. If anything differs, leave it open and tell the user.
3. Run `hc kill <address>`, confirm that it exited, then run `hc rm <address>`. An agent that quit by itself can leave its shell open, so do this even if the client has already exited.
4. Confirm that `hc get <address>` says `not_found` and, for a tab, that `herdr-app ls` no longer lists it. Only then set `closed` in `run.json` and free the slot.

If it has already ended, skip `hc kill`. If `hc get` already says `not_found`, for example after an interrupted cleanup, there is nothing to end: save what is left of its handoff, check that no tab is left and mark it `closed`.

If a step fails, leave the entry as it is and report the worker. Never close user windows or unrelated terminals.

**Before finishing.** From this skill's folder, `node scripts/closing.cjs ROOT` compares `run.json` with what Herdr has open. It changes nothing. Exit 0 means nothing is left open, 1 means the workers under `open` still need closing or checking, and 2 means the input is invalid. A closed worker that cannot be looked up, such as one on another computer or from an older record without an address, counts only with a `closedEvidence` note saying how you checked that it is gone. Those are listed under `byHand`. Never write that note from memory. `notRecorded` lists other agents in the project folder. They may be the user's own, so mention them and never close them without asking.

## Bounded check-ins and stall handling

- **Cadence (no unattended automation):** While active managed work is running and the lead's turn is open, perform bounded progress/blocker check-ins at ~15-minute intervals using separate bounded `hc wait` calls (`hc wait <address>` or `hc wait --children all` when appropriate). Check **earlier** right after launches or `hc send` follow-ups, at handoffs, or on a reported blocker.
- **Grouped read-only status check:** Run one invocation of `node scripts/status.cjs --receipts FILE` (or `--targets t1y,t1z` when unverified; optional `--max 1..32`) to reduce IPC approval overhead. Read `ok`, `attention`, and every worker's `status`, `state`, and `firstMessageSent`. `status.cjs` checks local alphanumeric addresses and Core receipt fields (`name`, `parent`, `pid`, `created_ms`, nullable `name`/`parent`, nested `status.state`), skips `closed` workers and `pending` reservations without an address in `run.json` (`coreName` is Core terminal name; `name` is desktop tab name; reported in `skippedClosed`/`skippedPending`, workers with `transport` `native` or `tui` are counted in `skippedOutside`, while any other entry without a valid address exits `2`), prints no history, sockets or raw records, performs no approvals or writes, and fails closed with exit `1` and an `attention` entry whenever any worker is `blocked`, `error`, `firstMessageSent: false`, unexpectedly `finished`, receipt-mismatched, or unavailable (exit `0` ok, `2` invalid input).
- **Screen and draft checks:** Receipt and status checks do not prove caller identity, task completion or absence of pasted unsent drafts. Run `hc read --lines 0 <address>` right after a launch or `hc send`, for every worker listed in `attention`, and for any `idle` worker that has not returned a handoff. Avoid duplicate history dumps once the screen is verified.
- **Prompt escalation:** If `attention` or `hc read --lines 0` shows a permission, trust, sandbox or login prompt, stop and tell the user which worker it is and the exact prompt.
- **Finished turns that ask something:** Core reports `done` or `idle` both for a finished job and for a question asked in an ordinary message. Read the end of the reply before treating a worker as finished, and pass open questions to the user.
- **Relayed approvals:** A worker may refuse an approval that arrives through another agent, and it is right to. Do not argue, reword it as the user or hide where it came from. Ask the user to reply in that worker's own terminal or in the desktop app. To avoid the delay, get approvals before dispatch where possible, and let the session that asks the user be the one that acts.
- **Record and resume:** Record the last check-in timestamp in the run ledger or brief (`CURRENT.md`). On resume or after a turn gap, check whether more than 15 minutes have elapsed since the last check-in; if overdue, run a grouped `status.cjs` check (and `hc read --lines 0` on any `attention` or idle-without-handoff worker) before launching or sending new work.
