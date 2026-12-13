# The integration tree

A build run integrates its work in a git worktree of its own, so the human's checkout keeps its branch and files for the whole run. This file holds the tree's lifecycle. Callers cite its sections by name, so keep the names.

## Terms

- **Integration tree**: the git worktree where `gapkit/<slug>` is checked out for the run. The integrator merges, runs the suite and resets there; on the fast path and in debug mode the lead edits and commits there.
- **Main checkout**: the human's own working copy, where the session started. A run leaves its `HEAD` and `git status --porcelain` as they were before the run ("At Gate 2" checks this).
- `<tree>` is the integration tree's absolute path, and `<run>` the run folder's absolute path, `.gapkit/runs/<slug>/` under the repo root.

## Where it goes

Always `<run>/tree`, that is `.gapkit/runs/<slug>/tree` under the repo root. There is no location outside the repo: next to the repo it can land inside a parent repo, and it would be outside the session's working directories.

`.gapkit/` is git-ignored but sits inside the main checkout, so a tool run from the main checkout can also see the tree's files. In preflight, read the repo's test, typecheck and lint configs and name each tool that would:

- **Vitest 4+**: its default `exclude` is only `**/node_modules/**` and `**/.git/**`, so it collects the tree's tests. One-line ignore: `exclude: [...configDefaults.exclude, '.gapkit/**']` in `test`.
- **ESLint 9 running `eslint .`**: flat config lints dot folders; only `.git` is ignored by default. One-line ignore: a config object `{ ignores: ['.gapkit/'] }`.
- **`bun test` and pytest** skip hidden folders: not affected.
- **Any other tool**: judge from its config. When unsure, name it as possibly affected.

Gate 1 lists the tools named, each with the one-line ignore the human could add. The run never edits those configs itself.

## Create

1. **Main checkout first.** In the main checkout, save `git rev-parse HEAD` and `git status --porcelain` (status codes and paths, no file contents) to `<run>/main-checkout.txt`; "At Gate 2" compares against it. Then check two things and ask about both in one message. Neither is a stop: go on with the human's answer.
   - The status output is not empty: say that those changes won't be in the run, because it starts from a commit, and ask: go on without them, or commit first. After a commit, save the snapshot again.
   - `HEAD` isn't the tip of the base branch (`git rev-parse HEAD` differs from `git rev-parse <base branch>`): say so, and ask whether to start from `HEAD` or from the base branch. The answer is `<start>` in step 2.
2. **The worktree.**
   - At a fresh preflight, first check `git rev-parse --verify --quiet refs/heads/gapkit/<slug>`. When the branch exists, that is a class A question (`<plugin>/shared/blockers.md`): pick a new slug, or reuse the branch with its commits. Never reuse it silently.
   - Also at a fresh preflight, refuse a slug that collides with another run's: it is another run's slug plus `-NN-aN`, `-r<n>` or `-debug`, or another run's slug is this slug plus one of those. Other runs are the folders in `.gapkit/runs/` and the names under `refs/heads/gapkit/` (`git for-each-ref --format='%(refname:lstrip=2)' refs/heads/gapkit/`). Those suffixes name attempt and debug branches, which are deleted without asking ("At Gate 2", debug mode), so a colliding run's branch could go with them. Pick another slug and tell the human why.
   - Create it: `git worktree add -b gapkit/<slug> "<tree>" <start>`.
   - Only when resuming a run, in `pr-followup`, or when the human chose to reuse the branch, check out the existing branch instead: `git worktree add "<tree>" gapkit/<slug>`.
   - **A standalone run** (a `<date>-pr-<n>` run that `gapkit:pr-followup` made for a PR no lead run opened) has no `gapkit/<slug>`: its tree holds the PR's head branch, `git worktree add "<tree>" <PR branch>`, and its `state.md` records that branch on the `Integration branch:` line. Wherever this file means the branch in the tree, such a run uses that branch; its attempt branches keep the `gapkit/<slug>-r<n>` names.
   - When git says the branch is already checked out elsewhere, ask the human to switch that checkout to another branch, or stop. Never switch the main checkout yourself.
3. **Record the path**: `Integration tree: <absolute path>` in `state.md`, and in `plan.md` when the run has one (the fast path and a standalone run have none). Record it as `git -C "<tree>" rev-parse --show-toplevel` prints it right after step 2, so the guard in "Working in the tree" compares like with like: git prints forward slashes and resolves symlinks.
4. **Copy local config**: the git-ignored files the suite or the app needs, such as `.env`.
   - The list comes from the repo's `.worktreeinclude` when it has one (Claude Code's format: gitignore syntax; only files that match it and that git ignores). Run this in the main checkout's root. It keeps git-ignored matches only, and leaves out paths inside dependency, build and tool folders, whose files belong to packages, not to the repo:

     ```sh
     git ls-files --others --ignored --exclude-from=.worktreeinclude \
       | grep -Ev '(^|/)(node_modules|\.venv|venv|vendor|__pycache__|dist|build|target|\.next|\.gapkit|\.claude/worktrees)/' \
       | while IFS= read -r f; do git check-ignore -q -- "$f" && printf '%s\n' "$f"; done
     ```

   - Without `.worktreeinclude`, use the repo rule "git-ignored files a fresh worktree needs" (`<plugin>/shared/repo-rules.md`), else the grill's answer. Leave out paths inside ignored dependency or build folders here too.
   - Skip a path the tree's branch tracks (`git -C "<tree>" ls-files --error-unmatch -- "$f"` succeeds): the copy would overwrite a committed file, and the check below would then delete it. Name it to the human, path only.
   - Copy each path with `cp`, creating its folder first, then check that the tree ignores it too, and delete the copy at once when it doesn't:

     ```sh
     mkdir -p -- "<tree>/$(dirname -- "$f")" && cp -p -- "$f" "<tree>/$f" \
       && { git -C "<tree>" check-ignore -q -- "$f" || rm -f -- "<tree>/${f:?}"; }
     ```

     The tree's `.gitignore` comes from `<start>`, not from the main checkout's working files, so a path ignored in the main checkout can show up untracked in the tree, one `git add -A` away from a commit. When the check fails, tell the human which path isn't ignored on the tree's branch (the path only), and go on without it unless the human resolves it, for example with an ignore rule committed on the branch; then copy it again through this step.
   - **Every copy goes through this step and its check**: the first copy, a re-copy when the human changes or adds such a file mid-run and asks for it, a secret file the human created (below), and `gapkit:pr-followup`'s copy at the start of each round.
   - **Never read, print or record the values.** No `cat`, `Read`, `grep` or diff on these files; run files hold paths only. The path list is shown to the human with the setup-command approval (step 5).
   - **Secret files** the human creates for a run go in the main checkout, never in the integration tree or a ticket worktree. Before asking for one, pick its path in the main checkout and confirm there that git ignores it, `git check-ignore -q -- "<path>"` (the file need not exist yet); give the human that path as an absolute path. The lead copies the file into the tree only through this step, with its checks.
5. **Setup command**: the repo rule "setup command for a fresh worktree" (`repo-rules.md`), run in the tree after the copy: `(cd "<tree>" && <setup command>)`. It is a risky local operation, so the human approves it once, in the same question as starting the test services, which also shows the copied paths. No symlinked dependency folders (`node_modules`, `.venv`): a link would run the branch against the main checkout's dependencies, and an install in the tree would change the human's.

## Working in the tree

- **The lead** runs tree commands as `git -C "<tree>" …` or in a subshell, `(cd "<tree>" && …)`, never with a bare `cd`. The tree sits inside the session's working directory, so a bare `cd` carries over to later calls, and a later `git status`, merge or Workflow call would run in the tree by mistake. File edits use absolute paths under `<tree>`.
- **Writes are guarded, in every worktree under `.gapkit/`**: the integration tree, debug mode's `debug-tree`, and the tree a `gapkit:pr-followup` round works in. Such a folder that isn't a registered worktree (a leftover after "Removal", a `git worktree add` that failed, a wrong path) makes git act on the main checkout around it. So every git write there (add, commit, merge, fast-forward, reset, checkout) runs in one call after the guard, with `<branch>` the branch it should hold and `<wt>` the worktree's path as git prints it: take it right after a successful `git worktree add` (`git -C "<wt>" rev-parse --show-toplevel` then), or from the `Integration tree:` line, or from its `worktree` entry in `git worktree list --porcelain`; never by running `rev-parse` inside a folder whose `git worktree add` may have failed, which prints the main checkout's path: `(cd "<wt>" && test "$(git rev-parse --show-toplevel)" = "<wt>" && test "$(git branch --show-current)" = "<branch>" && git …)`. When the `git worktree add` that should have created it failed, write nothing there and ask the human. When the guard fails, write nothing: check the integration tree or a follow-up's tree per "Resume"; for any other worktree, such as `debug-tree`, stop and ask the human.
- **Subagents that work in the tree** (the integrator, QA, the preflight `test-auditor`) start each shell call in the main checkout. Their prompt names the tree, and they run `cd "<tree>" && …` in every command. They never read, print or search the tree's git-ignored files, which may hold copied secrets, and check with `git check-ignore` when unsure.
- `.gapkit/` is git-ignored, so it isn't in the tree: reach run files by their absolute path.
- **Upward lookup**: Node, Bun and TypeScript resolve modules by walking up parent folders. With the setup command `none` in a JavaScript repo, the tree resolves the main checkout's `node_modules`, so its tests run against the human's dependencies, not the branch's. Say so at Gate 1 when it applies.

## At Gate 2

- **Outcome check.** Compare the main checkout's `git rev-parse HEAD` and `git status --porcelain` with `<run>/main-checkout.txt`. Report a difference under Gate 2's Findings, saying what differs. The human may have made it mid-run, so it isn't a failure.
- **Without a PR.** The branch `gapkit/<slug>` stays. Two local actions join the numbered list:
  - "Remove the integration tree", an action of its own, done per "Removal".
  - "Check out `gapkit/<slug>` in the main checkout", offered only when the main checkout is clean, and run only after the removal action, because git refuses a branch checked out in another worktree. The default is not to check it out.
- **With a PR.** Neither action is offered. The tree is kept until the PR is merged or closed. The message gives the tree's path and says that `gapkit/<slug>` can't be checked out in the main checkout while the tree is kept; the work can be looked at in the tree.
- **Pushing** doesn't change: local `gapkit/<slug>`, pushed under the repo's branch naming convention when it has one.
- **Attempt branches** (`gapkit/<slug>-NN-aN` for ticket attempts, `gapkit/<slug>-r<n>` for follow-up rounds) and their worktrees are deleted at the end of Gate 2, after the approved actions, without asking. Their work is committed on the branches, which go too. Steps 1, 2 and 4 run while preparing the Gate 2 message; step 3 runs last.
  1. Select them by exact regex, from the main checkout's root. A glob such as `gapkit/<slug>-*` would also match another run whose slug starts with this one, and nobody confirms this deletion. `<slug>` is kebab-case, so it is safe inside the regex. Leave out every branch named on another run's `Integration branch:` line: an older run's slug can still collide with this one's attempt names ("Create" step 2 refuses new collisions only).

     ```sh
     sed -n 's/^Integration branch:[[:space:]]*\([^[:space:]]*\).*/\1/p' .gapkit/runs/*/state.md > "<run>/run-branches.txt"
     git for-each-ref --format='%(refname:lstrip=2)' refs/heads/gapkit/ \
       | grep -E '^gapkit/<slug>-([0-9]{2}-a[0-9]+|r[0-9]+)$' \
       | grep -vFx -f "<run>/run-branches.txt" > "<run>/attempts.txt"
     ```

     `%(refname:lstrip=2)` gives the full name; `%(refname:short)` can come back shortened or prefixed when names are ambiguous.
  2. List the unmerged ones in the Gate 2 message, so the human knows what goes. Compare against the branch the tree holds, which is `gapkit/<slug>` in a lead run and the PR branch in a standalone run: first `git -C "<tree>" branch --show-current`. When that fails or prints nothing, stop: delete nothing, and tell the human the attempt branches stay because the tree's branch couldn't be read. Otherwise, with that branch as `<branch>`: `git branch --no-merged "<branch>" --format='%(refname:lstrip=2)' | grep -Fx -f "<run>/attempts.txt"`.
  3. Find their worktrees, then remove each with `git worktree remove --force "<path>"`. A worktree at `.gapkit/runs/*/tree` is some run's integration tree, never an attempt's, so the filter leaves it out; git then refuses to delete its branch below, and you tell the human which branch stayed and why.

     ```sh
     git worktree list --porcelain | awk -v list="<run>/attempts.txt" '
       BEGIN { while ((getline b < list) > 0) want["refs/heads/" b] = 1 }
       /^worktree / { path = substr($0, 10) }
       /^branch / && (substr($0, 8) in want) && path !~ /\/\.gapkit\/runs\/[^\/]+\/tree$/ { print path }'
     ```

     Then `git branch -D` each selected branch. Remove the worktrees first: git refuses to delete a branch that a worktree still has checked out.
  4. Detached worktrees (a `detached` line in `git worktree list --porcelain`), such as test-audit trees, may be the run's too, but no branch identifies them: list them in the Gate 2 message and leave them alone. Worktrees on other branches, the main checkout and the integration tree included, are not part of this cleanup.

  The gate hook doesn't see `git branch -D` or `git worktree remove`: they are local, so nothing asks before they run. The regex and these filters are the only guard.

## Removal

1. `git worktree remove "<tree>"`. Git-ignored files, such as the copied config, don't block it.
2. When git refuses because of modified or untracked files, run `git -C "<tree>" status --porcelain`. When it lists only test output (coverage, snapshots, temp files), use `git worktree remove --force "<tree>"`. Otherwise show the human the paths it lists and ask. Show paths only, never file contents: a file there can hold copied config or a secret.
3. Check that the folder is gone. Package managers can leave links behind (on Windows, junctions in `node_modules`) that `git worktree remove` doesn't delete. When the folder remains, check it holds no regular files, delete the links without following them, and remove the empty folders.
4. Set `Integration tree: none` in `state.md`.

## Resume

Used by `--resume` (`<plugin>/shared/handoff.md`) and by `gapkit:pr-followup`, for a run whose `Integration tree:` line is a path, or whose `state.md` has no `Integration tree:` line (a legacy run: steps 1 to 3 don't apply, follow "Legacy runs" below).

1. Check that the path exists and that `git worktree list --porcelain` has a `worktree <path>` entry for it. When both hold, use it.
2. Otherwise run `git worktree prune`, then recreate the tree from the existing branch per "Create" steps 2 to 5: check out the existing branch (step 2), record the path (3), copy the local config again (4) and run the setup command (5). That branch is `gapkit/<slug>`, or in a standalone run the one on its `Integration branch:` line. Skip step 1: the main checkout's snapshot is the one the run started with. Say in the resume summary that the tree was recreated, and ask for the setup-command approval in that same summary, with the copied paths.
3. When that branch is gone too, report it as a missing branch (`handoff.md` resume step 3); don't invent one.

**Legacy runs** (made by gapkit 0.2.0 or 0.3.x) have no `Integration tree:` line, and `gapkit/<slug>` is usually checked out in the main checkout, where "Create" step 2 would fail. When the main checkout is clean (`git status --porcelain` is empty), offer to switch it back to the base branch, then create the tree. When it isn't clean, ask the human what to do; never switch it yourself without that answer. Write the new `Integration tree:` line into `state.md` after the tree exists.

## Kept trees

A tree kept for an open PR ("At Gate 2", "With a PR") is removed when the PR is merged or closed. Two triggers, both ending in the close below, which is described here only.

- **(a) `gapkit:pr-followup`** finds the PR merged or closed: it offers the close, naming the branch as (b) does.
- **(b) At the start of every lead run**, check each run whose `state.md` has `Status: pr-open` and an `Integration tree:` other than `none`. The check is read-only, a PR state lookup: the tracker tool in that run's `plan.md`, else `gh pr view <n> --json state`. For a PR that is merged or closed, make a one-line offer that names the branch, taken from the run's `Integration branch:` line (`gapkit/<slug>` in a lead run, the PR branch in a standalone run), for example "PR 15 of run `<slug>` is merged: remove its tree and the local branch `gapkit/<slug>`, and close the run?". On a yes, run the close.

The close:

1. Read the branch the tree holds: `git -C "<tree>" branch --show-current` (`gapkit/<slug>` in a lead run, the PR branch in a standalone run). When that fails or prints nothing, skip step 3 and tell the human no branch was deleted.
2. Remove the tree per "Removal".
3. Delete that branch, naming it. First list its commits that are on no remote: `git log "<branch>" --not --remotes --oneline`. When it lists any (a follow-up round whose push the human declined, say), tell the human how many and ask before deleting, even after a merge: a squash merge doesn't contain them. When the PR's remote branch was deleted after the merge, the list can also hold the PR's own pushed commits; say so rather than calling them all unpushed. In a standalone run the branch is the human's own PR branch, so always ask before deleting it. Otherwise `git branch -d`, and `git branch -D` only when the PR was merged (a squash merge leaves the branch looking unmerged) or the human says so. After a closed, unmerged PR, name what is on the branch first.
4. Append a **Follow-up** section to the run's `report.md` (from `<plugin>/shared/templates/report.md` when the run has none, as a standalone run doesn't): the rounds recorded in `state.md`, their items and lessons. Set `Status: done` in `state.md`, and tell the human in two lines.

Neither trigger removes anything without the human's yes. While a tree is kept, the isolated services of the run stop at Gate 2 all the same: the tree stays, the processes don't.
