# Readiness check

A read-only report on the current host. Use the same steps independently in each one.

**Change nothing.** Do not install, repair, sign in, or change projects, settings, memory or remote data. Do not start, interrupt or close agents. Do not print credentials, full environment dumps, raw authentication output or private Git author details. If something needs fixing, put it in the report and stop. Setup starts only if the user then asks for it.

## Collect evidence

1. **Host.** Identify the host product, exposed model, OS, working directory, sandbox and approval scope. Label anything hidden as unknown.
2. **Skills.** Find this suite's skills: herdr, herdr-core, herdr-app, the two cletus-orchestration flows, agent-setup and the six worker skills. Report their paths and whether they were discovered or supplied by hand. Workspace discovery inside the skill repository does not prove personal installation, which needs a fresh session elsewhere. In a trusted checkout run `node configure.cjs --show` and `node sync.cjs --check`. Distinguish disabled clients from required but unavailable reviewers. Without a checkout mark sync untested.
3. **Tools.** Run `node "<this skill folder>/scripts/probe.cjs" --inspect` with the actual absolute path. It only looks for tools, and lists under `wrappers` any that Efficient cannot start. Report file execution and local Git as untested. Without `--inspect` it tests both in a temporary folder that it then deletes, so offer that and run it only if the user agrees. If Node is unavailable, do equivalent checks with native tools. A missing PATH entry does not prove that a desktop application is absent. Check versions of Git, gh, Herdr and Node, and only those languages and test tools the project needs.
4. **Companion app, optional.** `~/.cache/herdr-orchestration/autopilot-app.json` names its program once it has been opened. Report PASS if that program exists, otherwise UNTESTED. Do not open it.
5. **Git author.** Check privately that a name and email are set. The full probe uses a temporary identity, so its test commit does not prove this.
6. **Remote access, only for a repository the user names.** Check visibility, permission and default branch with a GitHub connector or `gh repo view OWNER/REPO --json visibility,viewerPermission,defaultBranchRef`, without revealing tokens. Check Git transport separately with a noninteractive `git ls-remote`. If the origin and HEAD are verified, `git push --dry-run --no-verify origin HEAD:refs/heads/BRANCH` is a permitted preview. Never push for real, update tracking refs or trigger hooks. Report actual write access as UNTESTED even if these pass.

## Runtime, for Herdr checks

Run `node scripts/runtime.cjs` from this skill's folder. Both markers require an explicit choice of runtime. Neither marker means no control. Never set markers by hand or start a server to diagnose a missing one.

- **Core:** `node scripts/runtime.cjs --verify-core` checks only the inherited terminal. If both markers are present and Core was chosen, check the inherited address with `hc get`. Require a matching address, live state and independent caller identity. A finished, mismatched, denied or unknown terminal blocks live readiness, which is separate from having the CLI. For Codex recommend a fresh terminal with `codex --no-daemon`.
- **Older TUI:** require HERDR_ENV=1 and follow the herdr skill.
- **Desktop:** use `herdr-app status` and report only whether it can be reached. A missing TUI variable does not mean the desktop is absent.

## Report

Use a table with Capability, Status, Evidence and Next action. Use PASS, FAIL, PARTIAL, REQUIRES APPROVAL or UNTESTED. Include versions, paths, exact failures without sensitive details, and specific commands to fix them. Record each permission boundary separately. A sandbox denial does not prove missing software or a failed sign-in. On Windows, try npm.cmd when PowerShell blocks npm.ps1. Give separate verdicts for worker, lead and release readiness. A host may be ready for local work while live orchestration is unverified.
