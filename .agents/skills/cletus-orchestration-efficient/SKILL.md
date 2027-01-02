---
name: cletus-orchestration-efficient
description: Cletus Orchestration Efficient (formerly autopilot), the flow for clear everyday tasks. Plans a goal as a queue of small tasks, then runs the queue unattended with a script that builds, tests, commits locally and gets an independent review for each task. Use when the user asks for efficient orchestration, Cletus Efficient, autopilot, an unattended or overnight run, a task queue, or to resume, check or retry one. Also use it to offer orchestration once when the user asks for a new project or several separate tasks without naming a flow. Not for a single quick edit, or for a Herdr team (cletus-orchestration-heavy).
---

# Cletus Orchestration Efficient

You plan and write briefs. [run.mjs](scripts/run.mjs) does the coordinating without a model: one AI tool builds, another reviews, and problems are parked for the user. Do not start other agents, relay messages between them or poll the run.

## Who does the work

Any one, two or three of Codex, Claude Code and Antigravity (Gemini) can run a queue. It uses those the user turned on in setup and has installed.

- **Two or three:** a different tool always reviews. Codex builds if it is there, otherwise Claude. Claude reviews if it is not building. They swap when one is near its limit, and Gemini is the backup reviewer. If no other tool has usage left, the run waits or pauses. A tool never reviews its own work to save time.
- **One:** it builds, and a fresh session of it that did not see the work reviews. Tell the user before the run that this is weaker, because both can miss the same thing.
- **Chosen by the user:** set `builders` and `reviewers` in the queue, such as `"builders": ["agy"]`.

## Start

- **Asked for by name:** go ahead. The approvals below still apply.
- **Not asked for, but the work is a new project or several separate tasks:** ask once whether to use Cletus, and which flow. Name Efficient for clear tasks and Heavy for unknown work, and say that Heavy costs more. If the user declines, work normally and do not ask again. Do not offer when `activation` is `explicit` in `~/.config/herdr-orchestration/preferences.json`.
- **Anything smaller:** do not mention it.

Once the project folder exists, run `node scripts/hello.mjs "<absolute project folder>" efficient` once per project in a conversation. It tells the app about the project. If it prints a pug, copy the pug and its line into your reply in a code block, because tool output is often folded away. If it prints a question, follow it before you start.

## 1. Plan

1. Check that this is the right flow. If the user cannot yet say what done looks like, or the work needs a deep design with a lot of discussion, suggest Heavy (the cletus-orchestration-heavy skill) for that part and say that it costs more. Let the user choose.
2. Read the code each task touches. Check that old findings and notes are still true, and look for local `autopilot/*` branches that already hold some of the work.
3. Settle product questions with the user now, in one batch. The builder cannot ask later.
4. For a new system or a choice that is costly to undo, write a one or two page design and run `--design` on it once. Fix the blockers. For a new system or a new screen, follow the agent-designer skill yourself for that design and show it to the user. Skip all this for ordinary changes.
5. Split the work into tasks that each make sense alone, usually under about 300 changed lines. Order them so that each builds on the last.
6. Show the user the task list, the risks and anything in the queue that loosens a limit. Get one approval for the whole queue, from the user directly. If another agent passes one on, ask the user to confirm it here.

A brief states the problem, the required behaviour, what must stay the same, what is out of scope and which test should fail today. Name the relevant files. The brief is the reviewer's checklist too.

For a `high` risk task the brief is also all that the tester gets. State what can be seen from outside: the command, request or page, its result, and any name or wording that must be exact.

## 2. Write the queue

Keep it in `<project>/.orchestration/queues/<name>/`, with one Markdown brief per task.

```json
{
  "name": "settings-fixes",
  "repo": "../../..",
  "tests": ["npm run check", { "run": "npm test", "network": true }],
  "proof": [{ "match": "\\.test\\.ts$", "run": "node --test {files}", "network": true }],
  "checklist": "sign-out, keyboard focus, screen reader messages",
  "pauseAt": { "codex": 80, "claude": 80 },
  "tasks": [
    { "id": "mute-notice", "title": "Keep the notice after a slow mute", "brief": "mute-notice.md" },
    { "id": "mute-label", "title": "Name the muted friend", "brief": "mute-label.md", "risk": "low", "after": ["mute-notice"] }
  ]
}
```

