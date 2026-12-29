# Cletus Orchestration desktop app

A window and tray icon for watching and steering [autopilot](../.agents/skills/autopilot/SKILL.md) runs. It also lists the agents open in Herdr, if Herdr Core is running. The app itself uses no tokens.

- **Runs:** progress, usage limits and stuck tasks. Answer a task, pause, stop, resume or skip.
- **Tray icon:** a ring when idle, a dot in a ring while working, a solid disc when a task needs you.
- **Notifications:** a task needs you, or a run finished, paused, stopped or is not responding.
- **Map:** choose Map to see who is working for whom, what each one is doing and which model it uses.
- **Herdr agents:** name, folder, status, model, who started it and the titles of its running helpers. Read-only. Agents on other computers stay hidden until you tick the box, and their models are not shown.

Herdr does not report models. The app takes the model from the agent's command line, or else from the newest Claude Code or Codex session file for that folder on this computer. It reads the end of that file, keeps only the model name and sends nothing anywhere. If two agents of the same kind share a folder, it shows "model not reported" instead of guessing.

Closing the window keeps the tray icon. Quitting from the tray does not stop a run. After you open the app once, autopilot opens it instead of a browser tab.

## Build

You need [Rust](https://rustup.rs), Node.js 24 and the [Tauri requirements](https://v2.tauri.app/start/prerequisites/) for your system.

```sh
cd app
cargo test
npx @tauri-apps/cli@2 build
```

Installers are written to `app/target/release/bundle`. They are not signed, so Windows and macOS show a warning. Only Windows has been tried by hand so far.

The page is shared with the skill's web viewer (`view.html`). `src/runs.rs` follows the same rules as `view.mjs` and `requests.mjs`, so change them together.
