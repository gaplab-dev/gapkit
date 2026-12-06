---
name: spec
description: "Turn grilled decisions into a spec, an architect's design, tickets and a run plan under .gapkit/runs/<slug>/. Use after grilling in gapkit:lead, or when asked to write a spec and break it into tickets."
---

# Spec

`<plugin>` is the gapkit plugin root: `${CLAUDE_PLUGIN_ROOT}` (or the path your prompt names, when this file was read without substitution).

Three different things, kept apart:

- **Spec**: what the human wants built and how it behaves. Stable for the run.
- **Tickets**: the buildable pieces that together fulfil the spec.
- **Plan**: how this run will build them: order, parallelism, agents, models, QA.

## Steps

1. **Workspace.** Confirm the run folder exists per `<plugin>/shared/workspace.md` (create `.gapkit/runs/<slug>/` when running standalone).

2. **Spec.** Write `spec.md` from `<plugin>/shared/templates/spec.md`. Every statement cites a source or says "decided in grill". Disagreements and accepted fog go in their sections.

3. **Design.** For anything beyond a small, local change, spawn the `architect` per `<plugin>/shared/spawning.md` (opus/high, or fable when opted in). Class A open questions in its `design.md` go back to the grill before you continue. For a small change, skip it and write the reason in the plan.

4. **Tickets.** Write `tickets/NN-<slug>.md` from `<plugin>/shared/templates/ticket.md`, numbered from `01` in dependency order:
   - Each ticket is a vertical slice that can be tested on its own.
   - Each has acceptance criteria, each criterion checkable by a test.
   - Mark a ticket sensitive when it touches a sensitive area (`<plugin>/shared/routing.md` plus the repo's additions).
   - List the files each ticket likely touches. Tickets that share files go in sequence, never in the same parallel layer.

5. **Plan.** Write `plan.md` from `<plugin>/shared/templates/plan.md`:
   - Layers: tickets with no unmet dependency and no shared files form a layer.
   - Each step's agent, model and effort from `routing.md`, with the reason, adjusted for `--lean` and fable.
   - QA: `qa-api` when API routes changed, `qa-ui` when UI changed, `security-audit` when a sensitive ticket exists.
   - Risky local operations the run will need (dependency or tool installs, heavy builds).
   - Max parallel tickets: 3 unless the human set another value.
   - Cost: count the agents: per ticket one implementer and the reviewers, plus integration, QA, architect and devil's advocate; note how many run on opus or fable.

Done when every spec behaviour is covered by at least one ticket's acceptance criteria, every ticket has a routing in the plan, and the plan's layers respect dependencies and shared files.

## Repo rules

Looked up per `<plugin>/shared/repo-rules.md`:

- Extra sensitive areas, for marking tickets sensitive. Default: the areas in `routing.md`.
- Architecture decisions and design docs to cite. Default: none; the `architect` reads the existing code's structure.
- Test commands, for the plan's QA and preflight. Default: the manifest's scripts.
