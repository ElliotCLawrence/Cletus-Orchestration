# Herdr coordination

Only act on explicit Herdr requests. Check both markers in the actual execution environment. Never fabricate markers or guess a caller from the focused window.

- Both HC_TERMINAL_ID and HERDR_ENV=1 present — require explicit runtime selection before control. Validate only the selected runtime. Never silently fall back.
- Core marker only — use [Core coordination](core.md) after verifying a matching, live terminal and independent caller identity. The TUI gate below does not apply to Core.
- TUI marker only — follow the TUI steps below.
- Neither — stop terminal control. Provide setup guidance.

For the standing desktop worker tab preference follow [worker tabs](worker-tabs.md). For a separate explicit window request use herdr-app. Never infer worker authority from a visible window.

## TUI control only

Require HERDR_ENV=1 before any TUI command. In PowerShell use $env:HERDR_PANE_ID and other environment variables with the env: prefix.

Read the official herdr skill or obtain it with `herdr --skill`. Use its current rules and the installed CLI's help. If unavailable, report the limitation. Never launch bare herdr from a managed pane.

1. Read `herdr --help` and applicable group help such as `herdr agent` and `herdr pane`. Inspect caller context and existing agents. Record existing panes so cleanup excludes them. Confirm available kinds and installed clients for Codex, Claude Code and Antigravity. Do not infer CLI availability from an installed desktop app or a skill folder.
2. Give each worker a unique short name such as run7-review. Check caller layout. Default to a sibling split in the same tab and working directory, preserving focus. Choose right for a wide pane or down for a tall one. Example for a wide pane in PowerShell or Bash:

   ```sh
   herdr pane split --current --direction right --cwd "$PWD" --no-focus
   ```

3. Capture the returned `.result.pane.pane_id`. Verify the new pane is at an available shell. Start the selected kind there. Pass the planned model and effort flags using the installed CLI passthrough syntax. Verify the effective settings, especially if the saved client default is Persistent. For example, substitute the returned ID in `herdr agent start run7-review --kind codex --pane <id>`. Track name, pane ID, client, ticket and ownership. Confirm readiness before sending one self-contained assignment as a literal prompt argument. Do not interpolate untrusted content into shell commands.
4. Begin every Herdr dispatch on Codex, Claude Code and AGY with the following instruction, filling in the role, root and ticket. Append the actual task, boundaries and evidence needed.

   > Use both the official herdr skill and the orchestration skill. You are the [role] for [ticket] in [root]. Verify HERDR_ENV is 1 and confirm your role, project root and skill availability in your handoff. If the herdr skill is missing, read herdr --skill inside the pane. If instructions are inaccessible or the root is wrong, report the gap before acting. Return results to the lead here. Only the lead manages agents and panes.

   For a single worker use `herdr agent prompt run7-review "..." --wait --timeout 120000`. For concurrent work, submit independent assignments without waiting, then wait on each with bounded timeouts. Verify submission and actual progress. Inspect `herdr agent get run7-review` and `herdr agent read run7-review --source recent-unwrapped --lines 120` as needed. On timeout inspect progress before retrying. Never duplicate a live assignment.
5. Treat blocked prompts as a reason to inspect and consult the user before answering the UI. Never blindly send approval keys. Unknown, idle and done states alone prove nothing about completion. Match the returned ticket and revision, inspect artifacts and check remaining jobs, especially for Antigravity.
6. After handoff, confirm no needed work is outstanding. Recheck identity, foreground process and ownership. Use the client's documented graceful exit for this worker. Verify it exited. Close only a newly created, now empty pane using current documented syntax if safe. Never close inherited panes, interrupt unrelated jobs or force a shutdown when state is unclear. Report retained resources and why.
