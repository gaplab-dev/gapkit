#!/usr/bin/env bash
# Adds a note to an active /gapkit:lead session when its context passes about
# 150k, 350k and 500k tokens, once per level per session. Every other session
# exits within a few file checks. Plain POSIX tools only: no jq, node or python.
set -u

input=$(cat)

json_string() {
  printf '%s' "$input" | grep -o "\"$1\":\"[^\"]*\"" | head -n 1 | sed 's/^"[^"]*":"//; s/"$//'
}

session=$(json_string session_id)
transcript=$(json_string transcript_path)
cwd=$(json_string cwd)
event=$(json_string hook_event_name)
[ -n "$session" ] && [ -n "$cwd" ] && [ -n "$event" ] || exit 0

root=$(git -C "$cwd" rev-parse --show-toplevel 2>/dev/null) || exit 0
# The active run for this session; an earlier done run for it may sort first.
state=$(grep -l -F "Session: $session" "$root"/.gapkit/runs/*/state.md 2>/dev/null | while IFS= read -r f; do
  grep -q '^Status: active' "$f" && printf '%s' "$f" && break
done)
[ -n "$state" ] || exit 0
[ -f "$transcript" ] || exit 0

# Context in use = input + cache creation + cache read of the latest main-thread response.
line=$(tail -n 400 "$transcript" | grep '"type":"assistant"' | grep '"usage"' | grep -v '"isSidechain":true' | tail -n 1)
[ -n "$line" ] || exit 0
usage=${line#*\"usage\":}
count() {
  n=$(printf '%s' "$usage" | grep -o "\"$1\":[0-9]*" | head -n 1 | sed 's/.*://')
  printf '%s' "${n:-0}"
}
total=$(( $(count input_tokens) + $(count cache_creation_input_tokens) + $(count cache_read_input_tokens) ))

level=0
[ "$total" -ge 150000 ] && level=1
[ "$total" -ge 350000 ] && level=2
[ "$total" -ge 500000 ] && level=3
[ "$level" -gt 0 ] || exit 0

marker="$(dirname "$state")/.context-level"
seen=0
if [ -f "$marker" ] && [ "$(cut -d' ' -f1 "$marker")" = "$session" ]; then
  seen=$(cut -d' ' -f2 "$marker")
fi
[ "$level" -gt "$seen" ] || exit 0
printf '%s %s\n' "$session" "$level" > "$marker"

slug=$(basename "$(dirname "$state")")
k=$(( total / 1000 ))
handoff="${CLAUDE_PLUGIN_ROOT:-the gapkit plugin}/shared/handoff.md"
case "$level" in
  1) msg="gapkit: this lead session's context is about ${k}k tokens, past the 150k mark. The response for this level is in ${handoff} under Context pressure." ;;
  2) msg="gapkit: this lead session's context is about ${k}k tokens, past the 350k mark, where lead quality starts to drop. The response for this level is in ${handoff} under Context pressure: a handoff at the next phase boundary." ;;
  *) msg="gapkit: this lead session's context is about ${k}k tokens, past the 500k mark. The response for this level is in ${handoff} under Context pressure: bring state.md up to date at the next safe point and continue in a new session with /gapkit:lead --resume ${slug}." ;;
esac

# Escape for a JSON string: the plugin root can hold backslashes (Windows paths) or quotes.
msg=$(printf '%s' "$msg" | sed 's/\\/\\\\/g; s/"/\\"/g')
printf '{"hookSpecificOutput":{"hookEventName":"%s","additionalContext":"%s"}}\n' "$event" "$msg"
