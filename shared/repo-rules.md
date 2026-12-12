# Repo rules: what to learn about the consumer repo

gapkit skills carry the general process. Everything specific to one repo comes from that repo. Collect it once per run and record each item in the run's `plan.md` with its source.

## Where to look, in order

1. `CLAUDE.md` and `AGENTS.md` at the repo root (and in the directory you're working in), plus every doc they point to.
2. The project manifest and task runner: `package.json` scripts, `pyproject.toml`, `Makefile`, `justfile`, `Taskfile.yml`, CI workflow files.
3. The git remote and the tools available in this session (CLIs on PATH, MCP servers found with ToolSearch).

## What to collect

| Item | Default when the repo says nothing |
|---|---|
| Test, typecheck and lint commands | The manifest's scripts; if none, ask in the grill |
| Test prerequisites: services the suite needs and the command that starts them | A compose file or scripts in the repo; if tests fail on a missing service, ask in the grill |
| Git-ignored files a fresh worktree needs (local config such as `.env`): the repo's `.worktreeinclude` (gitignore syntax; only files that match and are git-ignored), else a rule in its docs | Ask in the grill when the suite or the app reads a git-ignored file |
| Setup command for a fresh worktree | The manifest's lockfile-respecting install command; `none` when there is nothing to install |
| Default (base) branch | `git symbolic-ref refs/remotes/origin/HEAD`, else the current branch |
| How to start the app locally (for `qa-ui`, `qa-api`) | Ask in the grill when QA needs it |
| Issue tracker and how to reach it | `gh` when the remote is GitHub and `gh` is authenticated; otherwise look for a Linear or Jira MCP server; otherwise none, and tickets stay local |
| Extra sensitive areas | Only the defaults in `routing.md` |
| Architecture decisions to follow | None recorded; the `architect` reads the existing code's structure |
| Design and product docs (specs, PRD, decision logs) | None |
| Items that need human sign-off before changing (e.g. a "proposed" or "open" status label) | None |
| Branch naming, commit and PR conventions | Conventional Commits; branch `gapkit/<slug>` |
| Language for outgoing text | English |

When an item matters for the plan and has no source and no safe default, it becomes a class A grill question (see `blockers.md` for the classes).

## Using the rules

- Name the specific rule a step needs in that subagent's prompt, with its source path. Subagents see the same `CLAUDE.md` files you do, so point at the rule rather than pasting the file.
- A repo rule outranks a gapkit default. A repo rule never outranks the gates: outgoing actions still wait for Gate 2.
