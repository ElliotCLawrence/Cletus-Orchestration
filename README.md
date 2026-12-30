# Cletus Orchestration Suite

[![CI](https://github.com/ElliotCLawrence/Cletus-Orchestration-Suite/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/ElliotCLawrence/Cletus-Orchestration-Suite/actions/workflows/ci.yml)

A desktop app and a set of skills that let **Codex, Claude Code and Google Antigravity (Gemini)** work on one software project together. One AI builds, a different one reviews, and you make the decisions.

- **The companion app** shows what every agent is doing and lets you answer the ones that need you.
- **Cletus Orchestration Efficient** and **Cletus Orchestration Heavy** are two ways to run the work. Efficient suits everyday tasks. Heavy suits work that still needs figuring out.

> [!WARNING]
> **This is a work in progress.** It is a personal project that changes often, and commands and settings may change without notice. See [what works and what doesn't yet](#project-status) before you rely on it.

<img src="docs/app-map.png" width="760" alt="The app's map with sample data. An Efficient run branches into five tasks, and the task in progress branches into its tester, builder, tests and reviewer. Below it are three Herdr agents. A task and an agent that need an answer are yellow, and an idle agent has a dashed outline.">

*The companion app's map, with sample data. Yellow means something is waiting for you.*

## What it's for

Use it when you already have subscriptions to two or more of these AI coding tools, and a job that is too big for one chat. It aims to:

- **Catch more mistakes.** Work is reviewed by a different AI from the one that wrote it.
- **Work within your usage limits.** Work can move to another platform, or pause, as a limit gets close.
- **Need less of your time.** You approve a plan, then answer only the questions that need you.
- **Keep you in control.** The agents are told to ask before they merge, push or publish.

It isn't meant for quick edits, where one agent is faster and cheaper. It also doesn't replace your own review or your repository's protections.

## Two flows, one app

| | Efficient | Heavy |
| --- | --- | --- |
| **Best for** | Everyday, repeatable work: bug fixes, small features, tests, cleanup | Unknown or changing work: new projects, big features, anything that needs a deep design first |
| **Who coordinates** | A script, which uses no tokens | A lead agent, which uses tokens the whole time |
| **Your part** | Approve one plan, then answer only what gets stuck | Discuss the design and steer as it goes |
| **Cost** | Lower | Can get expensive, especially on long projects |
| **What you say** | "Use efficient orchestration to fix these four bugs." | "Use heavy orchestration to start a recipe app." |
| **Skill** | [`cletus-orchestration-efficient`](.agents/skills/cletus-orchestration-efficient/SKILL.md) | [`cletus-orchestration-heavy`](.agents/skills/cletus-orchestration-heavy/SKILL.md) |

**Not sure? Start with Efficient** if you can write down what "done" looks like for each task. If you can't yet, use Heavy to work that out. Once the work is a list of clear tasks, ask to continue with Efficient.

*These skills used to be called `autopilot` and `orchestration`. Updating moves the old copies to a backup folder.*

```mermaid
flowchart TD
    You([You]) -->|"clear, everyday tasks"| Eff["Efficient<br/>a script runs a queue of tasks"]
    You -->|"unknowns, deep design"| Heavy["Heavy<br/>a lead agent runs a team in Herdr"]
    Eff --> Work["One AI builds, tests run,<br/>a different AI reviews"]
    Heavy --> Work
    Work --> Local["Finished work stays on your computer<br/>until you approve merging or pushing"]
    App["Companion app"] -.->|"shows runs, sends your answers"| Eff
    App -.->|"shows agents, sends your answers"| Heavy
```

For a single job, you can also call one role directly, such as "Use agent-reviewer to check the current diff."

## The companion app

The [Cletus Orchestration app](app/README.md) is a window and tray icon that shows what is going on in both flows. It uses no tokens itself.

- **See the work.** The map draws each run, its tasks and the agents on them, with the model each one is using.
- **See your agents.** Agents open in [Herdr](https://herdr.dev/), which the Heavy flow uses, show as working, idle or stuck.
- **Answer from one place.** You get a notification when something needs you. Reply there, or jump to the agent's terminal.
- **Watch your limits.** It shows how much of each subscription you have used.

<img src="docs/app-answer.png" width="620" alt="The app with sample data. Under Needs you, a Codex agent asks to run a command, with buttons for the keys that answer it, and an Efficient task asks a question with a box for the answer. Below them, an idle agent has a message box.">

*Answering a stuck agent and a stuck task, and messaging an idle agent, with sample data.*

The app is optional. Without it, Efficient runs open the same page in your browser. The Heavy flow's plan and tickets are not in the app yet. For those, ask the lead or use the [team dashboard](#team-dashboard).

## Get started

You need Git, [Node.js 24](https://nodejs.org/) and at least one of the three AI tools, signed in. Efficient needs both Codex and Claude Code. Heavy needs Herdr.

```sh
git clone https://github.com/ElliotCLawrence/Cletus-Orchestration-Suite.git
cd Cletus-Orchestration-Suite
node setup.cjs           # Shows what is missing. Changes nothing.
node setup.cjs --install # Asks a few questions, then installs the skills.
```

Open a new chat in your AI tool, inside a project, and try one of the prompts above. To see the progress page with sample data first:

```sh
node .agents/skills/cletus-orchestration-efficient/scripts/view.mjs --demo
```

[More on setup](#set-up-a-new-computer) · [Building the companion app](app/README.md#build)

## Cletus Orchestration Efficient

Ask "Use efficient orchestration to ..." and approve one plan. For each task, a script then:

1. Has one AI build it in a separate copy of the project.
2. Runs your tests in a sandbox and saves a local commit.
3. Runs the new tests on the old code, where at least one should fail.
4. Has a different AI review it, and sends any problems back to be fixed.

The risk you agree for a task changes its route. For high-risk work, such as sign-in, privacy or data, a separate session first writes the tests from the requirements alone, and the builder cannot change them. Easier work starts on a cheaper model and moves to a stronger one if the review finds problems.

Usually Codex builds and Claude reviews. They swap when one is near its limit, except on high-risk tasks. If Antigravity is installed, Gemini is a backup reviewer. A task that needs a decision is set aside for you while the others carry on, unless they depend on it. By default a platform gets no new work once it reaches 80% of a usage limit. Finished work waits on a local branch.

<img src="docs/app-tasks.png" width="760" alt="The task list with sample data. One task has passed, one needs you, one is being fixed, one has not started and one is held back. Beside it are the Codex and Claude usage limits, with the point where each one pauses.">

*Tasks and usage limits, with sample data.*

Each run opens a local page with this view. There you can answer a stuck task, pause, stop, resume or skip a task. To open it yourself:

```sh
node .agents/skills/cletus-orchestration-efficient/scripts/view.mjs "/path/to/project"
```

See [the skill](.agents/skills/cletus-orchestration-efficient/SKILL.md) for its settings and limits.

## Cletus Orchestration Heavy

A lead agent runs a team in Herdr, which suits work where the plan will change as you learn more. By default, the team reviews one technical design from three perspectives, has each patch reviewed by a different platform and brings release decisions back to you.

<img src="docs/how-my-ai-team-works.png" width="460" alt="A person asks for a recipe app. One AI coordinates design, building and testing. A shared notebook lets another AI pick up the work when the first reaches its usage limit.">

The shared notebook in the comic is a set of local project files. When checkpoints are enabled, the team records the plan, completed work and next steps. If the lead reaches its usage limit, you can approve a new lead to pick up where it left off.

The lead keeps reading and coordinating for as long as the project runs, so this flow can get expensive. To keep that down, use it for the design and the unclear parts, then hand clear tasks to Efficient. Making this flow cheaper is a next step.

## Project status

| Part | Status |
| --- | --- |
| Skills and setup | In use on Windows. Automated tests also run on macOS and Linux. |
| Efficient | Used on a real project, up to six tasks in a row over about an hour. Not yet proven on large codebases. The separate tester is new and has only been tried on a tiny project. |
| Heavy | Used on a real project. Its cost depends a lot on the length of the project and has not been measured. |
| Gemini in Efficient | Can start a run and review. It never builds, and never reviews high-risk tasks. |
| Companion app | Tried by hand on Windows only. It builds on macOS and Linux. There are no downloads yet, so you build it yourself, and the installers are not signed. |
| Answering agents from the app | New. Tried with a stand-in agent, not yet with a real Codex or Claude question. Agents on other computers are view only. |

Found a problem? [Open an issue](https://github.com/ElliotCLawrence/Cletus-Orchestration-Suite/issues).

# Reference

## The skills

This repository contains 13 portable Agent Skills. The six workers at the end can be used directly without starting a team.

| Skill | Purpose |
| --- | --- |
| [herdr-core](.agents/skills/herdr-core/SKILL.md) | Desktop and standalone Core workers through hc. |
| [herdr-app](.agents/skills/herdr-app/SKILL.md) | Visible spaces, tabs, panes and focus when requested. |
| [herdr](.agents/skills/herdr/SKILL.md) | Herdr's official instructions for working with panes, agents, prompts, and agent state. |
| [cletus-orchestration-efficient](.agents/skills/cletus-orchestration-efficient/SKILL.md) | The **Efficient** flow. A script runs a queue of tasks unattended. |
| [cletus-orchestration-heavy](.agents/skills/cletus-orchestration-heavy/SKILL.md) | The **Heavy** flow. A lead agent runs a team, with roles, approval rules, handoffs and checks. |
| [agent-readiness](.agents/skills/agent-readiness/SKILL.md) | Checks skills, local Git, permissions and team readiness without launching workers. |
| [agent-setup](.agents/skills/agent-setup/SKILL.md) | Guides a fresh install or repair and verifies the result. |
| [agent-designer](.agents/skills/agent-designer/SKILL.md) | Write a technical design and testing plan. |
| [agent-builder](.agents/skills/agent-builder/SKILL.md) | Implement a ticket. |
| [agent-reviewer](.agents/skills/agent-reviewer/SKILL.md) | Review design or code independently. |
| [agent-tester](.agents/skills/agent-tester/SKILL.md) | Check acceptance criteria. |
| [agent-learner](.agents/skills/agent-learner/SKILL.md) | Propose a lesson for approval. |
| [agent-release](.agents/skills/agent-release/SKILL.md) | Prepare release and recovery steps. |

## Instructions for AI clients

[AGENTS.md](AGENTS.md), [CLAUDE.md](CLAUDE.md) and [GEMINI.md](GEMINI.md) point to the [shared guide](docs/agent-guide.md). Each reusable skill has its own SKILL.md. A fresh client can read the guide directly before setup.

The orchestrator offers [portable instructions](.agents/skills/cletus-orchestration-heavy/references/project-instructions.md) when starting a new project. Choose all, some or none. The helper preserves existing files. Ask "Where did we leave off?" for a read-only summary using available checkpoints and Git history. Local handoffs require separate setup.

## Team dashboard

Try a sample team in any terminal. For a project with local checkpoints, open a Herdr tab and run the second command with its path.

```sh
node .agents/skills/cletus-orchestration-heavy/scripts/dashboard.cjs --demo
node .agents/skills/cletus-orchestration-heavy/scripts/dashboard.cjs "/path/to/project" --watch
```

The [dashboard](.agents/skills/cletus-orchestration-heavy/references/dashboard.md) shows recorded tasks, agents, blockers, reviews, handoffs and remaining subscription usage when known. Watch refreshes the local view every three seconds. It uses no model calls. Press Ctrl+C to exit.

## Choose how much help to use

> Use agent-reviewer to check the current diff for duplicate saves. Return findings only.

> Use heavy orchestration in Pair mode. Keep one worker active at a time and use fresh reviewers in sequence.

The first install walks you through configuration. Rerun **node configure.cjs** whenever your tools change. Choose one, two or three clients. The default asks before recruiting workers. Adaptive mode picks Solo for quick questions, Pair for small changes, Team for features and Full for projects. See [settings, review options, usage and project resume](.agents/skills/cletus-orchestration-heavy/references/profile.md). Use **node configure.cjs --show** to inspect effective settings.

## Keep your Git email private

The first install asks whether to use GitHub noreply (recommended), retain the existing email or ask for each repository. Run **node configure.cjs --privacy** to revisit that decision. Existing installations without a choice ask per repository. Setup leaves Git settings and history untouched.

> Use agent-release to check whether this repository is ready to make public. Report findings without changing anything.

Run these checks from the target repository using the installed [privacy helper](.agents/skills/agent-release/scripts/privacy.cjs). In this checkout use the following paths.

```sh
node .agents/skills/agent-release/scripts/privacy.cjs commit
node .agents/skills/agent-release/scripts/privacy.cjs push BASE TIP
node .agents/skills/agent-release/scripts/privacy.cjs public
```

Replace BASE and TIP with the actual remote and outgoing object IDs. Use new for a confirmed new branch. See the [Release Engineer checklist](.agents/skills/agent-release/references/privacy.md) for what is checked and what requires manual review. These offline checks guide agents. They do not install Git hooks or change repository visibility.

## Resume a project from another client

> Use heavy orchestration to resume this project. Read .orchestration/CURRENT.md, check handoff status, reconcile the plan, design, open reviews and live agents, then tell me the next safe step.

For coordinated projects with local records enabled, the lead keeps a short brief at meaningful milestones. Workers can checkpoint their own tickets. Use **node configure.cjs --handoffs** to change the subscription thresholds. Defaults favor another platform at 30% remaining, prepare a handoff at 20%, transfer below 10% and recover at exhaustion. The lead asks before transferring leadership. Workers can switch within approved scope.

Agents use fresh reported subscription data when available. There is no background polling or context-window trigger. The local [handoff guide](.agents/skills/cletus-orchestration-heavy/references/continuity.md) covers manual transfers, recovery, ownership checks and limits. The project folder stays on this machine unless you separately transfer it.

## Set up a new computer

The same Node commands run in PowerShell, Bash and Zsh. CI runs the test suite and dashboard demo on Windows, macOS and Ubuntu using Node 24. On macOS and Linux, extract the archive under your own home directory, preserving the hidden .agents folder. Use a normal user account, with the skill directories and ~/.cache on the same filesystem. The installer rejects symbolic links in managed directory paths and uses same-filesystem moves for rollback.

See [the bootstrap checklist](.agents/skills/agent-setup/references/bootstrap.md) for the archive and GitHub paths. Run these commands from the extracted package or checkout with Node installed.

```sh
node setup.cjs           # Preview software and skill folders
node setup.cjs --install # Configure once, install missing skills and verify
node sync.cjs --check    # Confirm selected copies match
```

The setup script does not install applications or sign in. For guided installation, ask a client to read .agents/skills/agent-setup/SKILL.md from the package. For an existing two-skill installation, use node sync.cjs to update the workflow and add the new skills together.

### Check each client's permissions

Run the matching command **inside each selected client** in the intended Herdr terminal. The name labels the current shell and selects troubleshooting advice. It does not start the client. To test a different project folder, run from that folder using the absolute path to this checkout's `setup.cjs`.

```sh
node setup.cjs --check-client codex
node setup.cjs --check-client claude
node setup.cjs --check-client agy
```

The report checks the saved profile, command lookup, Git execution and a temporary read/write round trip in the current directory. With only the Core marker present it also queries the inherited terminal using `hc get`. The report leaves actual worker launches untested. Verify caller identity and client sign-in separately. Exit zero means the report ran. Inspect its blockers and individual results.

Append `--network` to request an HTTPS HEAD from github.com without Git credentials. An HTTP response alone cannot establish repository access. A PATH search that encounters a denied folder can report `EPERM` or `EACCES` even if a terminal lookup returns `ENOENT`. Check the expected installation path and follow the [Herdr readiness steps](.agents/skills/cletus-orchestration-heavy/references/herdr.md#readiness-before-dispatch).

## Install by hand and first prompts

Install [Herdr desktop](https://herdr.dev/) with [Core](https://herdr.dev/core/) or the [older TUI](https://herdr.dev/tui/docs/install/) and the agent clients you plan to use. Sign in to each client separately. The installers below copy the skill folders, including a local Node.js diagnostic helper. They require Node.js 18 or later (Efficient needs 24) and have no package dependencies.

From the repository root, install all 13 skills for the selected clients.

```sh
node install-all.cjs
```

For Codex alone, run `node install-codex.cjs`. Alternatively, copy all 13 complete folders under `.agents/skills/` into the relevant directories below. The tilde represents your home folder.

| Client | Personal skills directory | Documentation |
| --- | --- | --- |
| Codex | `~/.agents/skills/` | [Skills](https://developers.openai.com/codex/skills/) |
| Claude Code | `~/.claude/skills/` | [Skills](https://code.claude.com/docs/en/skills) |
| Antigravity | `~/.gemini/config/skills/` | [Skill discovery](https://antigravity.google/docs/customization-discovery/) |

Start a fresh conversation in a managed terminal. In Core use `codex --no-daemon` so commands run with the current terminal identity. For an older conversation use the session picker after confirming the environment. Use this read-only check in each client.

> Use agent-readiness and cletus-orchestration-heavy. Check Herdr Core and TUI markers, then verify the selected runtime and report any stale caller. List the seven roles and explain which actions need my approval. Do not start agents or edit files.

For a new project, try this prompt.

> Use heavy orchestration with Herdr to start Field Notes, a desktop journal. Ask where to put the code, draft the technical design, and collect reviews from all three platforms. Bring the reviewed design back to me before coding.

For an existing repository, try this one.

> Use heavy orchestration with Herdr in this repository to fix duplicate saves. Assign the builder and reviewer to different platforms. Test rapid clicks and retry after failure. Prepare a release handoff and leave the changes local.

## Model selection and visible workers

The [role preferences](.agents/skills/cletus-orchestration-heavy/config/models.json) travel with the orchestration skill. Adaptive starts from Balanced, uses only [fresh usage signals](.agents/skills/cletus-orchestration-heavy/references/usage-management.md) and preserves independent reviews. It never automatically selects Persistent or changes saved client settings. The [offline planner](.agents/skills/cletus-orchestration-heavy/references/model-selection.md) recommends candidates without launching workers or querying accounts. From the repository root:

```sh
node .agents/skills/cletus-orchestration-heavy/scripts/plan.cjs builder
node .agents/skills/cletus-orchestration-heavy/scripts/plan.cjs reviewer --authors codex,claude
node .agents/skills/cletus-orchestration-heavy/scripts/plan.cjs design-review
```

By default on Herdr desktop, the lead opens [a named tab for each new worker](.agents/skills/cletus-orchestration-heavy/references/worker-tabs.md) in its verified space, preserving focus. Use the wizard to select split panes or background workers. This controls launches through the skill. It does not change the app globally or move existing sessions.

## Who does what

| Role | Responsibility | Handoff |
| --- | --- | --- |
| Orchestrator | Asks where new code belongs, assigns tickets, routes questions, and retires workers | Acceptance decisions, evidence, and open risks |
| Designer | Defines requirements, UX, architecture, interfaces, and test strategy | [Technical design](.agents/skills/cletus-orchestration-heavy/references/design.md) |
| Builder | Implements a bounded ticket and focused regression tests | Changed files, checks, and limitations |
| Reviewer | Examines the design or another platform's patch | Prioritized findings and rechecks |
| Tester | Exercises the integrated result against acceptance criteria | Reproduction steps, observed results, and gaps |
| Release Engineer | Handles Git integration, CI/CD, release preparation, and recovery planning | [Release procedure](.agents/skills/cletus-orchestration-heavy/references/release.md) |
| Learner | Examines verified mistakes and corrections | Proposed lesson and destination for approval |

The lead can assign multiple roles to one host where independence permits. Each worker receives the project root, ticket, role, allowed edits, and required evidence. See the [worker instructions](.agents/skills/cletus-orchestration-heavy/references/roles.md) and [handoff examples](.agents/skills/cletus-orchestration-heavy/references/handoffs.md).

## Decisions and approvals

1. **Project location.** The lead suggests `~/git/<project-name>` and waits for your choice before creating files or starting workers. Existing projects stay in place.
2. **Design.** With the default profile, Codex checks implementation and tests, Claude Code examines architecture and requirements, and Antigravity traces user journeys and end-to-end behavior. Each independently reviews the same design version. If a platform is unavailable, the lead completes available reviews and asks whether to wait or waive that review for this version.
3. **Implementation.** New systems and major architecture or UX changes require your approval before coding. Every patch, including fixes and automated tests, by default needs review by a platform that did not write it. See the [review protocol](.agents/skills/cletus-orchestration-heavy/references/review.md).
4. **Verification.** The tester checks the integrated revision. A worker appearing idle does not prove its tests finished. The lead records missing coverage.
5. **Release and learning.** The team prepares a release and asks before merging, pushing, opening a PR, tagging, publishing, or deploying. The Learner asks before writing persistent memory.

## Development and releases

[Public main](https://github.com/ElliotCLawrence/Cletus-Orchestration-Suite/tree/main) is the canonical version. Develop on feature branches, review the exact change in a pull request and wait for all three operating systems to pass before merging. Keep local preferences, credentials and project records outside version control. GitHub Actions tests pull requests and main updates with read-only repository permissions. It does not deploy or update installed skills.

## Sync changes to selected clients

For routine updates, use a clean checkout of the public repository on main. Confirm the origin before pulling with `git pull --ff-only`. Use `node sync.cjs --check` to preview before applying changes. Never alternate sync between independent checkouts.

Edit the skill folders in this checkout. From the repository root, run:

```sh
node sync.cjs
```

This one-way sync uses the current working tree, including uncommitted files. It installs missing skills and replaces unchanged older copies with the repository versions, including new or removed reference files. It leaves other skills alone. Open a fresh session in each client after updating.

| Command | Behavior |
| --- | --- |
| `node sync.cjs --check` | Preview selected destinations (39 with all three clients) without writing. Exit 0 means current, 1 means differences, and 2 means an error. |
| `node sync.cjs` | Check for local edits, stage changes, back up previous folders, install and verify. |
| `node sync.cjs --replace-local` | After reviewing differences, explicitly back up and replace even locally edited copies. |
| `node --test` | Test setup, diagnostics and sync in temporary directories. |

The first successful sync or selected-client install records the baseline in `~/.cache/herdr-orchestration/installed.json`. Run it before editing if you have an older installation. Missing history or unexpected local edits stop the entire update when existing copies differ. Review those changes and move anything worth keeping into the repository before replacing copies.

Previous versions are retained under `~/.cache/herdr-orchestration/backups/<run>/` with their original paths relative to home. A failed update attempts to restore changed folders. If manual recovery is needed, compare the backup with the destination before restoring it. A leftover `sync.lock` directory after an interruption should be inspected only after confirming no sync is running.

Sync never pulls, commits, pushes, or starts a background process. To receive updates on another machine, pull the reviewed changes in that checkout and run `node sync.cjs`.

## Troubleshooting

- **Core and desktop** — HC_TERMINAL_ID identifies a candidate. Confirm a matching live address and independent caller identity before launching. If both markers exist, explicitly select a runtime. Use [Core coordination](.agents/skills/cletus-orchestration-heavy/references/core.md) for workers and herdr-app for visible layout. Never guess from focus.
- **Outside Herdr TUI** — Start the lead client inside a Herdr pane. Never set `HERDR_ENV` manually. See [Herdr coordination](.agents/skills/cletus-orchestration-heavy/references/herdr.md).
- **Missing client** — Confirm that the client is installed, signed in, and available to the shell in the pane. Installing a skill alone cannot start a client.
- **Existing skill differs** — Use `node sync.cjs --check` to identify the affected client and skill. Install-only commands never replace differing copies.
- **Version mismatch** — The bundled official skill came from `herdr --skill` in Herdr 0.9.5 for Windows. Compare it with the output of your installed version before updating. Keep workflow customizations in the cletus-orchestration-heavy folder.

These skills guide agent behavior. Enforce required reviews and deployment restrictions through your repository and CI settings when you need independent enforcement.

## License and attribution

Cletus Orchestration is licensed under the [Apache License 2.0](LICENSE). This independent project includes the Herdr TUI skill and the Core and desktop manuals under the same license. See [third-party notices](THIRD_PARTY_NOTICES.md) for the exact releases, original sources and attribution.
