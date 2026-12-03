---
name: setup
description: "Set up the .gapkit/ workspace in the current repo so git ignores it, asking whether the rule goes in .gitignore or .git/info/exclude. Use when the user asks to set up gapkit, or before any gapkit skill writes to .gapkit/ and finds it is not ignored."
---

# Setup

`.gapkit/` at the repo root is gapkit's workspace: specs, tickets, lessons and other skill output. It must never be committed. This skill makes git ignore it.

## Steps

1. **Find the repo.** Run `git rev-parse --show-toplevel` and work from that directory. If it fails, tell the user this isn't a git repo and stop.

2. **Check whether it's already ignored.** Run `git check-ignore -v .gapkit/probe` (the path need not exist). If it prints a rule, report the file and rule that ignore it and skip to step 6.

3. **Ask where the rule goes.** Use the AskUserQuestion tool when available, otherwise ask in plain text with the same two options:
   - **`.gitignore`**: shared with everyone who clones the repo, committed with the repo. Fits repos your team owns.
   - **`.git/info/exclude`**: only in your clone, never committed. Fits contributing to someone else's repo without editing their `.gitignore`.

4. **Write the rule.** Append these two lines to the chosen file, creating it if missing, with a blank line before them when the file doesn't end in one:

   ```
   # gapkit workspace
   .gapkit/
   ```

   - `.gitignore`: the file at the repo root.
   - `.git/info/exclude`: the path printed by `git rev-parse --git-path info/exclude`. Use that command rather than assuming `.git/`: in a worktree or submodule, `.git` is a file, not a folder.

5. **Handle already-tracked files.** Run `git ls-files .gapkit`. If it lists anything, those files stay tracked despite the rule. Show the list and ask before running `git rm -r --cached .gapkit`, which untracks them and keeps the files on disk.

6. **Create the workspace and verify.** Run `mkdir -p .gapkit`, then `git check-ignore -q .gapkit/probe`. It must exit 0.

7. **Report** which file holds the rule. For `.gitignore`, remind the user the change still needs committing; leave the commit to them.

Setup is complete when `git check-ignore -q .gapkit/probe` exits 0 and `git ls-files .gapkit` prints nothing.
