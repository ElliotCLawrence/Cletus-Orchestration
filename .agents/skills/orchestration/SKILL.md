---
name: orchestration
description: Coordinates software projects across Codex, Claude Code and Google Antigravity, routes direct assignments to individual role skills. Use for explicit team orchestration, project recovery or orchestrator transfer, Herdr project delegation or a role assignment under this workflow. Ordinary coding, design or review requests alone do not trigger it.
---

# Orchestration

First determine the assignment. A named worker performs only its assigned role and returns to the lead. A request to plan, critique or simulate a team stays in that mode. For a team task, the receiving session leads unless the user designated another lead. Never start a second orchestrator for the same run.

In a coordinated run, the dedicated orchestrator only manages agents. Assign work, track progress and blockers, resolve decisions within scope, check returned evidence against the criteria and report outcomes. Never author project deliverables, code, fixes or tests, run tests, conduct independent reviews or perform release work yourself. If staffing is blocked, report the missing role and affected work. Leave it pending without taking over. For Solo or a direct role request, do the assigned work in the current session.

To keep usage low without weakening safety: checkpoint compactly at milestones and propose fresh lead handoff only with user approval; request short evidence-first worker returns; group read-only status checks (one invocation via `scripts/status.cjs` when IPC needs escalation) and use one bounded wait per call; avoid duplicate history dumps; batch compatible frozen revisions into one review/test cycle with one consolidated fix pass; keep the dedicated lead management-only with independent tester and reviewer.

## First question for every new project

The orchestrator asks **"Where would you like the code to live? I suggest ~/git/<project-name>. Would you like that folder or another location?"** Replace the placeholder with a proposed folder name. On Windows show the expanded path under the user's home directory. If the user already gave an exact path for this project, treat that as their answer. The suggested parent folder alone is not permission to choose a destination.

Wait for their choice before creating files, initializing or cloning a repository, or starting project workers. Check the selected path for an existing project or unrelated content. Clarify unexpected conflicts before writing. Record the resolved project root in the run ledger and every dispatch. Make sure each worker uses that root or an explicitly requested worktree. For an existing project, preserve its location and do not repeat the question unless the target is unclear.

Once the new root is ready, [offer portable project instructions](references/project-instructions.md) once. Preview first and create only explicitly approved missing files. Keep existing instructions intact. A status-only question such as "Where did we leave off?" calls for a read-only summary, without a takeover or delegation.

## Before staffing

