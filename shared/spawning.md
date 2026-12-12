# Spawning a gapkit agent outside a workflow

For one-off agents in the main session (the `architect`, the `devils-advocate` before Gate 1, the preflight `test-auditor`, a `writer`), use the Agent tool:

- **Type**: `gapkit:<role>` when that agent type is listed; otherwise `general-purpose`, with the prompt opening "Read and follow `<plugin>/agents/<role>.md` as your role."
- **Model and effort**: from `routing.md`, passed as the Agent tool's `model` and `effort`. This instruction is the explicit request that lets you set effort.
- **Prompt**: the line "Wherever gapkit files say `<plugin>`, it means <the plugin root's absolute path>.", the run folder's absolute path, the lessons file `.gapkit/lessons/<role>.md` (absolute path), the specific inputs the role file asks for, and the repo rules the step needs with their sources.
- **Isolation**: an `implementer`, `spec-reviewer` or `code-reviewer` spawned here (the fast path's review, `pr-followup`) gets the Agent tool's `isolation: "worktree"`. Without it, the agent starts in the main checkout, and its `git checkout` would switch the human's branch. A reviewer detaches to the branch it reviews in that worktree, `git checkout --detach <branch>`, because the branch itself is checked out in the integration tree.
- **Several independent agents** (e.g. researchers on separate questions): send them in one message so they run in parallel.

Inside a workflow, the scripts in `skills/lead/workflows/` build these prompts themselves. Pass them `agentPrefix: "gapkit:"` when the `gapkit:<role>` agent types are listed, so each agent runs as its own type with the tool limits in its frontmatter (read-only roles can't write files); without it, agents run as the default type.
