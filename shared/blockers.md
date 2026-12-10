# Blockers, assumptions and open questions

## Two classes

Every open question, before or during a run, is one of two classes.

- **Class A, blocking**: a wrong answer would change the ticket graph, an interface between tickets, the data model, an external contract (API, schema, file format), or security. Or it needs an action that wasn't approved at Gate 1.
- **Class B, non-blocking**: local to one ticket and cheap to reverse.

Before Gate 1, class A questions go to the grill and must be answered. Class B questions get a default.

## During a run

Subagents report; the lead is the only writer of run files (`assumptions.md`, ticket `Status:` lines, `## Blocker` sections), so parallel agents never collide on them.

**Class A** → stop the ticket:
1. Leave the work committed on your branch.
2. Return `status: "blocked"` with the question, the options you see, what each would change, and your recommendation. Other tickets keep going.

After the workflow returns, the lead writes each blocker into its ticket file under `## Blocker`, asks the human every blocker in one message, records the answers, and starts the remaining work again (see the lead's build mode).

**Class B** → keep going:
1. Pick the safest default: the one easiest to reverse, closest to existing code, least surprising to a reader.
2. Report it in your result's assumptions, in the format below. The lead appends it to `assumptions.md`.

## Always class A

- A risky local operation that wasn't declared at Gate 1: deleting outside `.gapkit/` and the ticket's own files, global installs, system or config changes outside the repo, heavy builds or load tests, dependency installs.
- Anything outgoing: push, PR, comment, ticket, message. Those belong to Gate 2, never to a ticket.
- A conflict between two human-made sources (docs, tickets, comments).
- A command the permission system denied. Report the exact command, why the ticket needs it, and the denial message. Retrying it or working around it would only hit the same denial.

## Denied commands

When a blocker is a denied command, the lead asks the human whether it may run. On approval, the lead runs the command itself in the main session, where the human sees the permission prompt directly, then starts the ticket again with the command's outcome in its blocker answer.

An outgoing action denied by gapkit's gate hook (`gates.md`) is the exception: it never runs mid-run. The lead adds it to Gate 2's numbered actions, and the ticket continues without it.

## After the escalation ladder

A ticket that fails at the top of the ladder (`routing.md`) gets three ways forward, offered to the human together:

- **More grilling**: grill on the ticket's open questions; update the spec and ticket with the answers; run it again.
- **Work through it together**: the ticket leaves the workflow and runs in the main session with the human. Show the last attempt and its findings, propose a hypothesis for why it fails, let the human choose a direction, then work in small steps and report after each. When it passes its reviews, the integrator merges it and the workflow continues with the remaining tickets.
- **Wider intake**: gather more context (more sources, researchers, a closer look at the code around the ticket). If what you learn changes the plan, go back to Gate 1 with the change.

## `assumptions.md` format

```
- [NN-ticket-slug] <the decision>. Default chosen because <reason>. Reverse by <how>.
```

## Accepted fog

Fog that remains when grilling ends is listed in `spec.md` under **Accepted fog**, each item with its default. A run treats those defaults as decided; a surprise beyond them is a new blocker or assumption.
