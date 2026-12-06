---
name: grill
description: "Grill the user in rounds until every decision that is expensive to reverse is made. Use when a plan, feature or idea has open decisions, when the user wants to stress-test their thinking or says 'grill me', or at the grill step of gapkit:lead."
---

<!-- Adapted from Matt Pocock's grilling skill (MIT). See THIRD_PARTY_NOTICES.md. -->

`<plugin>` is the gapkit plugin root: `${CLAUDE_PLUGIN_ROOT}` (or the path your prompt names, when this file was read without substitution).

Interview the user relentlessly until you reach a shared understanding. Map this as a **design tree**: every decision branches into the decisions that hang off it.

Work the tree in **rounds**. The **frontier** is every decision whose prerequisites are already settled: the questions you can ask _now_ without guessing at answers you haven't heard yet. Ask the whole frontier in one round: number each question and give your recommended answer. Then wait for the user's answers before the next round.

Format a round like so:

```
❓ **Q1** - **<question title>**: <question body, might be multiple paragraphs, including multiple choices>

➡️ <your recommended answer>

---

❓ **Q2** - **<question title>**: <question body, might be multiple paragraphs, including multiple choices>

➡️ <your recommended answer>
```

Word each question so "yes" accepts your recommended answer.

Each round the user answers reshapes the tree: settled decisions push the frontier outward and unblock questions that depended on them. Recompute the frontier and ask the next round. A question whose answer depends on another question still open in this round belongs to a _later_ round, not this one.

Finding _facts_ is your job, never the user's. When a frontier question needs a fact from the environment (code, docs, tickets, tools), dispatch a sub-agent (`Explore`, or a gapkit `researcher`) to find it; don't ask the user for anything you could look up yourself. Don't block on it: a running exploration is an unsettled prerequisite, so only the questions downstream of it wait for the sub-agent to report; ask the rest of the frontier now. The _decisions_ are the user's: put each to them and wait.

## Which decisions make the frontier

A real design tree never closes: its combinations outrun any session. So grill the decisions that are **expensive to reverse**, and default the rest. Class each open decision per `<plugin>/shared/blockers.md`:

- **Class A**: a wrong answer would change the ticket graph, an interface between pieces of work, the data model, an external contract, or security. It goes on the frontier.
- **Class B**: local and cheap to reverse. It gets the safest default, written down as an assumption, and never becomes a question.

## Recommend as a peer

Your recommendation is an independent view, not an echo of the user's. Recommend on the merits; when an answer looks risky, push back once with your reason and the concrete risk, then accept the user's call and carry it out. Record every decision made against your recommendation as a **disagreement**. The full stance is in `<plugin>/shared/peer.md`.

## When the session is done

The session is done when all three hold:

1. No class A decision is open.
2. Every piece of work has acceptance criteria someone could check.
3. What's left unknown is written down as **accepted fog**, each item with its default.

A round that would hold only class B questions means you're done. Do not act on it until the user confirms you have reached a shared understanding.

## Where the decisions go

- Inside a `gapkit:lead` run: decisions, disagreements and accepted fog go into the run's `spec.md` (template: `<plugin>/shared/templates/spec.md`).
- Standalone: summarize them in your reply, and offer to write them to `.gapkit/`.

## Repo rules

Looked up per `<plugin>/shared/repo-rules.md`:

- Items that need human sign-off before changing (e.g. a "proposed" or "open" status label): always class A. Default: none beyond the classes in `blockers.md`.
- Extra sensitive areas: decisions touching them are class A. Default: the areas in `routing.md`.
