#!/usr/bin/env bash
# Enforces /gapkit:lead's Gate 2 (shared/gates.md): while a lead run is active
# or has a PR open, outgoing actions (push, PR and issue writes, gh api writes,
# MCP tools that send or post) are denied to subagents and need the human's
# confirmation in the main session. Every other session exits within a few
# file checks. Plain POSIX tools only: no jq, node or python.
#
# A guardrail against mistakes and injected instructions, not a sandbox: quoted
# strings are ignored, so `bash -c "git push"` and scripts that push get past it.
set -u

input=$(cat)

json_string() {
  printf '%s' "$input" | grep -o "\"$1\":\"[^\"]*\"" | head -n 1 | sed 's/^"[^"]*":"//; s/"$//'
}

tool=$(json_string tool_name)
case "$tool" in Bash|mcp__*) ;; *) exit 0 ;; esac
session=$(json_string session_id)
cwd=$(json_string cwd)
agent=$(json_string agent_id)
[ -n "$session" ] && [ -n "$cwd" ] || exit 0

# The main checkout's root, also from inside a worktree.
common=$(cd "$cwd" 2>/dev/null && git rev-parse --git-common-dir 2>/dev/null) || exit 0
common=$(cd "$cwd" && cd "$common" && pwd) || exit 0
runs="$(dirname "$common")/.gapkit/runs"
[ -d "$runs" ] || exit 0

armed() { grep -q -E '^Status: (active|pr-open)' "$1"; }

# The armed run for this session; for a subagent, any armed run in the repo.
state=$(grep -l -F "Session: $session" "$runs"/*/state.md 2>/dev/null | while IFS= read -r f; do
  armed "$f" && printf '%s' "$f" && break
done)
if [ -z "$state" ] && [ -n "$agent" ]; then
  for f in "$runs"/*/state.md; do
    [ -f "$f" ] && armed "$f" && state=$f && break
  done
fi
[ -n "$state" ] || exit 0

what=
if [ "$tool" = Bash ]; then
  # The command, unescaped enough to read: quoted strings dropped, then one
  # command per line.
  cmd=$(printf '%s' "$input" \
    | sed -n -E 's/.*"command":"(([^"\\]|\\.)*)".*/\1/p' \
    | sed -E 's/\\[nr]/;/g; s/\\t/ /g; s/\\"/"/g')
  segments=$(printf '%s' "$cmd" \
    | sed -E "s/\"[^\"]*\"//g; s/'[^']*'//g" \
    | tr ';&|()`{}' '\n\n\n\n\n\n\n\n' \
    | sed -E 's/^[[:space:]]+//; s/[[:space:]]+/ /g' \
    | sed -E 's/^(([A-Za-z_][A-Za-z0-9_]*=[^ ]* )|((rtk|proxy|env|command|sudo|exec|time|nohup) ))*//')
  what=$(printf '%s\n' "$segments" | grep -E \
    -e '^git( -[^ ]+( [^- ][^ ]*)?)* push( |$)' \
    -e '^gh pr (create|edit|comment|review|merge|close|reopen|ready)( |$)' \
    -e '^gh issue (create|comment|edit|close|reopen|delete|transfer|lock|unlock|pin|unpin)( |$)' \
    -e '^gh (release|label|repo|gist|secret|variable) (create|edit|delete|upload|set|rename|archive|fork)( |$)' \
    -e '^gh workflow run( |$)' \
    -e '^gh run (rerun|cancel)( |$)' | head -n 1)
  if [ -z "$what" ]; then
    # gh api writes: a method other than GET, or fields without an explicit GET
    # (gh switches to POST when fields are given). GraphQL always posts, so
    # only a mutation counts there.
    for api in $(printf '%s\n' "$segments" | grep -n -E '^gh api( |$)' | cut -d: -f1); do
      seg=$(printf '%s\n' "$segments" | sed -n "${api}p")
      case "$seg" in
        'gh api graphql'*)
          printf '%s' "$cmd" | grep -q -i mutation && what=$seg && break
          continue ;;
      esac
      method=$(printf '%s' "$seg" | grep -o -i -E '(-X|--method)[ =]?[a-z]+' | head -n 1 | sed -E 's/^(-X|--method)[ =]?//' | tr 'a-z' 'A-Z')
      if { [ -n "$method" ] && [ "$method" != GET ]; } \
        || { [ -z "$method" ] && printf '%s' "$seg" | grep -q -E ' (-f|-F|--field|--raw-field|--input)( |=|$)'; }; then
        what=$seg
        break
      fi
    done
  fi
else
  # Fail closed: the tool passes only when its name has a read verb and no
  # write verb (`slack_read_channel`, `getDiagnostics`, `query-docs`).
  words=_$(printf '%s' "$tool" | sed -E 's/^mcp__([^_]|_[^_])*__//; s/([a-z0-9])([A-Z])/\1_\2/g' | tr 'A-Z.-' 'a-z__')_
  read_verb='_(get|list|search|read|fetch|query|find|view|describe|resolve|lookup|show)_'
  write_verb='_(create|add|send|post|reply|comment|update|edit|set|delete|remove|trash|archive|move|merge|share|publish|upload|write|forward|react|schedule|submit|apply|mark|label|respond|request|start|stop|invite|assign|close|reopen)_'
  if ! printf '%s' "$words" | grep -q -E "$read_verb" || printf '%s' "$words" | grep -q -E "$write_verb"; then
    what=$tool
  fi
fi
[ -n "$what" ] || exit 0

what=$(printf '%s' "$what" | cut -c 1-200)
slug=$(basename "$(dirname "$state")")
if [ -n "$agent" ]; then
  decision=deny
  msg="gapkit: outgoing action blocked (${what}). Lead run ${slug} is active; only the lead posts, after the human approves it at Gate 2. Don't retry or work around it. Finish your work locally and report the action as a class A blocker (${CLAUDE_PLUGIN_ROOT:-the gapkit plugin}/shared/blockers.md): the exact command and why it's needed."
else
  decision=ask
  msg="gapkit: lead run ${slug} is active. Approve this outgoing action (${what}) only if you approved it at Gate 2."
fi

# Escape for a JSON string: commands and the plugin root can hold backslashes and quotes.
msg=$(printf '%s' "$msg" | sed 's/\\/\\\\/g; s/"/\\"/g')
printf '{"hookSpecificOutput":{"hookEventName":"PreToolUse","permissionDecision":"%s","permissionDecisionReason":"%s"}}\n' "$decision" "$msg"
