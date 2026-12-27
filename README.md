# Herdr Orchestration

Coordinate software projects across **Codex, Claude Code, and Google Antigravity**. One lead manages the work in Herdr. The team reviews one technical design from three perspectives, assigns each patch to a different platform for review, and brings release decisions back to you.

This repository contains six portable Agent Skills.

| Skill | Purpose |
| --- | --- |
| [herdr-core](.agents/skills/herdr-core/SKILL.md) | Desktop and standalone Core workers through hc. |
| [herdr-app](.agents/skills/herdr-app/SKILL.md) | Visible spaces, tabs, panes and focus when requested. |
| [herdr](.agents/skills/herdr/SKILL.md) | Herdr's official instructions for working with panes, agents, prompts, and agent state. |
| [orchestration](.agents/skills/orchestration/SKILL.md) | The team's roles, approval rules, handoffs, and verification process. |
| [agent-readiness](.agents/skills/agent-readiness/SKILL.md) | Checks skills, local Git, permissions and team readiness without launching workers. |
| [agent-setup](.agents/skills/agent-setup/SKILL.md) | Guides a fresh install or repair and verifies the result. |

## Set up a new computer

The same Node commands run in PowerShell, Bash and Zsh. The setup and sync tests have passed on Windows and Ubuntu (WSL). Native macOS testing is pending. On macOS and Linux, extract the archive under your own home directory, preserving the hidden .agents folder. Use a normal user account, with the skill directories and ~/.cache on the same filesystem. The installer rejects symbolic links in managed directory paths and uses same-filesystem moves for rollback.

See [the bootstrap checklist](.agents/skills/agent-setup/references/bootstrap.md) for the archive and GitHub paths. Run these commands from the extracted package or checkout with Node installed.

```sh
node setup.cjs           # Preview software and skill folders
node setup.cjs --install # Install missing skills only
node sync.cjs --check    # Confirm all 18 copies match
```

The setup script does not install applications or sign in. For guided installation, ask a client to read .agents/skills/agent-setup/SKILL.md from the package. For an existing two-skill installation, use node sync.cjs to update the workflow and add the new skills together.

## Quick start

