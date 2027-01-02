# Cletus Orchestration desktop app

The companion app for both flows in this suite: a window and tray icon for watching and steering [Efficient runs](../.agents/skills/cletus-orchestration-efficient/SKILL.md). It also shows the agents open in Herdr, which the [Heavy flow](../.agents/skills/cletus-orchestration-heavy/SKILL.md) uses, if Herdr Core is running, and lets you answer them. The app itself uses no tokens.

- **Usage:** how much of your Claude, Codex or Antigravity limits is used, for each platform with an agent open on this computer or a run under way. Checked every five minutes while the window is open, or when you choose **Refresh**. This uses no tokens.
- **Runs:** progress, usage limits and stuck tasks. Answer a task, pause, stop, resume or skip.
- **Projects:** choose one at the top to see only its runs and agents. Your Herdr spaces are the projects. A run belongs to the space its project was started from, or else to the space with its folder's name. Without a space, the folder is the project. Finished runs move to the overview. While Herdr is running, projects with an open space, an agent or a run under way are listed first, under "Open now", and the rest under "Not open". If all of them are open, or none, there is a single list. Lines at the top tell you about other projects with a run under way or something that waits for you.
- **Tray icon:** a ring when idle, a dot in a ring while working, a solid disc when a task needs you.
- **Notifications:** a task or an agent on this computer needs you, an agent finished its turn, or a run finished, paused, stopped or is not responding.
- **Map:** choose Map to see who is working for whom, what each one is doing and which model it uses.
- **Herdr agents:** name, folder, status, model, who started it, the titles of its running helpers, and how long it has been idle. Agents on other computers stay hidden until you tick the box. They are view only, and their models are not shown.
- **Stuck agents:** they pulse yellow (steady if your system asks for less motion) and join stuck tasks under "Needs you", with their screen. Answer with the key buttons, or choose **Open in Herdr**.
- **Finished agents:** they turn blue and say "may be waiting for your reply", because Herdr cannot tell a question at the end of a message from a finished job. Helpers that report to another agent are left out. Choose **Mark as read** when there is nothing to answer. The agent stays in the list, and turns blue again when it finishes something new.
- **Other agents:** click one on the map to see its screen, send it a message or open it in Herdr.

The app never answers or sends anything by itself. A key is pressed only if the agent is still waiting and its screen still shows what you saw. Messages are refused while a question waits, because the Enter after the text could choose an answer.

Herdr does not report models. The app takes the model from the agent's command line, or else from the newest Claude Code or Codex session file for that folder on this computer. It reads the end of that file, keeps only the model name and sends nothing anywhere. Claude Code records which session each window has open, so several in one folder are told apart. If two Codex agents share a folder, it shows "model not reported" instead of guessing.

**Appearance**, at the bottom of the page, switches between light, dark and the same as your computer.

Closing the window keeps the tray icon. Quitting from the tray does not stop a run. After you open the app once, an Efficient run opens it instead of a browser tab.

## Build

You need [Rust](https://rustup.rs), Node.js 24 and the [Tauri requirements](https://v2.tauri.app/start/prerequisites/) for your system.

```sh
cd app
cargo test
npx @tauri-apps/cli@2 build
```

Installers are written to `app/target/release/bundle`. They are not signed, so Windows and macOS show a warning. Only Windows has been tried by hand so far.

The page is shared with the skill's web viewer (`view.html`). `src/runs.rs` follows the same rules as `view.mjs` and `requests.mjs`, so change them together.

`icon.svg` is the app icon. `icon-small.svg` is a simpler drawing for the 16 and 24 pixel sizes in `icons/icon.ico`. The tray icon is drawn in `src/main.rs`, because its shape shows the state.

## A button in Herdr

[herdr-button](herdr-button) is a small add-on for the Herdr desktop app: a pug in Herdr's sidebar that opens this app or brings it to the front. Herdr's command palette gets the same action. It runs nothing else and uses no network.

Open this app once first, so that the button can find it. Then, from the repository folder:

```sh
node app/herdr-button/install.cjs
```

It copies the add-on into Herdr and adds the button to the layout you are using, just above the bottom of the sidebar. Your layout as it was is saved next to it, ending in `.before-cletus`. Updates replace Herdr's own layouts, so if you use one of those, it makes a copy whose name starts with `cletus` and prints the command that switches to it. Run it again after an update to this repository. To choose another layout, add `--layout NAME`.

To remove the button, delete the `cletus` block from your layout in `~/.config/herdr-app/layouts`, then the folder `~/.config/herdr-app/mods/cletus`.

Tried on Windows only. On macOS it uses `open`, and on Linux `setsid`.
