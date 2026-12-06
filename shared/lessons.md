# Lessons

Lessons are how runs get better: a mistake, by an agent or a human, turns into a rule the next run follows.

## Where

`.gapkit/lessons/<role>.md`, one file per role: `lead`, `architect`, `devils-advocate`, `implementer`, `spec-reviewer`, `code-reviewer`, `test-auditor`, `integrator`, `researcher`, `writer`, `qa-api`, `qa-ui`, `security-audit`, `review-pr`. Lessons are personal: `.gapkit/` is gitignored.

## When to write one

Only from **evidence**, never from a hunch:

- The human rejected or changed something at a gate.
- A review finding was confirmed and fixed.
- Tests or QA failed after a ticket was reported done.
- A ticket needed the escalation ladder; the lesson is for the role and tier that failed.
- `--lean` cut a step and the run paid for it.
- A human decision turned out wrong (e.g. a Gate 1 approval that a blocker later reversed): the lesson goes to `lead`, as something to ask about while grilling.

The lead writes lessons at the end of the run, from the workflow's lesson candidates and what happened at the gates.

## Format

```
## <one-line rule, phrased as what to do>
- Evidence: <run slug>: <what happened>
- Added: <date>
```

Example:

```
## Use fake timers for any test that waits on a timeout
- Evidence: 2026-12-04-login-rate-limit: new test slept 30s; suite went from 40s to 71s
- Added: 2026-12-04
```

Before adding, check the file for a lesson that already says the same; sharpen that one instead of adding a near-duplicate.

## Reading

- The lead reads `lead.md` at the start of every run.
- Every subagent prompt includes its role's lessons file path, and the subagent reads it before working. When the role file doesn't exist yet, there's nothing to read.

## Review

New lessons appear at Gate 2, one line each. The human can reject any; delete rejected lessons.

## Proposing a lesson to gapkit

Some lessons are about gapkit itself, not the repo: a routing that's too weak for a kind of ticket, a gap in a role file, a QA check that misses a defect class. Those can improve the plugin for everyone.

1. **Pick** the new lessons that would hold in any repo. Lessons about this repo's code or conventions stay local.
2. **Draft** with a `writer`: a title, the rule, and the evidence rewritten so it carries nothing from this repo: no paths, names, IDs, URLs, code or business details.
3. **Search for duplicates** using keywords taken only from the cleaned draft, since the search query itself leaves the machine: look for an open issue in `gaplab-dev/gapkit` saying the same (`gh issue list --repo gaplab-dev/gapkit --label gapkit-lesson --search "<keywords>"`). When one exists, propose a comment on it instead of a new issue.
4. **Gate 2**: show the full text exactly as it would be posted. Post only when approved, with the label `gapkit-lesson`; if the label can't be applied, post without it and say so.
