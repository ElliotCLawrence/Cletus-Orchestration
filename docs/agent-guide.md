# Working in Cletus Orchestration

This checkout distributes reusable skills for Codex, Claude Code and Antigravity. It can also be an extracted offline package. Use the [README](../README.md) for the client paths, role index and installation details. Read only the instructions relevant to the request. Run the commands below from this checkout.

## First use

1. For setup, follow [agent-setup](../.agents/skills/agent-setup/SKILL.md). If a client cannot discover a skill yet, read the linked file directly. Use Node.js 24 or later for Efficient, or 18 for everything else. Run `node configure.cjs --show` and `node setup.cjs` for a read-only preview.
2. For setup use `node setup.cjs --install`. Confirm the first-run wizard choices including Git privacy. Keep existing preferences unless asked to reconfigure. This installs missing skills. Keep existing edits.
3. Verify with `node sync.cjs --check`. Start fresh client sessions and use the [readiness check](../.agents/skills/agent-setup/references/check.md) for discovery and access checks. Report untested capabilities separately. Never start live workers as a side effect of setup.

## Choosing a workflow

- Answer ordinary questions directly. For a single named role use its [worker skill](../.agents/skills/cletus-orchestration-heavy/references/roles.md) in this session.
- There are two flows. Suggest Efficient, the [cletus-orchestration-efficient](../.agents/skills/cletus-orchestration-efficient/SKILL.md) skill, for clear everyday tasks. Suggest Heavy, the cletus-orchestration-heavy skill, for unknown work that needs deep design, and say that it costs more. The user chooses.
- For Heavy use [cletus-orchestration-heavy](../.agents/skills/cletus-orchestration-heavy/SKILL.md). Follow the user's activation settings. By default ask before recruiting unless already requested. For new projects confirm the location first and offer [project instructions](../.agents/skills/cletus-orchestration-heavy/references/project-instructions.md).
- For “Where did we leave off?” stay read-only. Check any local `.orchestration/CURRENT.md`, plan, technical design, decisions and `run.json` against available Git history and working changes. Report progress, blockers, unknowns and the next safe step. Missing project records are normal in a fresh clone. For an actual takeover follow [continuity](../.agents/skills/cletus-orchestration-heavy/references/continuity.md) and verify ownership before acting.

Follow [Git privacy checks](../.agents/skills/agent-release/references/privacy.md) before committing or pushing. Keep publication audits read-only. Ask for explicit confirmation before changing visibility.

## Maintaining the skills

Use public main at https://github.com/ElliotCLawrence/Cletus-Orchestration-Suite as the source of truth. Verify the remote. Use a feature branch, independent review and a PR. Wait for Windows, Ubuntu and macOS CI before merging. Sync from verified public main after merge. Edit the canonical `.agents/skills/` sources in the trusted checkout. Keep vendor manuals separate from team policy. Preserve unrelated changes. Run `node --test` and `node sync.cjs --check`. For intended updates, run `node sync.cjs` and repeat the check. If installed copies diverged, compare and ask before replacing them. Keep user preferences and project checkpoints out of Git. Confirm authorization for publishing, remote Git operations that write changes, merges, deployments and persistent lessons.
