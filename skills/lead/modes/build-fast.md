# Build mode: fast path

For a change small enough that grilling, a spec and a workflow would cost more than the work. You do the ticket yourself in the main session, and one fresh reviewer checks it. Shared rules live in `<plugin>/shared/`.

## Qualifies when all hold

- It fits one ticket and touches about three files or fewer, tests included.
- No sensitive area (`routing.md`), and no change to an interface, schema, data model or external contract.
- No new dependency and no risky local operation (`blockers.md`).
- Context left no class A question open.

## Steps

1. **Preflight**: build mode step 5, items 1 to 3 (main checkout and integration tree, test services and setup command, baseline in the tree). The preflight test audit is skipped.
2. **Write the ticket** in the run folder from `<plugin>/shared/templates/ticket.md`, with its acceptance criteria.
3. **Short Gate 1**, in one message: what changes and why it qualifies for the fast path, the files, the tests that will prove it, and the reviewer with its routing. Wait for approval. "Full" from the human switches to build mode step 2. A cancel removes the tree as build mode step 6 says.
4. **Implement** on `gapkit/<slug>` yourself, following `<plugin>/agents/implementer.md` steps 3 to 6 (red, green, verify, commit), with your lessons file in place of the implementer's. Edit, test and commit in the integration tree, never in the main checkout (`<plugin>/shared/integration-tree.md` "Working in the tree").
5. **Review**: spawn one `code-reviewer` per `spawning.md` on `<base>...gapkit/<slug>`, with the ticket and the **lean** flag so it checks the acceptance criteria too. Route it sonnet/high. Fix every must-fix finding, verify and commit again, and repeat until it passes, two fix rounds at most. A third failing round is a blocker (`blockers.md`, after the escalation ladder).
6. **Finish** with build mode steps 9 and 10 (catch up with the base branch, Gate 2).

## Leaving the fast path

When the work stops qualifying partway (a sensitive file, a class A question, the change spreading past a few files), stop, tell the human what changed, and continue from build mode step 2 with what you have.

Return to the lead skill's step 8.
