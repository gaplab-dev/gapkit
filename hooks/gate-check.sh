#!/usr/bin/env bash
# Enforces /gapkit:lead's Gate 2 (shared/gates.md): while a lead run is active
# or has a PR open, outgoing actions (push, gh writes, MCP tools that send or
# post) are denied to subagents and need the human's confirmation in the main
# session. Every other session exits within a few checks. Plain POSIX tools
# only: no jq, node or python.
#
# Process starts are slow on Windows, so everything up to the repo lookup uses
# shell builtins, and the syntax stays within bash 3.2 (macOS).
#
# A guardrail against mistakes, not a sandbox: `bash -c "git push"` and scripts
# that push get past it.
set -u
unset CDPATH
# On Windows the path can be written with backslashes only.
case "$0" in [/\\]*|?:*) hooks=${0%[/\\]*} ;; *) hooks=$PWD/${0%[/\\]*} ;; esac

input=$(cat)

# Sets $rest to the input after the first `"<key>":"`, or to nothing.
after_key() {
  local key="\"$1\":\"" before
  rest=
  case "$input" in *"$key"*) ;; *) return ;; esac
  before=${input%%"$key"*}
  rest=${input:$(( ${#before} + ${#key} ))}
}

# Sets $squeezed to $rest without what can split a word, as in `git pu''sh`:
# quotes, escapes, and the n of a JSON `\n` after a line continuation. That
# takes every n, so a pattern for $squeezed is written without any. Word
# splitting does it in linear time; on bash 3.2, ${rest//[...]/} takes over 20
# seconds for a long command, and extglob patterns hang on long runs of quotes.
squeeze() {
  local IFS="\\'\"\`n"
  set -f
  set -- $rest
  set +f
  IFS=
  squeezed="$*"
}

after_key tool_name; tool=${rest%%\"*}
case "$tool" in
  Bash|PowerShell)
    after_key command
    squeeze
    # push, gh and send-pack
    case "$squeezed" in *push*|*[Gg][Hh]*|*sed-pack*) command=$rest ;; *) exit 0 ;; esac ;;
  mcp__*) ;;
  *) exit 0 ;;
esac
after_key session_id; session=${rest%%\"*}
after_key cwd; cwd=${rest%%\"*}
after_key agent_id; agent=${rest%%\"*}
[ -n "$session" ] && [ -n "$cwd" ] || exit 0

# The main checkout's root, also from inside a worktree.
cd "$cwd" 2>/dev/null || exit 0
common=$(git rev-parse --git-common-dir 2>/dev/null) || exit 0
cd "$common" && cd .. || exit 0
[ -d .gapkit/runs ] || exit 0

# The armed run that names this session. Failing that, a subagent is held by
# any active run: its session may differ from the lead's. A pr-open run can
# wait for days, so it holds only the sessions it names.
state=
fallback=
for file in .gapkit/runs/*/state.md; do
  [ -f "$file" ] || continue
  named= active= armed=
  while IFS= read -r line || [ -n "$line" ]; do
    case "$line" in
      "Status: active"*) active=1 armed=1 ;;
      "Status: pr-open"*) armed=1 ;;
      *"Session: $session"*) named=1 ;;
    esac
  done < "$file"
  if [ -n "$named" ] && [ -n "$armed" ]; then
    state=$file
    break
  fi
  [ -n "$active" ] && [ -z "$fallback" ] && fallback=$file
done
[ -z "$state" ] && [ -n "$agent" ] && state=$fallback
[ -n "$state" ] || exit 0

# Undoes the JSON escaping on stdin up to the end of the string. Until then,
# \001 and \002 stand for an escaped backslash and quote.
unescape() {
  LC_ALL=C sed -E \
    -e 's/\\\\/'$'\001''/g; s/\\"/'$'\002''/g; s/".*//; s/\\t/'$'\t''/g' \
    -e 's/(\\r)?\\n|\\r/\'$'\n''/g' \
    -e 's/'$'\002''/"/g; s/'$'\001''/\\/g'
}

what=
if [ "$tool" = Bash ] || [ "$tool" = PowerShell ]; then
  powershell=
  [ "$tool" = PowerShell ] && powershell=1
  what=$(set -o pipefail; printf '%s\n' "$command" | unescape |
    LC_ALL=C awk -v powershell="$powershell" -f "$hooks/first-outgoing.awk") \
    || what="a command the gate could not read"
else
  # Fail closed: the tool passes only when its name has a read verb and no
  # write verb (`slack_read_channel`, `getDiagnostics`, `query-docs`).
  words=_$(printf '%s\n' "$tool" | LC_ALL=C sed -E \
    -e 's/^mcp__([^_]|_[^_])*__//; s/([a-z0-9])([A-Z])/\1_\2/g' \
    -e 'y/ABCDEFGHIJKLMNOPQRSTUVWXYZ.-/abcdefghijklmnopqrstuvwxyz__/')_
  read_verb='_(get|list|search|read|fetch|query|find|view|describe|resolve|lookup|show)_'
  write_verb='_(create|add|send|post|reply|comment|update|edit|set|delete|remove|trash|archive|move|merge|share|publish|upload|write|forward|react|schedule|submit|apply|mark|label|respond|request|start|stop|invite|assign|close|reopen)_'
  if ! [[ $words =~ $read_verb ]] || [[ $words =~ $write_verb ]]; then
    what=$tool
  fi
fi
[ -n "$what" ] || exit 0

slug=${state%/state.md}
slug=${slug##*/}
if [ -n "$agent" ]; then
  decision=deny
  msg="gapkit: outgoing action blocked (${what}). Lead run ${slug} is active; only the lead posts, after the human approves it at Gate 2. Don't retry or work around it. Finish your work locally and report the action as a class A blocker (${CLAUDE_PLUGIN_ROOT:-the gapkit plugin}/shared/blockers.md): the exact command and why it's needed."
else
  decision=ask
  msg="gapkit: lead run ${slug} is active. Approve this outgoing action (${what}) only if you approved it at Gate 2."
fi

# Escape for a JSON string: commands and the plugin root can hold backslashes and quotes.
msg=${msg//\\/\\\\}; msg=${msg//\"/\\\"}
printf '{"hookSpecificOutput":{"hookEventName":"PreToolUse","permissionDecision":"%s","permissionDecisionReason":"%s"}}\n' "$decision" "$msg"
