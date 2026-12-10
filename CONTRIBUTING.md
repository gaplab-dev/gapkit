# Contributing to gapkit

## Adding a skill

- One folder per skill under `skills/`, holding a `SKILL.md`. Longer reference material goes in files beside it, linked from `SKILL.md`, so it loads only when the skill needs it.
- Name the folder in kebab-case with no `gapkit-` prefix; the `name` in the frontmatter matches the folder. The plugin already namespaces skills, so `skills/review-pr/` is invoked as `/gapkit:review-pr`.
- Add a row for the skill to the table in `README.md`.

## Shared material and agents

- `shared/` holds material more than one skill or agent needs (routing, gates, blockers, lessons, workspace layout, templates). Write a rule once there and point to it; keep each file to one topic so readers load only what they need.
- `hooks/` holds the plugin's hooks: `gate-check.sh`, with `first-outgoing.awk`, holds outgoing actions for Gate 2, `context-check.sh` notes context size. They run in every session where gapkit is enabled, so each one exits within a few cheap checks when it has nothing to do, and uses plain POSIX tools (no `jq`, Node or Python, which not every machine has). Each hook has a fixture test in `tests/`.
- `agents/` holds subagent role prompts: short, one role each, pointing into `shared/`. The lead passes model and effort per step (`shared/routing.md`), so agent frontmatter carries no `model`.
- **The `<plugin>` placeholder.** Claude Code substitutes `${CLAUDE_PLUGIN_ROOT}` only in a `SKILL.md` or agent file it loads itself, not in files an agent reads with a tool. So every file refers to plugin paths as `<plugin>/...`, and each `SKILL.md` that needs them starts with a line defining `<plugin>` as `${CLAUDE_PLUGIN_ROOT}`. Workflow scripts and spawned agents get the definition in their prompt.

## Keep skills portable

- Write the general process into the skill. Repo-specific rules (which doc to follow, which labels mean what) come from the consumer repo's `CLAUDE.md` or `AGENTS.md`, or from a doc those files point to.
- Give every skill a sensible default for when the repo has no such rule, and list the rules it looks for in a "Repo rules" section of `SKILL.md`.
- This repo is public. Keep internal details out of it: no project IDs, channel IDs, personal paths, emails, internal design content, or vendor plans.
- Write everything in English.

## Writing to the `.gapkit/` workspace

Skills that produce files write them under `.gapkit/` at the consumer repo's root, which git always ignores. The layout, the ignore check and what may be written elsewhere are in `shared/workspace.md`; follow it, and add any new area there.

## Testing locally

Clone the repo and add it as a local marketplace:

```
/plugin marketplace add ./gapkit
/plugin install gapkit@gapkit
```

A plugin from a local-path marketplace loads from your working files at each session start, so edits take effect in the next session without a version bump.

Run `claude plugin validate .` and `node --test 'tests/*.test.mjs'` before opening a PR. The tests run the workflow scripts in `skills/lead/workflows/` against mocked agents (`tests/harness.mjs`) and the hooks against fixtures; a change to a workflow's control flow gets a test case there. They can't show that a script matches the real Workflow tool, only that its logic does what it claims.

## Scratch space

`.scratch/` is gitignored. Use it for drafts, research notes, and experiments; nothing in it is committed or shipped to users. For personal ignore patterns outside `.scratch/`, use `.git/info/exclude` rather than editing `.gitignore`.

## Pull requests and releases

- Branch from `master`, open a PR, get one approval. PRs are squash merged.
- The PR title becomes the commit message, so it must follow [Conventional Commits](https://www.conventionalcommits.org/): `feat: add review-pr skill`, `fix(propose-1-3-1): ...`. A check enforces this.
- Release Please reads those commits and keeps a release PR open. Merging it bumps the version in `.claude-plugin/plugin.json`, updates `CHANGELOG.md`, and tags a release. Users only receive changes once a release is merged.
- `version` lives only in `plugin.json`. Leave it out of `marketplace.json`, and leave it for Release Please to change.
