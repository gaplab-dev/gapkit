# Build mode

From intake to code on a local branch, then outgoing actions at Gate 2. Shared rules live in `<plugin>/shared/`; spawning one-off agents follows `spawning.md` there.

## 1. Context

Gather what the work needs, human-made sources first (`repo-rules.md` lists where). Fetch the ticket and its comments with the repo's tracker tool. For a wide sweep, spawn `researcher` agents on separate questions in parallel, and use `Explore` for the codebase. Keep a list of claims with their sources; it feeds the spec. Conflicts between human-made sources go to the grill.

**Size check.** When the work qualifies for the fast path (`<plugin>/skills/lead/modes/build-fast.md` lists the conditions), offer it in one line. On agreement, follow that file instead of the rest of this one.

## 2. Grill

Invoke the `gapkit:grill` skill with the context. It ends when its stop rule holds.

## 3. Spec, design, tickets, plan

Invoke the `gapkit:spec` skill. It writes `spec.md`, runs the `architect` (or records why it was skipped), and writes the tickets and `plan.md`. Class A questions it surfaces go back to step 2.

## 4. Devil's advocate

Spawn `devils-advocate` on the spec, design, tickets and plan (with `--lean`, only when there are more than 3 tickets). For each objection: accept it and revise, or reject it with your reason. Keep both for Gate 1.

## 5. Preflight

1. `git status --porcelain` must be empty. Uncommitted changes are a class A question: ask whether to commit, stash or stop.
2. **Test prerequisites** (`repo-rules.md`): services the suite needs (database, cache, emulators). If any isn't running, ask the human once to approve starting them with the repo's command, then start them. Use the repo's own local configuration for their credentials, and keep secret values out of every run file.
3. Run the repo's test, typecheck and lint commands. Record pass/fail and the full suite duration in seconds.
4. Spawn `test-auditor` with "Audit: preflight". Its findings are reported at Gate 1, not fixed.
5. Create the integration branch from the current commit and check it out: `git checkout -b gapkit/<slug>`. The integrator merges into this checkout, so it stays on this branch for the whole run.

## 6. Gate 1

Present the plan as `gates.md` describes. Apply the routing rules for fable offers and the lean suggestion. Wait for approval. On changes: revise, show only what changed, and wait again.

## 7. Run the workflow

Call the Workflow tool with `scriptPath: "<plugin>/skills/lead/workflows/build.js"` and `args` built from the approved plan. The args shape is documented at the top of that script. Notes:

- `pluginRoot` is `<plugin>`; `runDir` and `lessonsDir` are absolute paths.
- Model and effort for every role come from `routing.md`, adjusted for `--lean` and fable.
- `maxParallel` is the plan's value (default 3).
- `agentPrefix` per `spawning.md`.
- `done`, `resume` and `answers` are empty on the first run.

## 8. After the workflow returns

1. Update each ticket's `Status:` line; write each blocker into its ticket under `## Blocker`; append the returned assumptions to `assumptions.md`.
2. **Blocked or failed tickets**: ask the human about all of them in one message. For each one, dropping it is also a choice: offer it, naming the tickets that depend on it. When a ticket failed because it depends on one that is not in the plan, ask whether to drop it too, re-plan it without that dependency, or put the missing ticket back. For a ticket that failed at the top of the escalation ladder, offer the three ways forward in `blockers.md`. For a denied command, ask whether it may run; on approval run it yourself here, and pass its outcome as that ticket's answer. Record the answers in the ticket files.
3. If an answer changes the plan (a class A change), revise the plan and go back to Gate 1, showing only what changed. Once it is approved, or when nothing in the plan changed, run the workflow again with the same script and `args` (with the approved changes, if any), plus `done` (each finished ticket and its branch), `resume` (each blocked or failed ticket's `branch`, `attempt` and `route`, as the workflow returned them; leave out a ticket that came back without them, and it starts fresh) and `answers` (ticket ID → the human's answer). Finished tickets are skipped; blocked and failed tickets continue on a new attempt from their last branch, on the same model; dependent ones run.
4. **QA not run**: QA runs only when no ticket is blocked, failed or skipped, because a pass over a partial integration branch would have to run again once the rest merges. When the workflow returns `qaNotRun`, keep `qa` in the rerun's `args`, so QA runs at the end of the rerun that finishes the pending tickets. Dropping a ticket is a class A change (it changes the ticket graph), so step 3's Gate 1 applies: the revised plan removes the ticket from `tickets` and `layers`, and for each ticket that depends on it either drops that one too or re-plans it without the dependency. Update the ticket files to match: `Status: dropped`, and the dependency line of each re-planned ticket. After approval, do step 3's rerun even if nothing is left to implement, so QA still runs. If the run reaches Gate 2 with QA not run, say so under what was done, with `qaNotRun.reason`.
5. **QA must-fix findings**: write one fix ticket per finding and run the workflow once more for them. Findings still open after that round go to Gate 2.

## 9. Catch up with the base branch

The base branch may have moved during the run. On the integration branch, `git fetch` and merge the latest base branch, then run the full suite, typecheck and lint. A conflict you can't resolve with both sides' intent kept, or a red suite, is a blocker: handle it as in step 8.

## 10. Gate 2

1. **PR shape**: one PR for the run. With more than 5 tickets, also offer one PR per graph layer, stacked in layer order, so each stays reviewable; the human picks at Gate 2.
2. Spawn a `writer` for each outgoing text: the PR body (or bodies), ticket comments, new tickets.
3. **Lessons for gapkit**: for each new lesson that would help any gapkit user, not just this repo, prepare an upstream proposal as `lessons.md` describes.
4. Present Gate 2 as `gates.md` describes. Include, as an action of its own, cleaning up the run's attempt branches and worktrees (`git worktree list`, `git branch --list 'gapkit/<slug>-*'`).
5. Run only the approved actions, one command or tool call each, with the repo's tracker tool and git; gapkit's gate hook asks the human to confirm each one. Push under the repo's branch naming convention when it has one.

Return to the lead skill's step 8.
