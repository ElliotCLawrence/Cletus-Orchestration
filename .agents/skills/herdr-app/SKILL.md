---
name: herdr-app
description: Inspects or adjusts the visible Herdr desktop window, spaces, tabs and panes when explicitly requested. Use herdr-core for background workers and communication. Use herdr for the separate terminal multiplexer.
---

# Herdr desktop

Read the [official desktop manual](references/manual.md) captured unchanged from herdr-app 0.1.21 with herdr-app --skill. For a different version check its current built-in manual first. The following instructions are local workflow preferences.

The orchestration tabs setting includes a standing request for one named, non-focusing desktop tab per new worker. Follow its worker-tabs instructions when applicable. Use the desktop CLI only for the requested window operation. Inspect layout with `herdr-app ls` or `herdr-app status` before changing it. Match actual space, tab and pane IDs. A Core terminal address is different from a desktop pane ID. Avoid moving focus, creating visible UI or closing existing work unless explicitly requested. Do not run bare herdr-app to inspect a session.

A working desktop window alone does not establish a live Core caller. For delegation use the herdr-core skill. Never stop or restart the app or its server as a diagnostic. Keep unrelated terminal titles, paths and content out of reports.
