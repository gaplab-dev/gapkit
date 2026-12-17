# Review method for a teammate's pull request

How to run a member review of a teammate's PR with Claude Code: one main session that talks to you, and one
separate task session that does the review work. Fill the `<...>` placeholders with your project's values.

## 1. Who reviews, and in what order

- Follow the project's review rota: `<who reviews on which day, and the rule when the author is the reviewer of the
  day>`. Check it every time before you ask someone for a review or accept one yourself.
  - In this repo (`CONTRIBUTING.md` and the `master` ruleset, read 2026-12-11): one approval before merge, squash merge
    only. There is no day rota, no rule for an author who is the reviewer of the day, and no `CODEOWNERS` file.
    So the rule here is: no rota; any member other than the author may review.
- Review requests are handled in the order they were sent, earliest first. Do not jump to the PR that is closest to
  merging.
- A message that tags you gets an answer first: a one-line acknowledgement (or a reaction) before the review starts.

## 2. Start the review in its own task session

- The main session writes a brief to a file and starts a fresh session with one line pointing at it. The review
  session posts nothing: it writes files and reports back.
- Time box: 25 minutes. Progress note to a file at each step; the main session sends you a progress line every 10
  minutes.
- Watch the session with scripts that stop by themselves when its report is written (or the session is gone). Never
  leave a watcher running after the task is done.
- The brief holds: the PR and its head commit, the linked tickets, what the main session has already checked (with
  where and when it was read), the sources to open, what to check beyond the usual bar, what is out of scope, the one
  output file and its sections, and the report's first line (`REV <PR>: DONE | BLOCKED, <one line>`).

## 3. What the review session does

1. **Live state.** Head commit, commits since the last review, files changed, CI state, the base branch now.
2. **Sources.** The ticket and every ticket it links (done conditions, what is out of scope), the author's review
   request and its thread, earlier reviews on the PR. Find where each rule the PR implements is defined, and quote it.
3. **Claims table.** Every claim in the PR body and in the review request → its evidence → holds / does not hold.
   Every number is re-read from a log or file, never from memory.
   - Every behaviour sentence needs a test that would go red without it. Removals count too: "the old route now
     returns 404" or "X no longer happens" needs a test that fails if the old behaviour comes back.
   - The other direction too: a test that pins a value no rule, ticket or agreement decides is a finding (over-pinning
     makes later changes fail for no reason).
   - Docs, comments and runbooks that describe the changed behaviour are updated in the same PR.
4. **Run the tests yourself** on the head, in your own copy (a fresh clone or worktree, never the user's working copy)
   and, if the project has one, your own isolated stack. If CI is green, do not re-run the slow end-to-end suite
   locally; run one targeted case only to prove a specific finding.
5. **Your own breaks.** Change one place in the app code (not the tests), chosen from rules the tests claim to pin and
   not already in the author's list of breaks. Each break must turn the expected test red. Restore and compare after
   each one. A break that stays green is a finding: the claim is not pinned.
6. **Conflicts and pushes.** Check the head against the current base branch and against other open PRs that touch the
   same files (for example `git merge-tree`). If the head has a merge of the base branch, check that the merge changed
   only the base's files and resolved no conflict inside the PR's own files.
   - **UI changes:** open the affected screens on the base and on the head, at desktop and mobile width, with the same
     data. Compare: text, layout, line wraps, page height, horizontal overflow. Note which server the CI end-to-end
     tests use (dev server or a build) and whether the change behaves the same on both.
7. **Adversarial pass.** Look for reasons to request changes, not only for proof that the happy path works: negative
   cases, other callers, stale statements, claims without a red test, conflicts with the ticket or an agreement.
   Verify every finding twice.
8. **Pre-existing or new.** Run every behaviour finding on the base branch too. If it reproduces there, it is
   pre-existing: say so, and point to the ticket that holds it if there is one.
9. **Severity.**
   - Blocking / Important: a central claim of the PR is false or not pinned by any test.
   - Nit / optional: a gap on a defensive or side path, wording, style.
   - Match the weights your team lead and other reviewers already use; read a few of their past reviews once.
10. **Draft review body** in the project's review language (English, per `CONTRIBUTING.md`), with a heading that
    names the commit reviewed. Write roles, not people's names. No links to private chat. Write a line number as
    `file.ts:12`, as the `review-pr` format does. First line of the draft: the event (APPROVE / COMMENT /
    REQUEST_CHANGES).

### Output file sections

1. Live state. 2. What was run (commands, counts, log paths). 3. Claims table. 4. Findings (where, now → should be,
source, severity). 5. Draft review body. 6. Decisions for the user, if any. 7. Not checked.

## 4. What the main session does with the result

- Read the report against the files it names. Check each finding yourself before passing it on.
- Show the user the review text. Post it only on the user's explicit word for that PR (for example "post #123"), and
  never on a vague "ok" or on a mismatched number.
- Right before posting, re-read the live state: the head commit and the latest messages in the thread. If the text
  became false since the user saw it, fix it, show the changed part, and wait for the word again.
- End the review session after its report is read.

### Decisions for the user

When something is the user's call (scope, severity on a borderline point, whether to wait for an answer), write it
as a numbered decision, one line each: Context / Options (lettered, the recommended one first) / Recommendation /
Reason / Checked (what was read at the source) / Not checked / Wrong if (the one condition that would make the
recommendation wrong) / Effect of yes / Reply (the exact words to answer with, for example "3 a").

## 5. Re-review after the author pushes

- Diff from the commit you reviewed to the new head. Every change is accounted for: your points, the lead's points,
  a base merge. Anything else is new code and gets the full check.
- Each of your points: fixed as written (quote the new line), or answered with a reason you accept.
- Check whether earlier approvals stay or are dismissed after a push in this repository, and say so.
- Re-run only what the new commits can affect, plus CI on the new head.

## 6. After the review is posted

- Draft the chat reply in the thread of the review request for that PR, not in a planning thread or a new message.
  The user sends it.
- If the PR is approved and about to be merged, merge first, then reply.

## 7. Rules that hold throughout

- Work in your own copy; never fetch, check out or change anything in the user's working copy.
  - This replaces the fetch in `review-pr` step 3: make a fresh clone in `.gapkit/review-pr/<PR>/tree`, then fetch
    and check out the PR head inside that clone. Put the clone outside the repo instead when the test runner would
    also collect its tests, as step 3 describes.
- Never print a line of an `.env*` or other secrets file. Setting names come from the code. If a secret value reaches
  the session anyway, say so in the report and copy it nowhere.
- No sub-agents unless the brief says so. Long outputs go to a log file; read tails or greps.
- If the time box runs out, report early with what you have; do not quietly run over.
- A fact you did not read at its source in this session is "not checked", never a fact.
- A fact that can change (head commit, CI state, a thread) carries the time it was read.
- "Nothing found" names what was searched, where and when.
- Time pressure never removes a check. If the review is slow, make the runs faster (parallel, isolated stacks), and
  list anything still skipped under "Not checked" with the reason.

## Brief template (copy to `.gapkit/review-pr/<PR>/brief.md`)

```markdown
# Brief: rev-<PR>

First line of your report: `REV <PR>: DONE | BLOCKED, <one line>`

- Member review. Time box 25 minutes. CI is green → no local end-to-end run, except one targeted case to prove a
  finding. Append a one-line progress note with the time to `.gapkit/review-pr/<PR>/progress.md` at each step.
- Sub-agents: <none | one second reader, per `review-pr` step 9>.

## Goal
<who the reviewer is and why (rota), the PR, the head commit to review, what is already approved by whom>

## Already known (main session, <date time>)
<title, branch, commits, files, CI state, the author's claims to check (counts, red-first, breaks, what was left out)>

## Sources to open first
<PR commands, ticket ids and how to read them, repo rules for tests, past reviews for the bar and the format>

## What to check (beyond the usual bar)
<the PR-specific checks: each test asserts what its source says, no more and no less; your own breaks; isolation;
the last push changed only what it says; conflicts with the base and open PRs>
Then one adversarial "request changes" pass; verify each finding twice.

## Out of scope
Posting, chat messages, ticket writes, pushes, merges, changes in the user's working copy.

## Output
`.gapkit/review-pr/<PR>/findings.md` with the sections of the output file above.

## Done means
Every claim has a row; every figure re-read from a log; final message = first line + at most 10 lines.
```
