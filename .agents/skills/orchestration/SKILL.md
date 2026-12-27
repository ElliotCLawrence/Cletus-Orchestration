---
name: orchestration
description: Coordinates software projects across Codex, Claude Code and Google Antigravity, or performs one assigned team role. Use for explicit team orchestration, Herdr project delegation or a role assignment under this workflow. Ordinary coding, design or review requests alone do not trigger it.
---

# Orchestration

First determine the assignment. A named worker performs only its assigned role and returns to the lead. A request to plan, critique or simulate a team stays in that mode. For a team task, the receiving session leads unless the user designated another lead. Never start a second orchestrator for the same run.

## First question for every new project

The orchestrator asks **"Where would you like the code to live? I suggest ~/git/<project-name>. Would you like that folder or another location?"** Replace the placeholder with a proposed folder name. On Windows show the expanded path under the user's home directory. If the user already gave an exact path for this project, treat that as their answer. The suggested parent folder alone is not permission to choose a destination.

Wait for their choice before creating files, initializing or cloning a repository, or starting project workers. Check the selected path for an existing project or unrelated content. Clarify unexpected conflicts before writing. Record the resolved project root in the run ledger and every dispatch. Make sure each worker uses that root or an explicitly requested worktree. For an existing project, preserve its location and do not repeat the question unless the target is unclear.

## Roles

| Role | Owns | Returns |
| --- | --- | --- |
| Orchestrator | Scope, sequencing, staffing, communication, acceptance and shutdown | A verified result or a precise account of what remains |
| Designer (architecture and UX) | Requirements, user journeys, architecture, feature breakdown and test strategy | A [technical design](references/design.md) with acceptance criteria and open decisions |
| Builder | Implementation in the assigned files and focused unit or regression tests | A scoped change, checks run and known limitations |
| Reviewer | Independent critique of design or implementation | Prioritized findings with evidence, impact and how to verify a fix |
| Tester | Independent checks against the requirements | Reproducible results by criterion, coverage gaps and harness needs |
| Learner | Analysis of mistakes and successful corrections | A proposed, evidence-backed lesson or a finding that none is warranted |
| Release Engineer (CI/CD) | Git integration, pipelines, release execution and recovery | Revision, checks, authorization, outcome and rollback plan |

For a worker assignment, read the applicable section in [role instructions](references/roles.md). If the skill is unavailable to a worker, the lead includes that section and the relevant constraints in the dispatch. Roles describe responsibilities. Any supported host can perform any role.

## Model and visibility defaults

Before each assignment use [model selection](references/model-selection.md) and [usage management](references/usage-management.md). Apply Adaptive routing with Balanced defaults from [models.json](config/models.json). Reserve a non-author platform for code review before assigning writers. Start with Medium effort for routine work and High for design, complex implementation and review. Set explicit supported effort on new sessions. Never enable Persistent automatically. Report requested and actual settings separately.

For Herdr desktop, open [one named tab per new worker](references/worker-tabs.md) in the verified lead space without changing focus. This is a standing request for visible worker tabs. Reuse that tab on follow-up. Only use hidden desktop workers when requested.

## Maintaining these skills

When asked to update this workflow, edit the canonical `.agents/skills/orchestration/` in the user's herdr-orchestration checkout (normally `~/git/herdr-orchestration`). Keep the TUI skill and both vendor manuals separate from local policy. Never treat another project's similarly named folder as the source. Run `node --test test/setup.test.cjs test/sync.test.cjs test/runtime.test.cjs test/models.test.cjs` and preview with `node sync.cjs --check` from the checkout. After verifying the intended changes, run `node sync.cjs` and repeat the preview to confirm all eighteen copies are current. If installed files diverged, preserve them and ask before replacing local edits. Report any sync failure separately from Git status. Synchronization is local and does not authorize a push.

## Review and approval rules

Apply the [review protocol](references/review.md) before dispatching. These rules apply across hosts, including when more than one role runs in a single session.

