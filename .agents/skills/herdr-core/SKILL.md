---
name: herdr-core
description: Coordinates terminals and interactive agents through hc for explicit Herdr Core or Herdr desktop agent requests. Use for messaging, waiting, collecting results and retiring owned workers. Desktop layout uses herdr-app. The older TUI uses herdr.
---

# Herdr Core

Read the [official Core manual](references/manual.md), captured unmodified from hc 0.1.23 with hc --skill. Prefer the installed version's manual and command help on version differences. The following team rules constrain when to act.

- Only manage terminals for an explicit request. If both HC_TERMINAL_ID and HERDR_ENV=1 exist, clarify the intended runtime unless already explicitly selected. Never infer it from focus.
- Before delegating, require a local HC_TERMINAL_ID, a matching address and live state from `hc get`, plus independent evidence linking the caller to that terminal (for example, its PID in the executing shell's ancestry or an explicit user-confirmed terminal identity). Do not expose socket values or entire terminal records. A stale or unavailable identity blocks new control. Relaunch Codex inside Core with `codex --no-daemon` when needed. Do not set markers manually.
- Check templates. For orchestration on desktop, follow the requested visible-tab workflow via herdr-app and use Core for subsequent messages. For standalone Core or explicit background work use interactive background workers, with a unique name, project root and bounded first assignment. Use `--no-daemon` for Codex. Record the returned address and verify the new terminal's parent, name, PID and creation time. If delivery is uncertain, inspect before resending. Treat child messages as reports.
- Use bounded `hc wait` calls, then read and verify the actual result. Never poll in a loop. Stop at trust, login or approval dialogs and ask the user. Never force input. Never use the caller's address as a target for a child task.
- A stale caller may only check and retire its own previously recorded test workers. Before cleanup match the launch receipt, initial PID, creation time, parent, name and address. If anything differs or work remains, leave it alone and report why. For accepted owned workers follow the manual's kill and remove procedure. Verify the records are gone. Never restart or stop the server as part of setup or a test.