Install [Herdr desktop](https://herdr.dev/) with [Core](https://herdr.dev/core/) or the [older TUI](https://herdr.dev/tui/docs/install/) and the agent clients you plan to use. Sign in to each client separately. The installers below copy the skill folders, including a local Node.js diagnostic helper. They require Node.js 18 or later and have no package dependencies.

From the repository root, install all six skills for all three clients.

```sh
node install-all.cjs
```

For Codex alone, run `node install-codex.cjs`. Alternatively, copy all six complete folders under `.agents/skills/` into the relevant directories below. The tilde represents your home folder.

| Client | Personal skills directory | Documentation |
| --- | --- | --- |
| Codex | `~/.agents/skills/` | [Skills](https://developers.openai.com/codex/skills/) |
| Claude Code | `~/.claude/skills/` | [Skills](https://code.claude.com/docs/en/skills) |
| Antigravity | `~/.gemini/config/skills/` | [Skill discovery](https://antigravity.google/docs/customization-discovery/) |

Start a fresh conversation in a managed terminal. In Core use `codex --no-daemon` so commands run with the current terminal identity. For an older conversation use the session picker after confirming the environment. Use this read-only check in each client.

> Use agent-readiness and orchestration. Check Herdr Core and TUI markers, then verify the selected runtime and report any stale caller. List the seven roles and explain which actions need my approval. Do not start agents or edit files.

For a new project, try this prompt.

> Use Herdr and orchestration to start Field Notes, a desktop journal. Ask where to put the code, draft the technical design, and collect reviews from all three platforms. Bring the reviewed design back to me before coding.

For an existing repository, try this one.

> Use Herdr and orchestration in this repository to fix duplicate saves. Assign the builder and reviewer to different platforms. Test rapid clicks and retry after failure. Prepare a release handoff and leave the changes local.

## Model selection and visible workers

The [role preferences](.agents/skills/orchestration/config/models.json) travel with the orchestration skill. Adaptive starts from Balanced, uses only [fresh usage signals](.agents/skills/orchestration/references/usage-management.md) and preserves independent reviews. It never automatically selects Persistent or changes saved client settings. The [offline planner](.agents/skills/orchestration/references/model-selection.md) recommends candidates without launching workers or querying accounts. From the repository root:

```sh
node .agents/skills/orchestration/scripts/plan.cjs builder
node .agents/skills/orchestration/scripts/plan.cjs reviewer --authors codex,claude
node .agents/skills/orchestration/scripts/plan.cjs design-review
```

On Herdr desktop, the lead opens [a named tab for each new worker](.agents/skills/orchestration/references/worker-tabs.md) in its verified space, preserving focus. Ask for background workers to opt out. This controls launches through the skill. It does not change the app globally or move existing sessions.

## Who does what

| Role | Responsibility | Handoff |
| --- | --- | --- |
| Orchestrator | Asks where new code belongs, assigns tickets, routes questions, and retires workers | Acceptance decisions, evidence, and open risks |
| Designer | Defines requirements, UX, architecture, interfaces, and test strategy | [Technical design](.agents/skills/orchestration/references/design.md) |
| Builder | Implements a bounded ticket and focused regression tests | Changed files, checks, and limitations |
| Reviewer | Examines the design or another platform's patch | Prioritized findings and rechecks |
| Tester | Exercises the integrated result against acceptance criteria | Reproduction steps, observed results, and gaps |
| Release Engineer | Handles Git integration, CI/CD, release preparation, and recovery planning | [Release procedure](.agents/skills/orchestration/references/release.md) |
| Learner | Examines verified mistakes and corrections | Proposed lesson and destination for approval |

The lead can assign multiple roles to one host where independence permits. Each worker receives the project root, ticket, role, allowed edits, and required evidence. See the [worker instructions](.agents/skills/orchestration/references/roles.md) and [handoff examples](.agents/skills/orchestration/references/handoffs.md).

## Decisions and approvals

1. **Project location.** The lead suggests `~/git/<project-name>` and waits for your choice before creating files or starting workers. Existing projects stay in place.
2. **Design.** Codex checks implementation and tests, Claude Code examines architecture and requirements, and Antigravity traces user journeys and end-to-end behavior. Each independently reviews the same design version. If a platform is unavailable, the lead completes available reviews and asks whether to wait or waive that review for this version.
3. **Implementation.** New systems and major architecture or UX changes require your approval before coding. Every patch, including fixes and automated tests, needs review by a platform that did not write it. See the [review protocol](.agents/skills/orchestration/references/review.md).
4. **Verification.** The tester checks the integrated revision. A worker appearing idle does not prove its tests finished. The lead records missing coverage.
5. **Release and learning.** The team prepares a release and asks before merging, pushing, opening a PR, tagging, publishing, or deploying. The Learner asks before writing persistent memory.

## Sync changes to all three clients

Edit the skill folders in this checkout. From the repository root, run:

```sh
node sync.cjs
```

This one-way sync uses the current working tree, including uncommitted files. It installs missing skills and replaces unchanged older copies with the repository versions, including new or removed reference files. It leaves other skills alone. Open a fresh session in each client after updating.

| Command | Behavior |
| --- | --- |
| `node sync.cjs --check` | Preview all eighteen destinations without writing. Exit 0 means current, 1 means differences, and 2 means an error. |
| `node sync.cjs` | Check for local edits, stage changes, back up previous folders, install and verify. |
| `node sync.cjs --replace-local` | After reviewing differences, explicitly back up and replace even locally edited copies. |
| `node --test test/setup.test.cjs test/sync.test.cjs test/runtime.test.cjs test/models.test.cjs` | Test setup, diagnostics and sync in temporary directories. |

The first successful sync or all-client install records the baseline in `~/.cache/herdr-orchestration/installed.json`. Run it before editing if you have an older installation. Missing history or unexpected local edits stop the entire update when existing copies differ. Review those changes and move anything worth keeping into the repository before replacing copies.

Previous versions are retained under `~/.cache/herdr-orchestration/backups/<run>/` with their original paths relative to home. A failed update attempts to restore changed folders. If manual recovery is needed, compare the backup with the destination before restoring it. A leftover `sync.lock` directory after an interruption should be inspected only after confirming no sync is running.

Sync never pulls, commits, pushes, or starts a background process. To receive updates on another machine, pull the reviewed changes in that checkout and run `node sync.cjs`.

## Troubleshooting

- **Core and desktop** — HC_TERMINAL_ID identifies a candidate. Confirm a matching live address and independent caller identity before launching. If both markers exist, explicitly select a runtime. Use [Core coordination](.agents/skills/orchestration/references/core.md) for workers and herdr-app for visible layout. Never guess from focus.
- **Outside Herdr TUI** — Start the lead client inside a Herdr pane. Never set `HERDR_ENV` manually. See [Herdr coordination](.agents/skills/orchestration/references/herdr.md).
- **Missing client** — Confirm that the client is installed, signed in, and available to the shell in the pane. Installing a skill alone cannot start a client.
- **Existing skill differs** — Use `node sync.cjs --check` to identify the affected client and skill. Install-only commands never replace differing copies.
- **Version mismatch** — The bundled official skill came from `herdr --skill` in Herdr 0.9.5 for Windows. Compare it with the output of your installed version before updating. Keep workflow customizations in the orchestration folder.

These skills guide agent behavior. Enforce required reviews and deployment restrictions through your repository and CI settings when you need independent enforcement.