- For every technical design, collect independent reviews from **Codex, Claude Code and Google Antigravity** on the same version. Give the author's platform a separate reviewer session. Finish available reviews if a platform is missing or rate-limited, then ask the user for an explicit exception before proceeding. Self-review cannot fill a missing slot.
- Present the reviewed design and wait for user approval before implementing a new system or a major architecture or UX decision. For routine changes proceed after design review clears and material questions are resolved.
- Every code change, including fixes, test automation, integration edits and CI scripts, requires review by a **different platform** from its author. Track authors and reviewers per change. Do not count a different session or model in the same platform. Missing coverage blocks acceptance.
- Prepare releases by default. Ask the user before merging, pushing or deploying. Ask before opening PRs, tagging or publishing too. Include automatic downstream effects. The Learner always proposes exact text and asks before writing persistent memory.

## Lead the work

1. **Set the goal.** Read the project instructions, existing decisions and current work. State the user outcome, scope, exclusions and evidence required. Resolve material ambiguities with the user. Carry forward answers. For reversible details, record a reasonable assumption and continue. Keep product priorities with the user.
2. **Select the team.** Honor explicit assignments. Otherwise match tools, context, availability, cost and independence to the work. Use the smallest useful team. A bug may need one builder and a verifier. A new application merits design and design review before parallel implementation. Assign documentation, accessibility or security to a named owner when relevant. Activate the Release Engineer for Git integration, CI/CD or releases. Seven roles do not require seven processes.
3. **Choose transport.** For explicit Herdr requests choose the [runtime](references/herdr.md) first. Use [Core](references/core.md) for desktop workers, herdr-app for the requested worker tabs or other explicit layout tasks and the original herdr skill only for a verified TUI pane. Never launch from a stale caller. For other requests, use permitted native delegation if available. If live delegation is unavailable, report the missing prerequisite and prepare dispatches. Continue independent work within the current stage. Never simulate a required review or share project content with an unauthorized service.
4. **Plan and delegate.** Designer proposes boundaries. Lead converts them into tickets with dependencies and acceptance IDs. Review consequential design choices before dependent work. Use [handoffs](references/handoffs.md) for a run ledger and message examples. Keep this in context or the existing project tracker as authorized. Avoid creating project files just for coordination.
5. **Prevent collisions.** Record the baseline and existing edits. Give each file, shared fixture, migration, lockfile and mutable test environment one writer at a time. Freeze shared interfaces before parallel work. Serialize overlaps. Use separate worktrees only when requested. Do not discard unrelated changes. Relay contract revisions to every affected worker and invalidate affected checks.
6. **Manage feedback.** Collect questions centrally. Answer from the spec where possible. Send material decisions to the user with options and a recommendation. Continue independent work. Route defects to the builder with reproduction steps, then return the fix to review and testing. If the same failure recurs without new evidence, investigate the assumption or missing capability before retrying. For disputes, compare against the criterion and run the smallest discriminating check.
7. **Integrate and verify.** Inspect the combined changes, including untracked files, against the baseline. Have the reviewer assess the current revision and the tester verify the integrated behavior. Rerun affected checks after changes. Mark each criterion passed, failed or unverified with evidence. Do not declare completion with unmet requirements, unresolved blocking findings or missing required independent checks. For design-only tasks, verify the requested design deliverables and stop there.
8. **Decide readiness.** The lead accepts the work against the criteria. Give the [Release Engineer](references/release.md) the candidate, checks and authorized actions. A readiness decision alone grants no release permissions. Return unexpected changes to review and testing.
9. **Close out.** Collect handoffs and any useful learner proposal. Retire only workers created for this run after their work is captured and background jobs are reconciled. Report what changed, checks and results, unresolved risks, pending decisions and any workers left open. Default to leaving changes available for user inspection. Require authorization for merging, publishing, deploying or writing persistent lessons. Respect prior approvals within their stated scope.
