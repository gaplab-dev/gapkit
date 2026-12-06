# Gates

A run has two gates where the human decides. Both happen in plain chat: a readable message, then the human's reply. Use plain chat even when a question tool exists, because not everyone has it enabled.

Between the gates the run works on its own within what Gate 1 approved.

## Gate 1: the plan

Shown after the spec, design, tickets, plan, devil's advocate pass and preflight are done. The message holds:

1. **Mode and flags**, one line.
2. **Spec summary**: three to six lines, plus accepted fog with defaults.
3. **Design summary** from the `architect`, or why it was skipped.
4. **Tickets table**:

   | # | Ticket | Depends on | Agent | Model / effort | Why |
   |---|---|---|---|---|---|

5. **Graph**: which tickets run in parallel, which in sequence; max parallel tickets.
6. **Devil's advocate**: each objection and the lead's response (accepted and changed, or rejected and why).
7. **Preflight**: baseline test/typecheck/lint result, suite duration, problems the `test-auditor` found in existing tests (reported, not fixed).
8. **QA plan**: which of `qa-api`, `qa-ui`, `security-audit` will run and why.
9. **Risky local operations** that need approval (dependency installs, heavy builds, deletes), and the test services started in preflight.
10. **Cost**: estimated number of agents and how many run on opus (or fable).
11. **Lean cuts**, when `--lean` is on: each cut, so the human can restore it. Or, for a plan over ~15 agents without `--lean`: a one-line suggestion to switch, with the estimated saving.
12. **Repo rules used**: the items from `repo-rules.md` and their sources.

End with what the human can reply: approve, ask for changes, or cancel.

On "changes": revise, then show only what changed. Lean suggestion: one confirmation is enough. Fable offer: the double confirmation in `routing.md`.

The build fast path uses a short Gate 1 instead, described in `<plugin>/skills/lead/modes/build-fast.md`.

## Gate 2: outgoing actions

Shown after the run finishes and blockers are resolved. The message holds:

1. **What was done**: tickets with their final status, the local branch, test and QA results, and the result of catching up with the base branch.
2. **Outgoing actions**, numbered, each with its exact target and content summary: push branch X, open a PR with body Y (or one PR per layer, when offered), comment on ticket Z, create ticket W, post the report to V, propose lesson L to gapkit (with the full text, see `lessons.md`).
3. **Assumptions** made during the run (from `assumptions.md`).
4. **Findings**: suite slowdown over 20% with the slowest tests, QA findings not fixed, anything else the human should know.
5. **New lessons**, one line each.

The human approves actions by number. Run only the approved ones; drop the rest. The human may also reject lessons by number; delete those.

Nothing is posted, sent or changed outside this machine before Gate 2. Reading from outside (fetching tickets, web searches during research) happens earlier; keep the run's private details out of those queries.
