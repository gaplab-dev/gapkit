# gapkit

This repo is a Claude Code plugin and its own marketplace. Contribution rules, naming, portability and release flow are in `CONTRIBUTING.md`; follow it for every change.

@CONTRIBUTING.md

Member reviews of teammates' PRs follow `review-method.md`; read it before starting one.

## When editing a skill

- A skill is a document another agent runs. Write its steps with a clear completion criterion and its description as the trigger: what the skill is, then the distinct situations that should fire it.
- Check the change against the portability rules in `CONTRIBUTING.md` before committing: anything specific to one repo belongs in that repo's `CLAUDE.md`, not here.
- Put drafts and notes in `.scratch/`.
