# Build mode

From intake to code on a local branch, then outgoing actions at Gate 2. Shared rules live in `<plugin>/shared/`; spawning one-off agents follows `spawning.md` there.

## 1. Context

Gather what the work needs, human-made sources first (`repo-rules.md` lists where). Fetch the ticket and its comments with the repo's tracker tool. For a wide sweep, spawn `researcher` agents on separate questions in parallel, and use `Explore` for the codebase. Keep a list of claims with their sources; it feeds the spec. Conflicts between human-made sources go to the grill.

## 2. Grill

Invoke the `gapkit:grill` skill with the context. It ends when its stop rule holds.

## 3. Spec, design, tickets, plan

Invoke the `gapkit:spec` skill. It writes `spec.md`, runs the `architect` (or records why it was skipped), and writes the tickets and `plan.md`. Class A questions it surfaces go back to step 2.

## 4. Devil's advocate

Spawn `devils-advocate` on the spec, design, tickets and plan (with `--lean`, only when there are more than 3 tickets). For each objection: accept it and revise, or reject it with your reason. Keep both for Gate 1.

## 5. Preflight

1. `git status --porcelain` must be empty. Uncommitted changes are a class A question: ask whether to commit, stash or stop.
2. Run the repo's test, typecheck and lint commands. Record pass/fail and the full suite duration in seconds.
3. Spawn `test-auditor` with "Audit: preflight". Its findings are reported at Gate 1, not fixed.
4. Create the integration branch from the current commit and check it out: `git checkout -b gapkit/<slug>`. The integrator merges into this checkout, so it stays on this branch for the whole run.

## 6. Gate 1

Present the plan as `gates.md` describes. Apply the routing rules for fable offers and the lean suggestion. Wait for approval. On changes: revise, show only what changed, and wait again.

## 7. Run the workflow

Call the Workflow tool with `scriptPath: "<plugin>/skills/lead/workflows/build.js"` and `args` built from the approved plan. The args shape is documented at the top of that script. Notes:

- `pluginRoot` is `<plugin>`; `runDir` and `lessonsDir` are absolute paths.
- Model and effort for every role come from `routing.md`, adjusted for `--lean` and fable.
- `maxParallel` is the plan's value (default 3).
- `done` and `answers` are empty on the first run.

## 8. After the workflow returns

1. Update each ticket's `Status:` line; write each blocker into its ticket under `## Blocker`; append the returned assumptions to `assumptions.md`.
2. **Blocked or failed tickets**: ask the human about all of them in one message. For a ticket that failed at the top of the escalation ladder, offer the three ways forward from `routing.md`. Record the answers in the ticket files.
3. If an answer changes the plan (a class A change), revise the plan and go back to Gate 1, showing only what changed. Otherwise run the workflow again with the same script and `args`, plus `done` (each finished ticket and its branch) and `answers` (ticket ID → the human's answer). Finished tickets are skipped; blocked and dependent ones run.
4. **QA must-fix findings**: write one fix ticket per finding and run the workflow once more for them. Findings still open after that round go to Gate 2.

## 9. Gate 2

1. Spawn a `writer` for each outgoing text: the PR body, ticket comments, new tickets.
2. Present Gate 2 as `gates.md` describes. Include, as an action of its own, cleaning up the run's attempt branches and worktrees (`git worktree list`, `git branch --list 'gapkit/<slug>-*'`).
3. Run only the approved actions, with the repo's tracker tool and git. Push the integration branch under the repo's branch naming convention when it has one.

Return to the lead skill's step 8.
