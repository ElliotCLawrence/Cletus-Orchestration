# Working in Cletus Orchestration

This checkout distributes reusable skills for Codex, Claude Code and Antigravity. It can also be an extracted offline package. Use the [README](../README.md) for the client paths, role index and installation details. Read only the instructions relevant to the request. Run the commands below from this checkout.

## What this is

Cletus Orchestration has several AI coding tools work on one project: one builds, a different one reviews, and the user decides.

| Part | What it does | Needs |
| --- | --- | --- |
| Efficient | A script works through a list of clear tasks that the user approved. Lower cost | Git, Node.js 24, Codex and Claude Code, both signed in |
| Heavy | A lead agent runs a team, for work that needs a deep design. Costs a lot more | The same, plus **Herdr** |
| Companion app | Optional. Shows the runs and agents, and lets the user answer them | [A build](../app/README.md#build). Herdr, to show agents |

**Tell the user about Herdr before setup.** [Herdr](https://herdr.dev/) is a separate program, and this suite does not install it. Say that Heavy does not work without it, that the app needs it to show agents and spaces, and that Efficient works without it. Check whether it is there with `node setup.cjs`, which looks for `hc` and `herdr-app`. If it is missing and the user wants Heavy or the agent view, point them to herdr.dev for the desktop app and [Core](https://herdr.dev/core/), and install it only if they ask.

## First use

1. For setup, follow [agent-setup](../.agents/skills/agent-setup/SKILL.md). If a client cannot discover a skill yet, read the linked file directly. Use Node.js 24 or later for Efficient, or 18 for everything else. Run `node configure.cjs --show` and `node setup.cjs` for a read-only preview.
2. For setup use `node setup.cjs --install`. Confirm the first-run wizard choices including Git privacy. Keep existing preferences unless asked to reconfigure. This installs missing skills. Keep existing edits.
3. Verify with `node sync.cjs --check`. Start fresh client sessions and use the [readiness check](../.agents/skills/agent-setup/references/check.md) for discovery and access checks. Report untested capabilities separately. Never start live workers as a side effect of setup.
4. Finish by telling the user what is installed, what is still missing (Herdr by name, if it is), and how to begin. They open their own project in a new chat, inside a Herdr terminal for Heavy, and say "Use efficient orchestration to ..." or "Use heavy orchestration to ...".

## Choosing a workflow

- Answer ordinary questions directly. For a single named role use its [worker skill](../.agents/skills/cletus-orchestration-heavy/references/roles.md) in this session.
- There are two flows. Suggest Efficient, the [cletus-orchestration-efficient](../.agents/skills/cletus-orchestration-efficient/SKILL.md) skill, for clear everyday tasks. Suggest Heavy, the cletus-orchestration-heavy skill, for unknown work that needs deep design, and say that it costs more. The user chooses.
- For Heavy use [cletus-orchestration-heavy](../.agents/skills/cletus-orchestration-heavy/SKILL.md). Follow the user's activation settings. By default ask before recruiting unless already requested. For new projects confirm the location first and offer [project instructions](../.agents/skills/cletus-orchestration-heavy/references/project-instructions.md).
- For “Where did we leave off?” stay read-only. Check any local `.orchestration/CURRENT.md`, plan, technical design, decisions and `run.json` against available Git history and working changes. Report progress, blockers, unknowns and the next safe step. Missing project records are normal in a fresh clone. For an actual takeover follow [continuity](../.agents/skills/cletus-orchestration-heavy/references/continuity.md) and verify ownership before acting.

Follow [Git privacy checks](../.agents/skills/agent-release/references/privacy.md) before committing or pushing. Keep publication audits read-only. Ask for explicit confirmation before changing visibility.

## Maintaining the skills

Use public main at https://github.com/ElliotCLawrence/Cletus-Orchestration-Suite as the source of truth. Verify the remote. Use a feature branch, independent review and a PR. Wait for Windows, Ubuntu and macOS CI before merging. Sync from verified public main after merge. Edit the canonical `.agents/skills/` sources in the trusted checkout. Keep vendor manuals separate from team policy. Preserve unrelated changes. Run `node --test` and `node sync.cjs --check`. For intended updates, run `node sync.cjs` and repeat the check. If installed copies diverged, compare and ask before replacing them. Keep user preferences and project checkpoints out of Git. Confirm authorization for publishing, remote Git operations that write changes, merges, deployments and persistent lessons.
