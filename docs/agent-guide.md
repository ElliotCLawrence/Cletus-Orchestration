# Working in Cletus Orchestration

This checkout distributes reusable skills for Codex, Claude Code and Antigravity. It can also be an extracted offline package. The [README](../README.md) introduces it to people. The [reference](reference.md) has the skill list, roles and the folders each client reads. Read only the instructions relevant to the request. Run the commands below from this checkout.

## What this is

Cletus Orchestration has several AI coding tools work on one project: one builds, another reviews, and the user decides. Both flows work with any one, two or all three of Codex, Claude Code and Antigravity. With only one, a fresh session of it reviews. That is weaker than a different AI, so say so.

| Part | What it does | Needs |
| --- | --- | --- |
| Efficient | A script works through a list of clear tasks that the user approved. Lower cost | Git, Node.js 24, and at least one AI tool, signed in. Also the Codex CLI for its test sandbox, even if Codex gets no work |
| Heavy | A lead agent runs a team, for work that needs a deep design. Costs a lot more | Git, Node.js 18, **Herdr**, and at least one AI tool, signed in |
| Companion app | Optional. Shows the runs and agents, and lets the user answer them | [A build](../app/README.md#build). Herdr, to show agents |

**Tell the user about Herdr before setup.** [Herdr](https://herdr.dev/) is a separate program, and this suite does not install it. Say that Heavy does not work without it, that the app needs it to show agents and spaces, and that Efficient works without it. `node setup.cjs` says whether it was found. If it is missing and the user wants Heavy or the agent view, point them to the desktop app at herdr.dev, whose installer also adds Herdr Core. Install it only if they ask.

On Windows, Efficient needs each AI tool as an `.exe` program, not the `.cmd` wrappers that npm installs.

## First use

1. If `node` is missing, start with the [bootstrap steps](../.agents/skills/agent-setup/references/bootstrap.md). Run `node setup.cjs`. It changes nothing, and ends with what each flow still needs. For a repair or an unusual computer, follow [agent-setup](../.agents/skills/agent-setup/SKILL.md), reading the file directly if your client cannot find the skill yet.
2. Install the skills once the user agrees. The first install asks questions, which an agent's shell usually cannot answer. Choose one way:
   - **The user runs it** in their own terminal: `node setup.cjs --install`. It asks which AI tools to allow, how to treat their email, and whether to use the recommended settings.
   - **You run it.** Ask the user which AI tools may read their projects, and whether commits should use their private GitHub address (`noreply`), their real one (`existing`) or ask each time (`ask`). Then run `node configure.cjs --recommended codex,claude noreply` with their answers, and `node setup.cjs --install`. List any one, two or three tools. Their names are `codex`, `claude` and `agy` (Antigravity). Both commands write to the home folder, so a sandboxed agent needs approval. Never pick the answers for them.

   Saved settings and edited skills are kept.
3. Verify with `node sync.cjs --check`. Start fresh client sessions and use the [readiness check](../.agents/skills/agent-setup/references/check.md) for discovery and access checks. Report untested capabilities separately. Never start live workers as a side effect of setup.
4. Finish by telling the user what is installed, what is still missing (Herdr by name, if it is), and how to begin. They open their own project in a new chat, inside a Herdr terminal for Heavy (Codex starts there with `codex --no-daemon`), and say "Use efficient orchestration to ..." or "Use heavy orchestration to ...".

5. Before a first Efficient run, check the user's project. It must be a Git repository with at least one commit, a Git name and email, and tests that already pass.

## Choosing a workflow

- Answer ordinary questions directly. For a single named role use its [worker skill](../.agents/skills/cletus-orchestration-heavy/references/roles.md) in this session.
- There are two flows. Suggest Efficient, the [cletus-orchestration-efficient](../.agents/skills/cletus-orchestration-efficient/SKILL.md) skill, for clear everyday tasks. Suggest Heavy, the cletus-orchestration-heavy skill, for unknown work that needs deep design, and say that it costs more. The user chooses.
- For Heavy use [cletus-orchestration-heavy](../.agents/skills/cletus-orchestration-heavy/SKILL.md). Follow the user's activation settings. By default ask before recruiting unless already requested. For new projects confirm the location first and offer [project instructions](../.agents/skills/cletus-orchestration-heavy/references/project-instructions.md).
- For “Where did we leave off?” stay read-only. Check any local `.orchestration/CURRENT.md`, plan, technical design, decisions and `run.json` against available Git history and working changes. Report progress, blockers, unknowns and the next safe step. Missing project records are normal in a fresh clone. For an actual takeover follow [continuity](../.agents/skills/cletus-orchestration-heavy/references/continuity.md) and verify ownership before acting.

Follow [Git privacy checks](../.agents/skills/agent-release/references/privacy.md) before committing or pushing. Keep publication audits read-only. Ask for explicit confirmation before changing visibility.

## Maintaining the skills

Use public main at https://github.com/ElliotCLawrence/Cletus-Orchestration-Suite as the source of truth. Verify the remote. Use a feature branch, independent review and a PR. Wait for Windows, Ubuntu and macOS CI before merging. Sync from verified public main after merge. Edit the canonical `.agents/skills/` sources in the trusted checkout. Keep vendor manuals separate from team policy. Preserve unrelated changes. Run `node --test` and `node sync.cjs --check`. For intended updates, run `node sync.cjs` and repeat the check. If installed copies diverged, compare and ask before replacing them. Keep user preferences and project checkpoints out of Git. Confirm authorization for publishing, remote Git operations that write changes, merges, deployments and persistent lessons.