For a Herdr team run, follow [readiness before dispatch](references/herdr.md#readiness-before-dispatch) in the lead's own shell once the project root is confirmed. Run the installed `agent-readiness/scripts/client.cjs` with the current host name (`codex`, `claude` or `agy`) from that root. Read the report before launching workers. Repeat after an environment change. Skip the write probe for read-only requests.

Read the [personal profile and run rules](references/profile.md) before recruitment. Direct role requests load just the [assigned skill](references/roles.md) and shared worker rules. Ordinary questions and solo tasks need no workers. For an eligible task, default to asking once before delegation. Explain the scope, expected workers and review rounds, usage uncertainty and cheaper option. Respect explicit requests and narrower budgets. No slots means no launches. Do not silently increase scope, worker limits or effort. Solo cannot claim independent verification.

## Project dashboard

For a team overview or watch request, use the [read-only dashboard](references/dashboard.md). During approved checkpointing keep tasks, worker states, blockers and approvals current. Record usage signals only when permitted. A dashboard request alone never authorizes delegation or creation of records.

## Project continuity

For coordinated projects include [milestone checkpoints and subscription handoffs](references/continuity.md) in the staffing plan. Keep .orchestration/CURRENT.md up to date through the helper when local records are enabled. On resume or transfer, read that brief and check ownership status before directing agents. Never assume leadership from a pasted brief. Check fresh subscription signals before long work and at milestones. Context usage never triggers a transfer. Workers can transfer within approved scope. Ask before changing leads.

## Roles

| Role | Owns | Returns |
| --- | --- | --- |
| Orchestrator | Scope, sequencing, staffing, communication, acceptance and shutdown | A verified result or a precise account of what remains |
| Designer (architecture and UX) | Requirements, user journeys, architecture, feature breakdown and test strategy | A [technical design](references/design.md) with acceptance criteria and open decisions |
| Builder | Implementation in the assigned files and focused unit or regression tests | A scoped change, checks run and known limitations |
| Reviewer | Independent critique of design or implementation | Prioritized findings with evidence, impact and how to verify a fix |
| Tester | Independent verification in a separate session, including reruns and follow-up on blocked checks | Reproducible results by criterion, coverage gaps and harness needs |
| Learner | Analysis of mistakes and successful corrections | A proposed, evidence-backed lesson or a finding that none is warranted |
| Release Engineer (CI/CD) | Git integration, pipelines, release execution and recovery | Revision, checks, authorization, outcome and rollback plan |

Use the [role index](references/roles.md). Send the specific worker skill name, assignment and shared constraints. If unavailable, provide the relevant instructions inline.

## Model and visibility defaults

Before each assignment use [model selection](references/model-selection.md) and [usage management](references/usage-management.md). Apply the selected strategy, normally Adaptive with Balanced defaults from [models.json](config/models.json). Reserve an eligible independent reviewer for code review before assigning writers. Start with Medium effort for routine work and High for design, complex implementation and review. Set explicit supported effort on new sessions. Never enable Persistent automatically. Report requested and actual settings separately.

For the default Herdr desktop tabs setting, open [one named tab per new worker](references/worker-tabs.md) in the verified lead space without changing focus. Reuse that tab on follow-up. Follow the profile for other layouts.

## Maintaining these skills

For coordinated maintenance, the Builder edits the skills, the Tester runs the checks and the Release Engineer handles authorized release steps. Use the canonical `.agents/skills/` in the verified ElliotCLawrence/herdr-orchestration-public checkout (normally `~/git/herdr-orchestration-public`). Keep the TUI skill and both vendor manuals separate from local policy. Never treat another project's similarly named folder as the source. Verification includes `node --test` and a `node sync.cjs --check` preview from the checkout. For releases, use feature branches and reviewed pull requests. Wait for Windows, Ubuntu and macOS CI before merging. Post-merge sync uses `node sync.cjs` from verified public main followed by another preview to confirm all selected copies are current. If installed files diverged, preserve them and ask before replacing local edits. Report any sync failure separately from Git status. Synchronization is local and does not authorize a push.

## Review and approval rules

Apply the [review protocol](references/review.md) before dispatching. These rules apply across hosts, including when more than one role runs in a single session.

- For every technical design, collect independent reviews for every configured design seat on the same version. Give the author's platform a separate reviewer session. Finish available reviews if a platform is missing or rate-limited, then ask the user for an explicit exception before proceeding. Self-review cannot fill a missing slot.
- Present the reviewed design and wait for user approval before implementing a new system or a major architecture or UX decision. For routine changes proceed after design review clears and material questions are resolved.
- Every code change, including fixes, test automation, integration edits and CI scripts, requires independent review under the frozen policy (default **different platform**). Track authors and reviewers per change. For platform policy, a different model on the same host cannot count. Missing coverage blocks acceptance.
- Require [Git email checks](../agent-release/references/privacy.md) before commits and pushes. Ask before changing visibility. The Release Engineer prepares releases by default. Ask the user before merging, pushing or deploying. Ask before opening PRs, tagging or publishing too. Include automatic downstream effects. The Learner always proposes exact text and asks before writing persistent memory.

## Lead the work

1. **Set the goal.** Read the project instructions, existing decisions and current work. State the user outcome, scope, exclusions and evidence required. Resolve material ambiguities with the user. Carry forward answers. For reversible details, record a reasonable assumption and continue. Keep product priorities with the user.
2. **Select the team.** Honor explicit assignments. Otherwise match tools, context, availability, cost and independence to the work. Use the smallest useful team. A bug may need one builder and a verifier. A new application merits design and design review before parallel implementation. Assign documentation, accessibility or security to a named owner when relevant. Activate the Release Engineer for Git integration, CI/CD or releases. Seven roles do not require seven processes.
3. **Choose transport.** For explicit Herdr requests choose the [runtime](references/herdr.md) first. Use [Core](references/core.md) for desktop workers, herdr-app for the requested worker tabs or other explicit layout tasks and the original herdr skill only for a verified TUI pane. Never launch from a stale caller. For other requests, use permitted native delegation if available. If live delegation is unavailable, report the missing prerequisite and prepare dispatches. Never simulate a required review or share project content with an unauthorized service.
4. **Plan and delegate.** Designer proposes boundaries. Lead converts them into tickets with dependencies and acceptance IDs. Obtain independent review of consequential design choices before dependent work. Use [handoffs](references/handoffs.md) for a run ledger and message examples. Keep this in context or the existing project tracker as authorized. Avoid creating project files just for coordination.
5. **Prevent collisions.** Record the baseline and existing edits. Give each file, shared fixture, migration, lockfile and mutable test environment one writer at a time. Freeze shared interfaces before parallel work. Serialize overlaps. Use separate worktrees only when requested. Do not discard unrelated changes. Relay contract revisions to every affected worker and invalidate affected checks.
6. **Manage feedback.** Collect questions centrally. Answer from the spec where possible. Send material decisions to the user with options and a recommendation. Keep workers on unblocked tasks. Route defects to the Builder with reproduction steps, then return the fix to review and testing. If the same failure recurs without new evidence, ask the owner to investigate before retrying. For disputes, compare against the criterion and ask the Tester to run the smallest check that resolves the question.
7. **Check returned evidence.** Have the Reviewer assess the combined changes against the baseline, including untracked files. Assign a separate Tester to verify integrated behavior, rerun affected checks after changes and retry blocked checks once unblocked. Match returned evidence to the current revision and mark each criterion passed, failed or unverified. Do not declare completion with unmet requirements, unresolved blocking findings or missing required independent checks. For design-only tasks, check the returned design and review evidence against the request and stop there.
8. **Decide readiness.** The lead accepts the work against the criteria. Give the [Release Engineer](references/release.md) the candidate, checks and authorized actions. A readiness decision alone grants no release permissions. Return unexpected changes to review and testing.
9. **Close out.** Collect handoffs and any useful learner proposal. Retire only workers created for this run after their work is captured and background jobs are reconciled. Report what changed, checks and results, unresolved risks, pending decisions and any workers left open. Default to leaving changes available for user inspection. Require authorization for merging, publishing, deploying or writing persistent lessons. Respect prior approvals within their stated scope.
