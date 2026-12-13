# Handoff and resume

A lead run can outlive its session: the session closes, the machine sleeps, or the context grows until quality drops. `state.md` in the run folder is the handoff, always ready, so any new session can pick the run up.

## Keeping `state.md` current

Create it from `<plugin>/shared/templates/state.md` when the run folder is created. Update it:

- at every phase boundary (after context, grill, spec, Gate 1, the workflow returning, blockers resolved, Gate 2),
- before every message that asks the human something,
- whenever a ticket finishes or a branch changes.

Every update sets `Updated:` and rewrites **Next step** as one action a fresh session could start with. When Gate 2 opened a PR, set `PR:` and `Status: pr-open`: the run waits for review. Set `Status: done` when the run closes.

## Resuming (`--resume <slug>`)

1. Read `.gapkit/runs/<slug>/state.md`, then `spec.md`, `plan.md`, the tickets and `assumptions.md`.
2. Set `Session:` to the current session. A `pr-open` run continues in follow-up mode and keeps its status; any other run gets `Status: active`.
3. Check the branches `state.md` names still exist; report any that don't. When `Integration tree:` is a path, or `state.md` has no `Integration tree:` line (a legacy run), check the tree per `<plugin>/shared/integration-tree.md` "Resume": recreate it when missing, and handle a legacy run as that section says.
4. Continue from **Next step** in the mode file for `Mode:`. For the workflow phase, pass the done tickets as `done`, so finished work isn't redone.
5. Tell the human, in two or three lines, where the run stands and what happens next.

## Context pressure

gapkit's hook watches the lead session's context and adds a note when it passes about 150k, 350k and 500k tokens. Respond by level:

| Level | Response |
|---|---|
| Over 150k | Keep `state.md` exact; hand large reads and searches to subagents instead of reading in the main session. |
| Over 350k | Plan a handoff at the next phase boundary: tell the human it's coming. |
| Over 500k | At the next safe point (no agent running, nothing half-written), bring `state.md` fully up to date, then ask the human to continue in a new session with `/gapkit:lead --resume <slug>`. |

A safe point is the end of a phase or the moment before a gate message. Never hand off in the middle of a workflow run: let it return first.
