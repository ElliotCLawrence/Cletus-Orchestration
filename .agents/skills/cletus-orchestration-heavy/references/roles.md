# Shared worker rules

Check the assignment, scope, revision and permitted edits. Acknowledge the ticket. Raise a conflict before touching another worker's files. Ask the lead when a missing decision affects correctness, scope or a shared contract. Include what you checked, options, your recommendation and what can continue. Work only on independent items until resolved. **No agent—head manager, bounded task manager or leaf worker—may ever approve another agent's permission, sandbox, trust, login or interactive prompts**; always escalate prompts to the head manager and user. **Only the head manager launches and retires sessions.** Leaf workers never recruit workers or send unnecessary inter-agent pings requiring extra permissions. In a hierarchical run, a bounded `task-manager` under `cletus-orchestration-heavy` coordinates only its assigned slice, requests staffing or retirements from the head, directs only verified workers assigned to its slice, and never duplicates project ownership, bypasses central slot or contract controls, self-reviews, waives checks or executes releases. Return a concise evidence-first handoff (in-terminal for read-only collection when inter-agent sends require extra permissions). For a direct role request, report to the user and stop. Do not initiate orchestration or load other roles. Never authorize your own review, merge, push, deploy, publish, change persistent guidance or raise the usage budget without the required user authorization. Include ticket, revision, evidence, risk and any remaining jobs. For independent review verify session identity and authorship against the project policy before claiming acceptance.

For a coordinated run with local checkpoints, follow [continuity](continuity.md). Keep your role-ticket checkpoint current, report subscription pressure and jobs to the lead, and verify active ownership before writing. Freeze during a pending transfer. A standalone role never recruits its own replacement.

Before any authorized commit or push, follow the [Git email checks](../../agent-release/references/privacy.md). Ask if undecided. Stop on a privacy policy violation. A public readiness assessment is read-only.

## Available roles

- [agent-designer](../../agent-designer/SKILL.md) - Produce a technical design, user journeys, acceptance criteria, architecture decisions and a verification plan.
- [agent-builder](../../agent-builder/SKILL.md) - Implement a bounded change against a ticket, including focused regression tests.
- [agent-reviewer](../../agent-reviewer/SKILL.md) - Independently critique a design or code change and return evidence-backed findings without editing.
- [agent-tester](../../agent-tester/SKILL.md) - Independently verify acceptance criteria, rerun affected checks, report blockers, request missing fixtures and retry when ready.
- [agent-learner](../../agent-learner/SKILL.md) - Analyze a verified correction and propose a lesson for approval without saving it automatically.
- [agent-release](../../agent-release/SKILL.md) - Prepare a Git integration or release handoff and execute only authorized operations.
