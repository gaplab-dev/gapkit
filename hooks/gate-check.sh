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
# A guardrail against mistakes, not a sandbox: quoted strings of more than one
# word are ignored, so `bash -c "git push"` and scripts that push get past it.
set -u
unset CDPATH

input=$(cat)

# Sets $rest to the input after the first `"<key>":"`, or to nothing.
after_key() {
  local key="\"$1\":\"" before
  rest=
  case "$input" in *"$key"*) ;; *) return ;; esac
  before=${input%%"$key"*}
  rest=${input:$(( ${#before} + ${#key} ))}
}

after_key tool_name; tool=${rest%%\"*}
case "$tool" in
  Bash|PowerShell)
    after_key command
    case "$rest" in *push*|*[Gg][Hh]*) command=$rest ;; *) exit 0 ;; esac ;;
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

# Splits the JSON-escaped command on stdin into one simple command per line.
# Until the last rules, \001 is a backslash and \002 a double quote of the
# command's own, and a newline is `;`.
split_commands() {
  local bs=$'\001' dq=$'\002' sq="'" git_or_gh='([Gg][Ii][Tt]|[Gg][Hh])(\.[Ee][Xx][Ee])?'
  local word="[^\"'[:space:];&|(){}\`]" escapes rules
  if [ "$tool" = PowerShell ]; then
    escapes=(-e 's/`(\\r)?\\n/ /g')
  else
    escapes=(
      -e "s/$bs$bs/\//g"
      -e "s/$bs"'(\\r)?\\n/ /g'
      -e "s/$bs[;&|()$dq]/.../g"
      -e "s/$sq$bs$sq$sq//g"
    )
  fi
  rules=(
    -e 's/\\\\/'"$bs/g"
    -e 's/\\"/'"$dq/g"
    -e 's/".*//'
    "${escapes[@]}"
    -e 's/\\[nr]/;/g'
    -e 's/\\t/ /g'
    -e "s/$dq/\"/g"
    -e "s/$bs/\//g"
    -e '/[Mm][Uu][Tt][Aa][Tt][Ii][Oo][Nn]/s/^/has-mutation;/'
    # An apostrophe (a comment, a heredoc) does not open a quoted string.
    -e "s/([A-Za-z])$sq(t|s|re|ll|ve|d|m)([[:space:].,;:!?]|$)/\1\2\3/g"
    # Quoted strings become `...`, except the program's own path and a single
    # word, which are unquoted: `git "push"` pushes too.
    -e "s/\"[^\"]*\/$git_or_gh\"/\1/g"
    -e "s/$sq[^$sq]*\/$git_or_gh$sq/\1/g"
    -e "s/\"($word+)\"/\1/g"
    -e "s/$sq($word+)$sq/\1/g"
    -e 's/"[^"]*"/.../g'
    -e "s/$sq[^$sq]*$sq/.../g"
    # Braces inside a word, as in ${dir} and {owner}, do not end the command.
    -e 's/\$?\{[^[:space:];&|(){}`]*\}/.../g'
    -e 'y/;&|()`{}/\n\n\n\n\n\n\n\n/'
  )
  LC_ALL=C sed -E "${rules[@]}"
}

# Prints the first outgoing command. gh fails closed: only subcommands that
# read, or change nothing but the local checkout, pass.
first_outgoing='
function program(word) {
  word = tolower(word)
  sub(/.*\//, "", word)
  sub(/\.exe$/, "", word)
  return word
}
function hold(  text) {
  for (text = $i; i < NF; ) text = text " " $(++i)
  print substr(text, 1, 200)
  exit
}
BEGIN {
  gh_groups = " browse co completion help search status version "
  gh_reads = " attestation:download attestation:trusted-root attestation:verify" \
    " alias:list auth:status cache:list codespace:list codespace:logs codespace:view" \
    " config:get config:list extension:list extension:search" \
    " gist:clone gist:list gist:view gpg-key:list issue:list issue:status issue:view" \
    " label:list org:list pr:checkout pr:checks pr:diff pr:list pr:status pr:view" \
    " project:field-list project:item-list project:list project:view" \
    " release:download release:list release:verify release:verify-asset release:view" \
    " repo:clone repo:gitignore repo:license repo:list repo:set-default repo:view" \
    " ruleset:check ruleset:list ruleset:view run:download run:list run:view run:watch" \
    " secret:list ssh-key:list variable:get variable:list workflow:list workflow:view "
}
$1 == "has-mutation" { mutation = 1; next }
{
  # Skip what can stand before the program: assignments, shell keywords, and
  # wrappers with their options.
  wrapped = 0
  for (i = 1; i <= NF; i++) {
    if ($i ~ /^\$?[A-Za-z_][A-Za-z0-9_:]*=/) continue
    if ($i ~ /^\$[A-Za-z_]/ && $(i + 1) == "=") { i++; continue }
    if ($i ~ /^(if|then|elif|else|while|until|do|!)$/) continue
    if ($i == "command" && $(i + 1) ~ /^-[vV]$/) next
    if (program($i) ~ /^(rtk|proxy|env|command|sudo|exec|time|nohup|timeout|nice|xargs)$/) { wrapped = 1; continue }
    if (!wrapped || $i !~ /^(-.*|[0-9.]+[smhd]?)$/) break
    if ($i ~ /^-[CEIadgsu]$/ && program($(i + 1)) !~ /^(git|gh)$/) i++
  }

  if (program($i) == "git") {
    for (j = i + 1; $j ~ /^-/; j++)
      if ($j ~ /^(-C|-c|--git-dir|--work-tree|--namespace|--config-env|--attr-source)$/) j++
    if ($j ~ /^push([<>].*)?$/ || ($j == "subtree" && / push( |$)/)) hold()
    next
  }
  if (program($i) != "gh") next

  group = verb = ""
  unknown_flag = 0
  for (j = i + 1; j <= NF && verb == ""; j++) {
    if ($j ~ /^(-R|--repo)$/) j++
    else if ($j ~ /^(-R.+|--repo=.*|--help|--version)$/) continue
    else if ($j ~ /^[0-9]*[<>]/) break
    # It may take the next word as its value, so the subcommand is uncertain.
    else if ($j ~ /^-/) unknown_flag = 1
    else if (group != "") verb = $j
    else {
      group = $j
      if (group == "api" || index(gh_groups, " " group " ")) break
    }
  }
  if (group == "") next
  if (unknown_flag && (verb != "" || group == "api" || index(gh_groups, " " group " "))) hold()

  if (group == "api") {
    # A write has a method other than GET, or fields without an explicit GET
    # (gh switches to POST when fields are given). GraphQL always posts, so
    # only a mutation counts there.
    if ($(j + 1) == "graphql") {
      if (mutation) hold()
      next
    }
    method = fields = ""
    for (j++; j <= NF; j++) {
      if (match($j, /^(-i*X|--method)=?/)) {
        method = substr($j, RLENGTH + 1)
        if (method == "") method = $(++j)
        if (toupper(method) != "GET") hold()
      } else if ($j ~ /^(-i*[fF]|--field|--raw-field|--input)/) fields = 1
    }
    if (fields && method == "") hold()
    next
  }
  if (index(gh_groups, " " group " ")) next
  # With no subcommand, gh prints the help of a group it knows.
  if (verb == "" && index(gh_reads, " " group ":")) next
  if (index(gh_reads, " " group ":" verb " ") || $j == "--help") next
  hold()
}'

what=
if [ "$tool" = Bash ] || [ "$tool" = PowerShell ]; then
  what=$(printf '%s\n' "$command" | split_commands | LC_ALL=C awk "$first_outgoing")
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
