# Optional project instructions

After confirming a new project's location, wait until its root exists and any authorized clone or scaffolding is complete. Inspect existing project guidance. Run the preview from that root using the absolute path to the **installed cletus-orchestration-heavy skill's** script. Replace the paths below. Use the physical directory with exact casing.

```sh
node "/path/to/cletus-orchestration-heavy/scripts/instructions.cjs" "/absolute/project/root"
```

Review the [template](project-template.md) and preview. Offer missing files once during project setup, alongside the staffing proposal. Name the files and explain that they can be committed and shared, while the local checkpoint folder stays separate. Offer AGENTS.md for Codex or Antigravity, CLAUDE.md for Claude Code and GEMINI.md for Gemini CLI or Antigravity. Offer all three for portability. If another instruction already covers the client, avoid duplicate guidance. If everything exists, report what was preserved and skip the offer.

> Would you like me to add short instructions so a new agent can answer “Where did we leave off?” I can add all three missing files, just the ones you choose, or skip them. Existing instructions will stay untouched.

Wait for the user's choice before writing. Honor an earlier answer. A refusal lasts through setup. Record it only in an already authorized project ledger if available. Never create a ledger to remember a refusal. Do not repeat this offer for routine work in existing projects.

After approval, use only the selected filenames. This example assumes approval for two files.

```sh
node "/path/to/cletus-orchestration-heavy/scripts/instructions.cjs" "/absolute/project/root" --create AGENTS.md CLAUDE.md
```

The helper creates files exclusively in its working directory. It skips existing paths, links and case variants. Exit 1 means a file operation failed and other files may have been created. Exit 2 means invalid arguments or setup. Verify each result and report partial writes. Never replace, append to or remove existing guidance without a separate request. This choice does not approve local records, worker launches, leadership changes or Git operations.
