import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const HOOK = fileURLToPath(new URL('../hooks/context-check.sh', import.meta.url))

// A repo with an active lead run for session "sess" and a transcript at ~200k tokens.
function fixture() {
  const repo = mkdtempSync(join(tmpdir(), 'gapkit-hook-'))
  execFileSync('git', ['init', '-q', repo])
  const run = join(repo, '.gapkit', 'runs', '2026-12-07-x')
  mkdirSync(run, { recursive: true })
  writeFileSync(join(run, 'state.md'), 'Session: sess\nStatus: active\n')
  const transcript = join(repo, 't.jsonl')
  writeFileSync(transcript, `${JSON.stringify({ type: 'assistant', message: { usage: { input_tokens: 200000, cache_creation_input_tokens: 0, cache_read_input_tokens: 0 } } })}\n`)
  return { repo, transcript }
}

function hook(input, pluginRoot) {
  return execFileSync('sh', [HOOK], { input: JSON.stringify(input), env: { ...process.env, CLAUDE_PLUGIN_ROOT: pluginRoot } }).toString()
}

test('the note stays valid JSON when the plugin root has backslashes and quotes', () => {
  const { repo, transcript } = fixture()
  const out = hook({ session_id: 'sess', transcript_path: transcript, cwd: repo, hook_event_name: 'UserPromptSubmit' },
    'C:\\Users\\some "one"\\.claude\\plugins\\gapkit')
  const parsed = JSON.parse(out)
  assert.match(parsed.hookSpecificOutput.additionalContext, /C:\\Users\\some "one"/)
  assert.match(parsed.hookSpecificOutput.additionalContext, /150k mark/)
})

test('an earlier done run for the same session does not hide the active one', () => {
  const { repo, transcript } = fixture()
  const old = join(repo, '.gapkit', 'runs', '2026-12-01-a')
  mkdirSync(old, { recursive: true })
  writeFileSync(join(old, 'state.md'), 'Session: sess\nStatus: done\n')
  const out = hook({ session_id: 'sess', transcript_path: transcript, cwd: repo, hook_event_name: 'UserPromptSubmit' }, '/p')
  assert.match(JSON.parse(out).hookSpecificOutput.additionalContext, /150k mark/)
})

test('a session that is not an active lead run gets nothing', () => {
  const { repo, transcript } = fixture()
  const out = hook({ session_id: 'other', transcript_path: transcript, cwd: repo, hook_event_name: 'UserPromptSubmit' }, '/p')
  assert.equal(out, '')
})
