# Fresh computer checklist

## Before any agent is installed

Use a supported [Node.js LTS](https://nodejs.org/en/download) (24 or later for Efficient, 18 for everything else). For an offline skills install, extract the entire bundle including .agents and run the setup commands from the extracted folder. No GitHub sign-in is needed for that path.

For a connected checkout, install [Git](https://git-scm.com/downloads). The repository is public, so no sign-in is needed. From your chosen parent directory, if the destination does not exist, run:

```sh
git clone https://github.com/ElliotCLawrence/Cletus-Orchestration-Suite.git
cd Cletus-Orchestration-Suite
```

[GitHub CLI](https://cli.github.com/) is optional, for pull requests later.

The first `node setup.cjs --install` asks which AI tools to allow, how to treat the user's email, and whether to use the recommended settings. It needs a terminal where someone can type. An agent asks the user the first two, then runs `node configure.cjs --recommended TOOLS EMAIL` with their answers before installing. Check that the checkout contains setup.cjs and configure.cjs. Never paste access tokens into chat.

## Agent software

Use the official instructions for the target computer. Desktop apps and CLI executables can be separate installations. Each flow needs at least one of Codex, Claude Code and Antigravity. Two or more let a different AI review. Efficient also runs tests in the sandbox of the Codex CLI, even if Codex gets no work. Heavy needs Herdr. Check the ones you need in the same shell that will run them.

| Software | Verification |
| --- | --- |
| [Herdr Core](https://herdr.dev/core/) | `hc --version` and `hc --skill` |
| [Herdr desktop](https://herdr.dev/) | `herdr-app --version` and `herdr-app --skill` |
| [Herdr TUI (alternative)](https://herdr.dev/tui/docs/install/) | `herdr --version` |
| [Codex CLI](https://developers.openai.com/codex/cli/) | `codex --version` |
| [Claude Code](https://code.claude.com/docs/en/setup) | `claude --version` |
| [Antigravity CLI](https://antigravity.google/docs/getting-started/?tab=cli) | `agy --version` |

For Herdr, install the desktop app. Its installer also adds Core if there is none.

On Windows, Efficient needs each tool as an `.exe`, such as `claude.exe`. An npm install gives a `.cmd` wrapper that Efficient cannot start, so use the vendor's Windows installer. `node setup.cjs` points this out.

Prefer Core for desktop agent communication. Use the app CLI only for requested layout changes. Start Codex in a fresh Core terminal with `codex --no-daemon`. The older TUI is an alternative. Do not require all three executables. Compare both bundled Core and desktop manuals with the local --skill outputs before relying on version-specific syntax.

Sign in to each client with its own supported flow. On different Herdr versions compare the bundled skill with `herdr --skill` and defer to the installed CLI for syntax. Do not silently change the shared vendor copy.

## Skills and smoke test

```sh
node setup.cjs
node setup.cjs --install
node sync.cjs --check
```

Open fresh conversations. In each client ask:

> Use agent-setup to check this host for Herdr and orchestration, without changing anything. Report what you verified and any gaps. Do not start workers, push, install anything or change settings.

A machine with no provider installed can still stage the skill files. Report this as files installed with client verification pending.
