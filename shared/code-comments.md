# Code comments

Rules for comments in code written during a gapkit run, in any language. The `implementer` writes to them; the `code-reviewer` checks them. A repo rule (e.g. "every exported function has a doc comment") outranks these.

## The test

A comment earns its place when it tells the reader something the code can't: **why** it is this way, or what must stay true. When a comment would only say **what** the code does, make the code say it instead: a clearer name, a smaller function, a more precise type.

## Write a comment for

- **The reason behind a non-obvious choice**: "Polls instead of using webhooks: the provider drops webhooks under load."
- **A hidden constraint**: a required order, an invariant, a side effect, something that looks wrong but is deliberate.
- **A workaround**, with a link to the issue, bug report or doc that explains it.
- **Public API documentation**, where the repo's conventions call for it.

## Leave to other places

- What the code does line by line: the code itself.
- What changed, when and for which ticket: the commit message and the PR.
- Old code: git history. Delete it rather than commenting it out.
- How a language feature works: the language's docs.
- Future work: a ticket. A `TODO` carries that ticket's reference.

## Review

The `code-reviewer` looks at every comment the diff adds or changes, and for each one decides: keep, delete, or replace with better naming. A wrong or misleading comment is `must-fix`. A redundant one is a `nit`.
