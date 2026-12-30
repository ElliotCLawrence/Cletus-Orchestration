# Herdr coordination

Only act on explicit Herdr requests. Check both markers in the actual execution environment. Never fabricate markers or guess a caller from the focused window.

- Both HC_TERMINAL_ID and HERDR_ENV=1 present — require explicit runtime selection before control. Validate only the selected runtime. Never silently fall back.
- Core marker only — use [Core coordination](core.md) after verifying a matching, live terminal and independent caller identity. The TUI steps do not apply to Core.
- TUI marker only — follow the [TUI steps](tui.md).
- Neither — stop terminal control. Provide setup guidance.

For the desktop tabs setting follow [worker tabs](worker-tabs.md). For a separate explicit window request use herdr-app. Never infer worker authority from a visible window.

## Readiness before dispatch

Before declaring Herdr unavailable, check both runtime markers, CLI availability, executable access and orchestration profile readability. Distinguish missing installations, stale terminal identities and sandbox restrictions. When access is restricted, report the specific missing permissions and recommend a compatible launch configuration. Never silently substitute another orchestration runtime or weaken review requirements.

From the confirmed project folder, run `node "<skills-root>/agent-setup/scripts/client.cjs" codex`. Replace the placeholder with the absolute parent of the loaded cletus-orchestration-heavy skill and use `claude` or `agy` for those clients. This is the same report as `node setup.cjs --check-client codex` in the source checkout. It creates and removes a temporary folder and queries a single inherited Core terminal when unambiguous. Omit it for read-only work. Use the following checks to resolve findings or when the helper is unavailable. Never treat a successful command exit as authorization.

1. Run `node <skills-root>/agent-setup/scripts/runtime.cjs` in the lead's execution environment. Resolve the marker rules above first. For Core alone, repeat with `--verify-core`. A live match still needs independent caller verification. For a finished or mismatched caller, start a fresh session in the intended terminal. Use `codex --no-daemon` for Codex in Core.
2. Check command resolution and access separately for the selected CLI (`hc` or `herdr`) and, for desktop tabs, `herdr-app`. On Windows use `Get-Command` and check the known installation path with `Get-Item -LiteralPath <path> -ErrorAction Stop`. An `ENOENT` from command lookup can coincide with access denied at the actual path. Report both results. A running process alone cannot establish CLI access.
3. Run `node configure.cjs --show` in the trusted orchestration checkout. If access to `~/.config/herdr-orchestration/preferences.json` is denied, keep staffing pending. Never use preview defaults as authorization. Do not print sockets, raw terminal records or personal settings.
4. For Windows Codex access failures, compare `/status` and `/debug-config` with the [Windows troubleshooting guide](https://developers.openai.com/codex/windows/). Check managed restrictions and Windows file permissions before proposing a [permission profile](https://developers.openai.com/codex/permissions/). Identify which tools need read and execute access and which preferences need read access. Keep existing sandbox protections. Recheck in the intended session before dispatch.