| Setting | Meaning |
| --- | --- |
| `risk` | `high` (sign-in, privacy, money, data changes): tests written first by a separate session. With Codex and Claude available, always built by Codex, and tested and reviewed by Claude Opus, waiting if needed. Otherwise by the tools there are. `normal`: a Codex build starts on a mid-range model (GPT-6.2 Sol) and moves to your usual one after a review finding or a second test failure. Reviewed by Opus. `low` (styles, tests, docs): the same, reviewed by Sonnet. |
| `testsFirst` | Per task: `true` or `false` overrides whether a separate session writes the tests. It needs `proof`. Another tool writes them if one is free. The builder cannot change those tests. If it disputes one, the tester looks once more, and a second dispute goes to the user. |
| `after` | Tasks this one needs. If one is parked, this one is not started. |
| `pauseAt` | Percent used, in any of a platform's windows, at which it gets no new work. |
| `maxWaitHours` | Longest wait for a reset, 6 by default. Beyond it the run pauses and can be resumed. |
| `network` | Lets that command use the network. Needed for tests that connect to localhost. |
| `proof` | How to run changed test files on the old code. At least one must fail there. Set `"proof": false` on a task that should not change behaviour. |
| `allowDelete`, `allowPackages` | Per task: permit deleted or renamed files, or changed packages, lockfiles and scripts. Tell the user. |
| `setup` | Trusted command run in each new worktree, such as `npm ci`. Usually unneeded for Node: worktrees sit inside the project and find its `node_modules`. |
| `view` | `false` stops the progress page from opening. |
| `models` | Optional names per role: `codex` and `claude` build, `easyCodex` and `easyClaude` start the easier tasks, `testClaude` writes tests, and `reviewClaude` reviews. The same names exist for `Codex` and `Gemini`, and `gemini` builds. Setting `codex` or `claude` also turns off the cheaper start for that platform, unless its `easy` name is set. |
| `env`, `builders`, `reviewers`, `maxTestFixes`, `maxReviewFixes` | Optional overrides. |

## 3. Run

```sh
node scripts/usage.mjs                    # usage on each platform
node scripts/run.mjs <queue.json> --check # checks the sandbox and current tests, uses no builder or reviewer
node scripts/run.mjs <queue.json>         # runs or resumes
node scripts/run.mjs <queue.json> --retry <task id>
```

It needs Node.js 24, `git`, and at least one of `codex`, `claude` and `agy` on PATH. Tests run in Codex's sandbox, which uses no model, so it needs the Codex CLI even if Codex is turned off. Without it, ask the user to install it. Use `"sandbox": "none"` only if they accept that tests can then change files anywhere on the computer. On Windows each tool must be an `.exe`, not an npm `.cmd` wrapper. If your own command tool is sandboxed, as in Codex and Antigravity, ask the user to approve running this one command outside that sandbox (`BypassSandbox` in Antigravity). It creates Git worktrees and starts other signed-in tools, and still runs builders and tests in their own sandbox. Start the run in the background and end your turn. Tell the user to keep the computer awake. When it exits, read only `.orchestration/autopilot/<name>/summary.md`. Exit code 0 means everything passed, 2 means something needs the user, 3 means paused for usage.

A run opens a local progress page in the browser and prints its address (normally `http://127.0.0.1:4717`). Give the user that address, unless the desktop app opened instead (see below). The page uses no tokens and shows every project that has used Efficient. Its Map view draws the run, its tasks, and each builder and reviewer with its model and current activity. There the user can answer a parked task and try it again, pause, stop, resume, or skip a task. Only the tab that opens by itself has these buttons. An address typed by hand gives a view-only tab with a button that opens one with controls. It stays up after the run and closes itself after 12 hours with no open tab and no active run. To reopen it, run `node scripts/view.mjs`. If the Cletus Orchestration desktop app has been opened on this computer, the run opens that instead of a browser tab. Set `"view": false` in the queue if the user does not want it.

The user may answer and resume on the page without telling you, so read `status.json` again before you retry or report. Their answers are in `answers.json` beside it. Never press the buttons, write to `requests/` or edit `answers.json` for the user.

For a parked task, read its reason and `open-problems.txt`, improve the brief or get the decision, then `--retry`. That starts the task again and keeps the old attempt on an `_old_` branch. Open diffs or raw logs only when the reason is not enough. A run that was paused or interrupted continues from its last commit or review.

## Limits

- Work lands on the local branch `autopilot/<name>`. The user's branch and files are not touched. Ask before merging, pushing, deleting branches or changing anything remote.
- Never add permissions, turn off the sandbox (`"sandbox": "none"`) or raise `pauseAt` just to get past a stop. Ask.
- The test sandbox blocks writes outside the worktree. A tool that writes into the project's shared `node_modules` fails there. For Vite, add `--configLoader native` to the build command in `tests` instead of changing the sandbox. Test commands can still read other files on the computer, and with `network` they can reach the internet. Variables that look like secrets are removed.
- The project's Git hooks do not run on these commits, because a hook could run builder-written code outside the sandbox. Put any check a hook makes in `tests`.
- A step already running can pass `pauseAt`, so leave some margin. Unreadable usage counts as unavailable.
- Gemini (Antigravity, `agy`) is denied every write and command, because in testing it wrote outside the project even in its own sandbox. When it builds, it returns its edits, and the script checks each path and writes them only inside the worktree. Like the test commands, it can still read other files on the computer. To leave it out of one queue, set `"reviewers": ["claude", "codex"]`.
- The run follows the choices saved by `node configure.cjs`. It stops if the queue names a tool they turned off, if they keep the user's email private and Git would use another address, or if they say to ask about the email and nobody has decided for this project. Ask the user, and run the command it prints only with their answer. Tell the user which choice stopped it. Never change the settings or the Git email without that answer. If `--check` notes that commits will use the real email address, ask the user whether that is fine before the run.
- Report what passed, what is parked, and the tokens from the summary. Say what was not checked. Include the minor issues from the reviewers' notes, which can become the next queue.
- After a merge the user approved, offer to delete the merged branch and to correct project notes that name an old commit.
