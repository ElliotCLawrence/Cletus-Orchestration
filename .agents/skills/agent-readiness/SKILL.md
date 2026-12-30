---
name: agent-readiness
description: Checks whether a Codex, Claude Code or Antigravity session can work on a Herdr team. Use for a readiness report, skill discovery check or comparison of agent environments before a project. Does not install software or launch workers.
---

# Agent readiness

Assess the current host only. Use the same protocol independently in each host. Do not change existing projects, settings, memory or remote data. Do not start, interrupt or close agents. Do not print credentials, full environment dumps, raw authentication output or private Git author details.

## Collect evidence

1. Identify host, exposed model, OS, working directory, sandbox and approval scope. Label anything hidden as unknown. Distinguish the host product from the underlying model.
2. Locate the six base skills (herdr, herdr-core, herdr-app, cletus-orchestration-heavy, agent-readiness and agent-setup) plus the six worker skills listed in cletus-orchestration-heavy/references/roles.md, and the optional cletus-orchestration-efficient skill. Check the current profile with node configure.cjs --show in a trusted checkout. Distinguish disabled clients from required but unavailable reviewers. Read cletus-orchestration-heavy and the applicable runtime skill and the latter's supporting references. Report their paths and whether they were actually discoverable or supplied manually. Identify the seven roles and each handoff. For a trusted checkout (usually ~/git/Cletus-Orchestration-Suite), run `node sync.cjs --check` from that checkout. Report this host's status separately from the other hosts. Without a checkout mark sync untested.
3. Run `node "<this skill folder>/scripts/probe.cjs"` using the actual absolute path. The probe checks tool availability and uses a disposable directory for file execution and local Git operations. Inspect its JSON. If Node is unavailable, perform equivalent checks with available native tools. Avoid guessing that a missing PATH entry means a desktop application is absent. Verify versions of available Git, gh, Herdr, Node, npm, Python, Rust, Cargo, .NET and relevant project test tools using their version options. Identify optional tools separately from project blockers. The Cletus Orchestration desktop app is one of these. `~/.cache/herdr-orchestration/autopilot-app.json` names its program once it has been opened. Report PASS if that program exists, otherwise UNTESTED and optional. Do not open it.
4. For explicit Herdr checks use the runtime rules below. Describe supported launch, delivery, waiting and cleanup from the applicable manual. Do not launch workers during readiness.
5. Check the presence of Git author name and email privately. The probe uses a temporary identity, so a successful test commit does not prove real author configuration. For the authorized repo (default ElliotCLawrence/Cletus-Orchestration-Suite), check CLI authentication without revealing tokens. Prefer the GitHub connector when available for repository visibility, push permission and main head. Otherwise use `gh repo view ElliotCLawrence/Cletus-Orchestration-Suite --json visibility,viewerPermission,defaultBranchRef`. Check Git transport separately with a noninteractive `git ls-remote` against the verified origin. A successful connector read does not prove shell network access. If desired, check general web access with a read-only request to an official documentation page.
6. If a trusted checkout has the intended origin and a valid HEAD, a permitted preview is `git push --dry-run --no-verify origin HEAD:refs/heads/main`. Skip if destination or safety is uncertain. Never perform a real push, update local tracking refs, or trigger hooks in this assessment. Report actual remote write as UNTESTED even if permissions and preview pass. Distinguish policy restrictions, missing authentication, missing software and network errors.

## Runtime verification

Run node scripts/runtime.cjs relative to this skill. Both markers require explicit runtime selection before control. Neither marker means no control. Never set markers manually. For Core alone, run node scripts/runtime.cjs --verify-core to check only the inherited local terminal with hc get. For explicitly selected Core under dual markers, check the inherited address directly with hc get. Require matching address, live state and independent caller identity. A finished, mismatched, denied or unknown terminal blocks live readiness. Report that separately from CLI availability. For Codex recommend a fresh Core terminal with codex --no-daemon. For the selected TUI require HERDR_ENV=1 and follow the original skill. For explicit desktop checks use herdr-app status, report only reachability. Do not infer absence of the desktop from a missing TUI variable. Never start a server to diagnose a missing marker.

## Discovery and permissions

When running inside the skill repository, distinguish workspace discovery from personal discovery. To confirm global installation, use a fresh session outside the checkout and report the paths actually loaded. Do not infer missing software or failed authentication from a sandbox denial. Record each permission boundary separately. Test only the current host's own sign-in. Do not change system policy to run a version command. On Windows, try npm.cmd when PowerShell blocks npm.ps1. Treat Python as optional unless the project requires it.

## Explain team decisions

Use the loaded workflow to answer each case in one sentence. Who reviews a Codex patch? What happens if a design reviewer is unavailable? How are overlapping edits prevented? How is a failing test routed and rechecked? What proves an idle worker finished? Who approves persistent lessons? What happens after tests pass? What is the first question for a new project?

## Return a report

Use a table with Capability, Status, Evidence and Next action. Use PASS, FAIL, PARTIAL, REQUIRES APPROVAL or UNTESTED. Include versions, paths, exact failures with sensitive details removed, and targeted remediation commands. Give separate verdicts for worker, lead and release readiness. A host may be ready for local work while live orchestration is unverified. Point to agent-setup for remediation and stop without applying changes.
