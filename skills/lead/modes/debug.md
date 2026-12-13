# Debug mode

From a reported bug to a fix proven by a test that was **red** on the bug. Reports often come without steps to reproduce, so building the reproduction is your job. Shared rules live in `<plugin>/shared/`; spawning one-off agents follows `spawning.md` there.

## 1. Symptom

Gather the report: the ticket and its comments, error messages, logs, screenshots, the human's description. Pin down the symptom: expected versus actual, where it shows, how often, since which commit or version. Ask the human in one message only for what you can't find yourself (environment, data, account, timing).

## 2. Preflight

Build mode step 5, items 1 to 3 (main checkout and integration tree, test services and setup command, baseline in the tree). You reproduce in the integration tree, and the reproduction lands on `gapkit/<slug>` there; run every command and edit there, never in the main checkout (`<plugin>/shared/integration-tree.md` "Working in the tree").

## 3. Reproduce

Try these in order and stop at the first that shows the symptom:

1. An automated test that fails.
2. A script or command that produces it.
3. Steps against the running app with `gapkit:qa-api` or `gapkit:qa-ui`, given the integration tree's absolute path so they start the app from there.

The reproduction has to show **the reported symptom**: the same error, the same wrong output. A failure nearby is a different bug; note it and keep looking. Write `repro.md` in the run folder: what you ran, what you observed, what was expected.

When a test reproduces it, commit only that test on `gapkit/<slug>` in the integration tree (`test: reproduce <bug>`), confirmed red for the reported reason.

**No reproduction after three distinct approaches**: stop and bring the evidence to the human: what you tried, what each showed, your ranked hypotheses, and what information would unblock it. Offer the three ways forward in `blockers.md`. A fix without a reproduction goes ahead only on the human's explicit say; it then carries a test that pins the suspected cause, and the report says the bug was never reproduced.

## 4. Root cause

List two to four hypotheses, ranked. When more than one stays plausible and checking each takes real digging, spawn one investigator per hypothesis in parallel (`Explore`, or a `researcher` routed per `routing.md`'s hard-to-find-bug row), each asked to confirm or refute it with evidence: file and line, command output. Temporary logging goes on a throwaway branch in its own temporary worktree, never in the integration tree or the main checkout: `git worktree add -b gapkit/<slug>-debug "<run folder>/debug-tree" gapkit/<slug>`, with the run folder's absolute path. When that `git worktree add` fails (a leftover `gapkit/<slug>-debug`, say), write nothing there and ask the human. Every git write in it runs behind the guard in `<plugin>/shared/integration-tree.md` "Working in the tree", with `gapkit/<slug>-debug` as its branch. Afterwards, remove that worktree per `integration-tree.md` "Removal" (steps 1 to 3) and delete the branch.

The root cause is found when one cause explains every observed symptom and the reproduction, with evidence.

## 5. Gate 1

One message: the symptom, the reproduction (`repro.md`), the root cause with its evidence, the hypotheses ruled out, and the fix as one or more tickets with routing. Each fix ticket's acceptance criteria include: the reproduction passes unweakened, and the full suite stays green. Wait for approval. A cancel removes the tree as build mode step 6 says; the reproduction stays committed on `gapkit/<slug>`.

## 6. Fix

- A fix that qualifies for the fast path (`build-fast.md`): follow that file from step 4.
- Otherwise: write the tickets per build mode, then run build mode steps 7 and 8. Each implementer's ticket names the reproduction test; its red step confirms that test fails for the reported reason, and the `test-auditor` checks it wasn't weakened.

Then build mode steps 9 and 10 (catch up with the base branch, Gate 2).

**Lessons**: a hypothesis the evidence later overturned, or a reproduction that turned out to be a different bug, is a `lead` lesson.

Return to the lead skill's step 8.
