# Fresh computer checklist

## Before any agent is installed

Use a supported [Node.js LTS](https://nodejs.org/en/download) (minimum 18 for these scripts). For an offline skills install, extract the entire bundle including .agents and run the setup commands from the extracted folder. No GitHub sign-in is needed for that path.

For a connected checkout, install [Git](https://git-scm.com/downloads) and [GitHub CLI](https://cli.github.com/). From your chosen parent directory, if the destination does not exist, run:

```sh
gh auth status
# Only if needed, complete browser sign-in yourself
gh auth login --hostname github.com --git-protocol https --web
gh repo clone ElliotCLawrence/Cletus-Orchestration-Suite
cd Cletus-Orchestration-Suite
```

The first `node setup.cjs --install` walks through platform, review, handoff and Git privacy preferences. For unattended runs, first save a confirmed profile interactively. Check that the checkout contains setup.cjs and configure.cjs. Older revisions may only contain the original two skills. Never paste access tokens into chat.

## Agent software

Use the official instructions for the target computer. Desktop apps and CLI executables can be separate installations. For a full terminal team check these commands in the same shell that will run Herdr.

| Software | Verification |
| --- | --- |
| [Herdr Core](https://herdr.dev/core/) | `hc --version` and `hc --skill` |
| [Herdr desktop](https://herdr.dev/) | `herdr-app --version` and `herdr-app --skill` |
| [Herdr TUI (alternative)](https://herdr.dev/tui/docs/install/) | `herdr --version` |
| [Codex CLI](https://developers.openai.com/codex/cli/) | `codex --version` |
| [Claude Code](https://code.claude.com/docs/en/setup) | `claude --version` |
| [Antigravity CLI](https://antigravity.google/docs/getting-started/?tab=cli) | `agy --version` |

Prefer Core for desktop agent communication. Use the app CLI only for requested layout changes. Start Codex in a fresh Core terminal with `codex --no-daemon`. The older TUI is an alternative. Do not require all three executables. Compare both bundled Core and desktop manuals with the local --skill outputs before relying on version-specific syntax.

Sign in to each client with its own supported flow. On different Herdr versions compare the bundled skill with `herdr --skill` and defer to the installed CLI for syntax. Do not silently change the shared vendor copy.

## Skills and smoke test

```sh
node setup.cjs
node setup.cjs --install
node sync.cjs --check
```

Open fresh conversations. In each client ask:

> Use agent-readiness to assess this host for Herdr and orchestration. Report what you verified and any gaps. Do not start workers, push, install anything or change settings.

A machine with no provider installed can still stage the skill files. Report this as files installed with client verification pending.
