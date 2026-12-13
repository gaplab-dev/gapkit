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
7. **Preflight**: baseline test/typecheck/lint result in the integration tree, suite duration, problems the `test-auditor` found in existing tests (reported, not fixed). The integration tree's path, the repo's tools that would also see it from the main checkout, each with the one-line ignore the human could add, and the upward-lookup note when it applies (`<plugin>/shared/integration-tree.md` "Where it goes" and "Working in the tree").
8. **QA plan**: which of `qa-api`, `qa-ui`, `security-audit` will run and why.
9. **Risky local operations** that need approval (dependency installs, heavy builds, deletes), including the setup command run in the integration tree, and the test services started in preflight.
10. **Cost**: estimated number of agents and how many run on opus (or fable).
11. **Lean cuts**, when `--lean` is on: each cut, so the human can restore it. Or, for a plan over ~15 agents without `--lean`: a one-line suggestion to switch, with the estimated saving.
12. **Repo rules used**: the items from `repo-rules.md` and their sources.

End with what the human can reply: approve, ask for changes, or cancel.

On "changes": revise, then show only what changed. Lean suggestion: one confirmation is enough. Fable offer: the double confirmation in `routing.md`.

The build fast path uses a short Gate 1 instead, described in `<plugin>/skills/lead/modes/build-fast.md`.

## Gate 2: outgoing actions

Shown after the run finishes and blockers are resolved. The message holds:

1. **What was done**: tickets with their final status, the local branch, test and QA results, and the result of catching up with the base branch.
2. **Outgoing actions**, numbered, each with its exact target and content summary: push branch X, open a PR with body Y (or one PR per layer, when offered), comment on ticket Z, create ticket W, post the report to V, propose lesson L to gapkit (with the full text, see `lessons.md`). Local actions on the integration tree join the same numbered list, per `integration-tree.md` "At Gate 2": without a PR, removing the tree and, when the main checkout is clean, checking the branch out there afterwards; with a PR, neither, and the message gives the tree's path instead. The run's attempt branches and their worktrees are deleted at the end of Gate 2 without asking, so they are not an action to approve; the message lists the unmerged ones and any worktree left alone.
3. **Assumptions** made during the run (from `assumptions.md`).
4. **Findings**: suite slowdown over 20% with the slowest tests, QA findings not fixed, a change in the main checkout since preflight (the outcome check in `integration-tree.md` "At Gate 2"), anything else the human should know.
5. **New lessons**, one line each.

The human approves actions by number. Run only the approved ones, each as its own command or tool call; drop the rest. The human may also reject lessons by number; delete those.

Nothing is posted, sent or changed outside this machine before Gate 2. Reading from outside (fetching tickets, web searches during research) happens earlier; keep the run's private details out of those queries.

### The gate hook

gapkit's `PreToolUse` hook (`<plugin>/hooks/gate-check.sh`) enforces this while the session's run has `Status: active` or `Status: pr-open`:

- **Subagents** are denied outgoing actions, with a message to report them as class A blockers (`blockers.md`). Only the lead posts.
- **The main session** gets a permission prompt for each outgoing action, so the human confirms it against the approved Gate 2 numbers. In auto mode the prompt still appears.

It reads the `Bash` and `PowerShell` tools and every MCP call. Outgoing actions are `git push`, `git subtree push`, `git lfs push` and `git send-pack`; every `gh` subcommand that isn't on the hook's list of read and local ones (`view`, `list`, `diff`, `checks`, `status`, `checkout`, `search`, …), so an unknown one is held, and so is `gh auth switch`, which changes the account for every session on the machine; `gh api` with a method other than GET, with fields and no explicit GET, or with a GraphQL mutation; and MCP tools whose name has no read verb (`get`, `list`, `search`, `read`, `fetch`, `query`, …) or has a write verb (`send`, `post`, `create`, `update`, `comment`, …), browser tools such as `browser_navigate` included.

The hook finds the run by `Session:` in `state.md`. A subagent whose session doesn't match is still covered by any run in the repo with `Status: active`, worktrees included; a `pr-open` run holds only the sessions it names.

It is a guardrail against mistakes, not a sandbox, and the rule above still holds where the hook can't see:

- In a shell it knows only `git` and `gh`. Other programs that post or publish, such as `docker push`, `npm publish` or `curl -X POST`, pass.
- It reads command substitutions such as `url="$(gh pr create ...)"`, but not what another program runs: a command handed to a program the hook doesn't know (`bash -c "git push"`, `git submodule foreach git push`, `Invoke-Expression`), a script or git alias that pushes, or a GraphQL mutation read from a file.
- It errs towards holding. A command it can't parse is held when any part of it looks outgoing. So is a heredoc with an outgoing command anywhere in its body, in backticks or after a separator included, because a shell may run it; only words with quotes or escapes in them are missed there (`git "push"`). Only a body with a quoted delimiter that a plain `cat` or `tee` reads, with nothing piped from it, counts as text: `cat > notes.md <<'EOF'`.
- A subagent with a shell can edit the run's `state.md` and disarm it, so it is no protection against an injected instruction that targets the hook itself.
- On Windows it needs Git Bash. Without it the hook can't run, and `"onFailure": "continue"` in `hooks.json` lets every call through, so nothing is held. `onFailure` needs Claude Code v2.1.295 or later.
