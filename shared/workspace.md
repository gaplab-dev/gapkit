# The `.gapkit/` workspace

`.gapkit/` at the consumer repo's root is where gapkit writes: specs, tickets, plans, reports, lessons. Git always ignores it, so nothing in it is committed or shared.

## Layout

```
.gapkit/
├── runs/<slug>/              one folder per lead run
│   ├── state.md              the handoff: phase, next step, done tickets (see handoff.md)
│   ├── spec.md
│   ├── design.md             architect proposal, when used
│   ├── tickets/NN-<slug>.md  status inside each ticket
│   ├── plan.md               revised on re-plan
│   ├── assumptions.md
│   ├── repro.md              debug mode: how the bug was reproduced
│   ├── report.md
│   └── .context-level        written by the context hook; safe to ignore
└── lessons/<role>.md         see lessons.md
```

`<slug>` is short kebab-case from the intake, prefixed with the date: `2026-12-04-login-rate-limit`. A ticket ID from a tracker goes in the slug when there is one: `2026-12-04-gh-123-login-rate-limit`. A follow-up on a PR that no lead run opened uses `<date>-pr-<number>`.

New areas get their own top-level folder; add them to this layout when you add them.

## Before the first write

Run `git check-ignore -q .gapkit/probe` from the repo root. Exit 0 means `.gapkit/` is ignored. Any other exit: run the `setup` skill first, then check again.

## Writing elsewhere

gapkit writes outside `.gapkit/` only for the work itself: source and test files a ticket changes, on the run's local branch or a ticket worktree. Everything else stays in `.gapkit/`.
