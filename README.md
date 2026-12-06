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

## The `.gapkit/` workspace

gapkit skills write their output (specs, tickets, lessons) to `.gapkit/` at your repo root. It is never committed. Run `/gapkit:setup` once per repo; it asks whether to ignore `.gapkit/` through `.gitignore` (shared with the repo) or `.git/info/exclude` (only your clone, handy when contributing to someone else's repo). Skills that write to `.gapkit/` run setup themselves if it was skipped. `review-pr` keeps its drafts and its review worktree in `.gapkit/review-pr/<pr or branch>/`.

## Skills

| Skill | What it does |
|---|---|
| [`setup`](skills/setup/SKILL.md) | Makes git ignore the `.gapkit/` workspace in the current repo |
| [`propose-1-3-1`](skills/propose-1-3-1/SKILL.md) | Frames a decision as one problem, three approaches with verdicts, and one recommendation |
| [`review-pr`](skills/review-pr/SKILL.md) | Reviews a PR or branch by running it and breaking the code once per claim, then drafts a review tied to one commit |

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md). Releases and `CHANGELOG.md` are generated from PR titles.

## License

[MIT](LICENSE)
