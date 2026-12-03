# Review mode

From a PR, branch or diff to verified review findings. Shared rules live in `<plugin>/shared/`.

1. **Context**: fetch the PR and its linked ticket with the repo's tracker tool. Find what the change was meant to do (ticket, spec, PR description) and the repo's own review rules (`repo-rules.md`).
2. **Get the code locally** without changing the current checkout's work: fetch the PR head into a local ref (e.g. `gapkit/review-<n>`). Set the diff range to `<base>...<head ref>`.
3. **Choose reviewers** and route them per `routing.md`:
   - `code-reviewer`: always.
   - `spec-reviewer`: when there is a ticket or spec (merged into `code-reviewer` with `--lean`).
   - `test-auditor`: when tests changed.
   - `security-audit`: when the diff touches sensitive areas.
4. **Gate 1**: show the range, what the change should do, the reviewers with their routing, and the cost estimate. Short; wait for approval.
5. **Run** the Workflow tool with `scriptPath: "<plugin>/skills/lead/workflows/review.js"`; the args shape is at the top of the script. Every must-fix finding gets a `devils-advocate` refutation pass.
6. **Assemble** the findings: confirmed must-fix first, then nits. List refuted findings separately in one line each, so the human can overrule the refutation.
7. **Gate 2**: spawn a `writer` for the review comment in the repo's review format, and present Gate 2 per `gates.md`. Posting the review is the outgoing action.

Return to the lead skill's step 8.
