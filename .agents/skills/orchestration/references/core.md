# Core workflow

Use the herdr-core skill and its official manual. For visible window requests separately load herdr-app. Use the older herdr skill only for TUI work. Record the chosen transport in the run ledger.

1. Confirm caller identity before creating workers. Check the current shell's HC_TERMINAL_ID and use `hc get <address>`. Require a live matching address and independent identity evidence as described in herdr-core. A finished parent may still accept launches, leaving children with no reliable return address. If the caller is uncertain stop and report. Never pick a likely-looking entry from a list.
2. **Desktop launches under the tabs setting** use [one visible tab per worker](worker-tabs.md) and the [model plan](model-selection.md). The app creates the terminal. Skip the background examples below. For standalone Core or explicit background work, review `hc templates`. Use a suitable interactive template or a directly installed executable. Capture the project root and worker assignment in the initial request. Examples below use PowerShell variables for an existing approved root and a literal dispatch string. Pick only the clients required. Replace the example flags with the selected model and effort arguments and include --no-daemon exactly once for Codex. Check installed CLI help for supported arguments.

   ```powershell
   hc run --bg --name r7-review --cwd "$root" -- claude --model claude-opus-5-6 --effort high "$dispatch"
   hc run --bg --name r7-test --cwd "$root" -- agy --model gemini-helium-medium --prompt-interactive "$dispatch"
   hc run --bg --name r7-build --cwd "$root" -- codex --no-daemon --model gpt-6.3-astra -c model_reasoning_effort=high "$dispatch"
   ```

   Begin each assignment with the runtime, ticket, role and resolved root. Ask the worker to load herdr-core and its assigned agent-* role skill, confirm the root, return evidence and outstanding jobs, and never delegate. Include the verified lead address literally for a final hc send or explicitly request an in-terminal answer for collection with hc read. Do not direct reports to an unverified terminal.
3. Record launch receipt, parent, PID, creation time, address and name. Check first_message.sent where present. Confirm delivery from the actual result or turn advancement. If a worker is blocked, inspect its screen and ask before any approval. Do not resend a possibly delivered task.
4. Use a single bounded `hc wait <address>` per call or wait for owned children with `hc wait --children all` when appropriate. Check `hc read --lines 0 <address>` and the returned handoff. For follow-ups verify identity, readiness and absence of drafts, then use `hc send <address> "<message>"`. Never use force. Verify a new response on that same worker. For visible tabs use the exact terminal address, never assume a parent relationship. Wait for actual test evidence even if the host looks idle.
5. After acceptance, recheck ownership and outstanding work. For these workers only, follow the Core manual to release them with `hc kill <address>` and then `hc rm <address>` after confirming exit. Verify cleanup and report any retained jobs. Do not alter user windows or unrelated terminals.
