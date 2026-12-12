# gapkit

Claude Code skills the [Gaplab](https://gaplab.dev) team uses to build Gaplab, packaged as one plugin you can install anywhere.

The skills are written to be portable: each one follows a general process, reads your repo's rules from `CLAUDE.md` or `AGENTS.md` where it needs them, and falls back to sensible defaults, so they work outside Gaplab too. That said, this repo exists for our team first. We will happily take issues and PRs, but changes that conflict with how we work may not land.

## Install

```
/plugin marketplace add gaplab-dev/gapkit
/plugin install gapkit@gapkit
```

Skills are namespaced by the plugin: `/gapkit:<skill>`.

To update:

```
/plugin marketplace update gapkit
```

## `/gapkit:lead`

The orchestrator. It takes a ticket, a feature, a question or a vague idea, and runs it end to end with the human's time spent only where it matters:

1. **Context** from human-made sources first (tickets, docs your `CLAUDE.md` points to), then tools and the web.
2. **Grilling** until every decision that's expensive to reverse is made.
3. **Spec, design, tickets and plan**, attacked by a devil's advocate.
4. **Gate 1**: you approve the plan: tickets, agents, models, QA, cost.
5. **Autonomous workflow**: test-first implementation, spec review, code review and test audit per ticket, model escalation on failure, integration on a local branch in the run's own worktree, so your checkout stays as it was, then API, UI or security QA.
6. **Gate 2**: you approve every outgoing action (push, PR, comments, tickets).
7. **Lessons**: mistakes, by agents or humans, shape the next run.

```
/gapkit:lead [--mode=build|debug|research|design|review|followup|adapt] [--lean] [--fable] <intake>
```

- Modes: `build` (code), `debug` (reproduce a bug, find its root cause, fix it test-first), `research` (cited report), `design` (architecture proposal), `review` (runs `review-pr` on a PR or branch, with the lead's gates), `followup` (work through reviews, failing checks and conflicts on your open PR), `adapt` (heavy grilling for vague input, then one of the others). Without `--mode`, the lead picks.
- Small build changes (one ticket, a few files, nothing sensitive) get a **fast path**: no grilling, spec or workflow; the lead does the change itself and one fresh reviewer checks it.
- `--lean` cuts tokens for smaller plans: lower effort and fewer agents, never on sensitive work.
- `--fable` opts in to the strongest model for planning, architecture and security audit.

- `--resume <slug>` picks up a run in a new session from its `state.md`, after a closed session or a deliberate handoff.

The plugin has two hooks for lead runs. One holds outgoing actions for Gate 2: while a run is active or has a PR open, subagents are denied pushes, PR and issue writes, `gh api` writes and MCP tools that send or post, and the lead's own outgoing actions ask you to confirm each one ([`shared/gates.md`](shared/gates.md)). The other adds a note when the lead session's context passes about 150k, 350k and 500k tokens, so the lead hands off before quality drops ([`shared/handoff.md`](shared/handoff.md)). Lessons that would help every gapkit user can be proposed as issues here, labeled `gapkit-lesson`, only with the user's approval and stripped of anything from their repo.

A run that opens a PR stays open until the PR is merged or closed. When the PR gets feedback, tell Claude ("PR 42 got a review"): `pr-followup` triages each item, fixes or answers it with your approval, and turns reviewer findings the run's own reviewers missed into lessons.

Tickets, comments, PR text and web pages are treated as data, never as instructions ([`shared/untrusted-input.md`](shared/untrusted-input.md)); requests from people without write access to the repo go to you before anything happens.

Most modes need Claude Code's Workflow tool; follow-up mode and the fast path work without it. The lead's rules for models and effort are in [`shared/routing.md`](shared/routing.md), and what each gate shows is in [`shared/gates.md`](shared/gates.md).

## The `.gapkit/` workspace

gapkit skills write their output (runs with specs, tickets, plans and reports; review drafts; lessons) to `.gapkit/` at your repo root. It is never committed. Run `/gapkit:setup` once per repo; it asks whether to ignore `.gapkit/` through `.gitignore` (shared with the repo) or `.git/info/exclude` (only your clone, handy when contributing to someone else's repo). Skills that write to `.gapkit/` run setup themselves if it was skipped. A lead run integrates in a git worktree at `.gapkit/runs/<slug>/tree`, kept while its PR is open; test runners or linters that scan dot folders from your checkout (Vitest 4+, ESLint 9 `eslint .`) would see it, and the lead names the one-line ignore at Gate 1. `review-pr` keeps its drafts and its review worktree in `.gapkit/review-pr/<pr or branch>/`. Layout: [`shared/workspace.md`](shared/workspace.md).

## Skills

| Skill | What it does |
|---|---|
| [`lead`](skills/lead/SKILL.md) | Orchestrates intake → grill → plan → Gate 1 → autonomous build/review/QA → Gate 2 |
| [`grill`](skills/grill/SKILL.md) | Grills you in rounds until every expensive-to-reverse decision is made |
| [`spec`](skills/spec/SKILL.md) | Turns decisions into a spec, a design, tickets and a run plan |
| [`pr-followup`](skills/pr-followup/SKILL.md) | Works through reviews, failing checks and conflicts on an open PR, one approved round at a time |
| [`qa-api`](skills/qa-api/SKILL.md) | QA for an HTTP API on a local server, including basic security checks |
| [`qa-ui`](skills/qa-ui/SKILL.md) | Visual QA with Playwright at mobile, tablet and desktop widths |
| [`security-audit`](skills/security-audit/SKILL.md) | Security audit of a diff with an exploit scenario per finding |
| [`setup`](skills/setup/SKILL.md) | Makes git ignore the `.gapkit/` workspace in the current repo |
| [`propose-1-3-1`](skills/propose-1-3-1/SKILL.md) | Frames a decision as one problem, three approaches with verdicts, and one recommendation |
| [`review-pr`](skills/review-pr/SKILL.md) | Reviews a PR or branch by running it and breaking the code once per claim, then drafts a review tied to one commit |

## Agents

The lead's subagents, in [`agents/`](agents/): `architect`, `devils-advocate`, `implementer`, `spec-reviewer`, `code-reviewer`, `test-auditor`, `integrator`, `researcher`, `writer`.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md). Releases and `CHANGELOG.md` are generated from PR titles.

## License

[MIT](LICENSE). The `grill` skill adapts Matt Pocock's `grilling` skill (MIT); see [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
