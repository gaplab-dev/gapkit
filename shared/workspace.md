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
│   ├── main-checkout.txt     the main checkout's HEAD and status at preflight (integration-tree.md)
│   ├── attempts.txt          the run's attempt branches, selected at Gate 2 (integration-tree.md)
│   ├── tree/                 the integration tree: a git worktree on gapkit/<slug>; kept while a PR is open
│   ├── debug-tree/           debug mode: a temporary worktree for throwaway logging, removed afterwards
│   ├── report.md
│   └── .context-level        written by the context hook; safe to ignore
├── review-pr/<id>/           one folder per reviewed PR or branch (id: PR number, or branch with / as -)
│   ├── review.md             the draft review, kept after the review
│   └── tree/                 the review worktree, removed when the review ends
└── lessons/<role>.md         see lessons.md
```

A lead run in review mode keeps its `state.md` and report under `runs/<slug>/`, and the draft under `review-pr/<id>/`.

`<slug>` is short kebab-case from the intake, prefixed with the date: `2026-12-04-login-rate-limit`. A ticket ID from a tracker goes in the slug when there is one: `2026-12-04-gh-123-login-rate-limit`. A follow-up on a PR that no lead run opened uses `<date>-pr-<number>`.

New areas get their own top-level folder; add them to this layout when you add them.

## Before the first write

Run `git check-ignore -q .gapkit/probe` from the repo root. Exit 0 means `.gapkit/` is ignored. Any other exit: run the `setup` skill first, then check again.

## Writing elsewhere

gapkit writes outside `.gapkit/` only for the work itself: source and test files a ticket changes, on the run's local branch or a ticket worktree. The run's integration tree, where the lead and the integrator write the work, sits at `runs/<slug>/tree` but is a checkout of the repo: what is written there is the work, committed on `gapkit/<slug>`, not a run file (`<plugin>/shared/integration-tree.md`). The one other exception is a `review-pr` worktree, moved outside the repo when the repo's test runner would also pick up tests from inside `.gapkit/` (review-pr step 3). Everything else stays in `.gapkit/`.
