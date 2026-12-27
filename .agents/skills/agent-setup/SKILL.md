---
name: agent-setup
description: Sets up a new computer for the Herdr team or repairs an existing installation across Codex, Claude Code and Google Antigravity. Use for onboarding, migration, installing shared skills or fixing readiness gaps. For a diagnostic only use agent-readiness.
---

# Set up a workstation

Work in the target OS and user account. Never move credentials, chat history or caches from another computer. For WSL and native Windows, confirm which shell will run the agents and keep the checkout, command-line clients and installation in that environment.

1. **Inventory first.** Identify the OS, existing clients, Git, GitHub CLI, Herdr and Node. Ask where to keep the checkout if unknown, suggesting ~/git/herdr-orchestration. Reuse a verified checkout or an extracted bundle with setup.cjs. Never clone over existing files. For an archive without a remote, describe synchronization as local only.
2. **Bootstrap.** Follow [official sources and bootstrap steps](references/bootstrap.md). If no client is installed yet, give the human the bootstrap steps. With a trusted checkout and Node available, run `node setup.cjs` from the root to see missing tools and proposed changes. Separate required components from optional project languages. Respect existing tools, versions and user choices.
3. **Install prerequisites.** For missing components, consult current vendor instructions for the OS and architecture. Present grouped actions, publishers and expected effects. Within user authorization, install only the requested missing tools, using official distributions. Do not independently change permissions, Git identity, shell profiles or startup behavior. Keep interactive sign-in and consent with the user. Verify versions from a fresh shell after installation.
4. **Install skills.** For all three clients run `node setup.cjs --install` after reviewing the preview. This installs missing skills, refuses differing copies, and checks the result. For a previously managed installation use `node sync.cjs --check` then `node sync.cjs` for intended updates. Before replacing divergent local edits, compare and ask. Do not use --replace-local automatically.
5. **Verify.** Start a fresh conversation in each configured client. Check actual skill discovery, not just file presence. For a Herdr test, ask the user to start a client in a managed pane and invoke agent-readiness with Herdr explicitly named. Never launch nested Herdr. Compare per-host results, distinguish private repo access from local Git and record any missing approvals. Only a separately requested live exercise should create workers.
6. **Return** the checkout path, clients installed, skills verified, software still missing, sign-ins needed and precise next commands. Mark unattended or unverified parts honestly. Never push changes or create a new repository as a side effect of setup.
