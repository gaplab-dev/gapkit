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

The run integrates in its own worktree, the integration tree, and leaves the human's main checkout as it was. Its lifecycle is in `<plugin>/shared/integration-tree.md`.

1. **Main checkout and integration tree**: follow `<plugin>/shared/integration-tree.md` "Where it goes" and "Create": the main checkout's snapshot and dirty check, the worktree on `gapkit/<slug>`, its path in `state.md` and `plan.md`, and the local config copy.
2. **Test prerequisites and setup command** (`repo-rules.md`): the services the suite needs (database, cache, emulators), and the setup command for a fresh worktree. Ask the human once to approve starting the services that aren't running and running the setup command in the tree, and show the copied config paths in the same question (never their values). Then do both. Use the repo's own local configuration for the services' credentials, and keep secret values out of every run file.
3. **Baseline in the tree**: run the repo's test, typecheck and lint commands in the integration tree (`integration-tree.md` "Working in the tree"), so a broken setup shows before Gate 1. Record pass/fail and the full suite duration in seconds.
4. **Preflight audit**: spawn `test-auditor` with "Audit: preflight" and the integration tree's absolute path. Its findings are reported at Gate 1, not fixed.

## 6. Gate 1

Present the plan as `gates.md` describes. Apply the routing rules for fable offers and the lean suggestion. Wait for approval. On changes: revise, show only what changed, and wait again.

**On cancel**, remove the integration tree per `<plugin>/shared/integration-tree.md` "Removal": preflight created it before Gate 1, and nothing else would. The branch `gapkit/<slug>` stays; it holds no work of the run yet.

## 7. Run the workflow

Call the Workflow tool with `scriptPath: "<plugin>/skills/lead/workflows/build.js"` and `args` built from the approved plan. The args shape is documented at the top of that script. Notes:

- `pluginRoot` is `<plugin>`; `runDir` and `lessonsDir` are absolute paths.
- `integrationTree` is the absolute path on the `Integration tree:` line of `state.md`. The integrator and QA work there. It is required: without it, or with a relative path, the workflow starts no agent.
- Model and effort for every role come from `routing.md`, adjusted for `--lean` and fable.
- `maxParallel` is the plan's value (default 3).
- `agentPrefix` per `spawning.md`.
- `done`, `resume` and `answers` are empty on the first run.

## 8. After the workflow returns

**An `{ error }` result** means the workflow rejected its `args` and stopped before starting any agent; the message names what was wrong. Nothing ran, so there is nothing to record: fix the `args` and run it again. Otherwise:

1. Update each ticket's `Status:` line; write each blocker into its ticket under `## Blocker`; append the returned assumptions to `assumptions.md`.
2. **Blocked or failed tickets**: ask the human about all of them in one message. For each one, dropping it is also a choice: offer it, naming the tickets that depend on it. When a ticket failed because it depends on one that is not in the plan, ask whether to drop it too, re-plan it without that dependency, or put the missing ticket back. For a ticket that failed at the top of the escalation ladder, offer the three ways forward in `blockers.md`. For a denied command, ask whether it may run; on approval run it yourself here, and pass its outcome as that ticket's answer. Record the answers in the ticket files.
3. If an answer changes the plan (a class A change), revise the plan and go back to Gate 1, showing only what changed. Once it is approved, or when nothing in the plan changed, run the workflow again with the same script and `args` (with the approved changes, if any), plus `done` (each finished ticket and its branch), `resume` (each blocked or failed ticket's `branch`, `attempt` and `route`, as the workflow returned them; leave out a ticket that came back without them, and it starts fresh) and `answers` (ticket ID → the human's answer). Finished tickets are skipped; blocked and failed tickets continue on a new attempt from their last branch, on the same model; dependent ones run.
4. **QA not run**: QA runs only when no ticket is blocked, failed or skipped, because a pass over a partial integration branch would have to run again once the rest merges. When the workflow returns `qaNotRun`, keep `qa` in the rerun's `args`, so QA runs at the end of the rerun that finishes the pending tickets. Dropping a ticket is a class A change (it changes the ticket graph), so step 3's Gate 1 applies: the revised plan removes the ticket from `tickets` and `layers`, and for each ticket that depends on it either drops that one too or re-plans it without the dependency. Update the ticket files to match: `Status: dropped`, and the dependency line of each re-planned ticket. After approval, do step 3's rerun even if nothing is left to implement, so QA still runs. If the run reaches Gate 2 with QA not run, say so under what was done, with `qaNotRun.reason`.
5. **QA must-fix findings**: write one fix ticket per finding and run the workflow once more for them. Findings still open after that round go to Gate 2.

## 9. Catch up with the base branch

The base branch may have moved during the run. In the integration tree (`integration-tree.md` "Working in the tree"), `git fetch` and merge the latest base branch into `gapkit/<slug>`, then run the full suite, typecheck and lint there. A conflict you can't resolve with both sides' intent kept, or a red suite, is a blocker: handle it as in step 8.

## 10. Gate 2

1. **PR shape**: one PR for the run. With more than 5 tickets, also offer one PR per graph layer, stacked in layer order, so each stays reviewable; the human picks at Gate 2.
2. Spawn a `writer` for each outgoing text: the PR body (or bodies), ticket comments, new tickets.
3. **Lessons for gapkit**: for each new lesson that would help any gapkit user, not just this repo, prepare an upstream proposal as `lessons.md` describes.
4. Present Gate 2 as `gates.md` describes, with the integration tree handled per `<plugin>/shared/integration-tree.md` "At Gate 2": the main checkout's outcome check, the tree's actions (with or without a PR), and the unmerged attempt branches listed.
5. Run only the approved actions, one command or tool call each, with the repo's tracker tool and git; gapkit's gate hook asks the human to confirm each one. Push under the repo's branch naming convention when it has one.
6. Last, delete the run's attempt branches and their worktrees per `integration-tree.md` "At Gate 2", without asking.

Return to the lead skill's step 8.
