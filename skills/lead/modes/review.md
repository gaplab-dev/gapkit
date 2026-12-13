# Review mode

From a PR or branch to a posted review. The review itself follows `gapkit:review-pr`, gapkit's single review procedure. This mode adds the lead's routing, gates, run state and lessons. It runs the review in a subagent, so the heavy output (test runs, mutations) stays out of the lead's context. Shared rules live in `<plugin>/shared/`.

1. **Target**: the PR number or branch, its head SHA, and whether the human wrote it (`<plugin>/skills/review-pr/SKILL.md` step 1 explains why that matters).
2. **Trust**: decide whether the PR's code may run on this machine, as review-pr step 3 describes (the author's permission, per `untrusted-input.md`, and forks). The subagent can't ask the human, so the decision is made here.
3. **Gate 1**, short:
   - the target and head SHA;
   - either "this will run code from the PR on this machine", or read-only and what that skips;
   - the reviewer's routing (`routing.md`, the `review-pr` row);
   - whether a second reader runs: a sensitive area, or a PR too large to read in one sitting (review-pr step 9).

   Wait for approval.
4. **Run the review.** Spawn one agent per `spawning.md` (`general-purpose`). Its prompt holds:
   - follow `<plugin>/skills/review-pr/SKILL.md` for the target, at the head SHA;
   - the human's trust decision from Gate 1, already made ("may run" or "read only");
   - that it runs as a subagent: do steps 1 to 10 and 12, skip step 9 (the lead runs the second reader) and step 11 (posting is the lead's Gate 2), and report the draft path, the verdict and the SHA;
   - its lessons file, `.gapkit/lessons/review-pr.md`.

   When a second reader runs, spawn it in the same message: a `code-reviewer` with the Agent tool's `isolation: "worktree"`, given only the diff range and the PR text, asked for reasons to request changes. Without the isolation, its `git checkout --detach` would put the human's main checkout on the PR's code.
5. **Fold in the second reader.** Send the review agent (continuing it with SendMessage) the second reader's findings that the draft doesn't already cover. It reproduces each one, adds what holds to the draft, and drops the rest. When the agent can't be continued, check those findings by reading and mark them "read, not run".
6. **Check the draft** against review-pr's completion rule: a verdict and a SHA, and every finding with its file and line, what was tried and the result. The review worktree must be gone. Challenge weak findings as a peer (`peer.md`); disagreements go to the human with the draft.
7. **Gate 2** per `gates.md`: the draft as it would be posted, the verdict, and the posting action. Follow review-pr step 11: check the head first, and use `COMMENT` on the human's own PR. Post only on approval.

Return to the lead skill's step 8.
