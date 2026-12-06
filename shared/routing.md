# Routing: which model and effort each step gets

Pick the model and effort for a step by **what a mistake in that step would cost**, not by how strong the model is. A cheap model on an auth change is risk; the strongest model on a rename is waste.

## Dials

- **Model** (Claude Code aliases): `haiku` < `sonnet` < `opus`. `fable` sits above `opus` and is opt-in (below).
- **Effort**: `low` < `medium` < `high`. Effort is capped at `high`; `xhigh` and `max` are never used.

Use aliases, never full model IDs: aliases resolve to the newest version on each provider.

## Default routing

| Step / agent | Model / effort | Use the alternative when |
|---|---|---|
| Planning, spec, plan (lead) | opus / high | |
| `architect` | opus / high | |
| `devils-advocate` | opus / high | |
| `implementer` | sonnet / medium | haiku / low for mechanical tickets (rename, boilerplate, light refactor); opus / high for sensitive tickets |
| Writing tests (inside `implementer`) | sonnet / medium | |
| `spec-reviewer` | sonnet / high | opus / medium for sensitive or cross-cutting tickets |
| `code-reviewer` | sonnet / high | opus / medium for sensitive or cross-cutting tickets |
| `test-auditor` | sonnet / medium | |
| `review-pr` (review mode) | sonnet / high | opus / medium for a PR in a sensitive area or one that changes a contract |
| `integrator` | sonnet / medium | |
| `researcher` | sonnet / medium | opus / medium for questions needing heavy reasoning or a wide sweep |
| `writer` | sonnet / high | |
| UI work (inside `implementer`) | opus / medium | |
| Hard-to-find bug | opus / high | |
| Security audit | opus / high | |
| Codebase search | Claude Code's built-in `Explore` agent | |

**Sensitive areas** never go below opus, however small the change looks. Defaults: authentication, authorization, payments, security controls, secrets handling. The repo's rules may add more (see `repo-rules.md`).

A **cross-cutting** ticket touches several layers or modules, or changes an interface other tickets depend on.

## Escalation ladder

When a ticket fails (tests stay red, or a review still fails after a fix), move it up one rung and retry:

```
haiku / low  →  sonnet / medium  →  opus / high  →  blocked
```

Start on the rung matching the ticket's routed model. One failure on opus / high means the work is genuinely complex: mark the ticket `blocked` (see `blockers.md`), and the lead offers the human three ways forward: more grilling, working through it together, or a wider intake (each defined in `blockers.md`).

## Fable (opt-in)

`fable` replaces `opus` only on planning, `architect` and security audit, capped at `high`. It turns on in exactly three ways:

1. The human asks for it explicitly ("use fable").
2. The `--fable` flag.
3. The lead offers it for a high-stakes planning, architecture or security step, and the human confirms **twice** in chat: first after the lead explains why fable is needed, then after the lead names the exact steps that will use it and their token impact.

If a fable agent fails to start, rerun the step on opus / high and say so.

## Lean (`--lean`)

For people on smaller plans; trades some quality for tokens.

- **Protected, never cut**: sensitive tickets, security audit, the escalation ladder. Planning and `architect` stay on opus, at medium.
- **Effort** one rung down on every other step (`high` → `medium`, `medium` → `low`).
- **Fewer agents**:
  - `spec-reviewer` and `code-reviewer` merge into one `code-reviewer` pass that also checks the spec.
  - `test-auditor` runs its objective checks first and reasons only about what they flag.
  - `devils-advocate` runs only for plans over 3 tickets.
- **Slimmer context**: each subagent gets its ticket and the files it touches, not the whole spec and run history.

List every cut at Gate 1 so the human can restore any of them. A failure that lean caused becomes a lesson (see `lessons.md`).
