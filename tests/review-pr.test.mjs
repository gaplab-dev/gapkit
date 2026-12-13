import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

// Checks only the terms that carry review-pr's trust rule; the prose around them is checked by reading the diff.
const skill = readFileSync(new URL('../skills/review-pr/SKILL.md', import.meta.url), 'utf8').replace(/\r\n/g, '\n')
const start = skill.indexOf('3. **Get the code')
const end = skill.indexOf('\n4. **', start)
const step3 = skill.slice(start, end)

test('step 3 is found in the skill', () => {
  assert.ok(start >= 0 && end > start, 'step 3 heading or step 4 heading moved')
})

test('only admin or write from the permission check is trusted', () => {
  assert.match(step3, /collaborators\/\{author\}\/permission/)
  assert.match(step3, /`admin` or `write` is trusted/)
  assert.match(step3, /If the call fails[^\n]*treat the author as untrusted/)
})

test('the bot path needs a bot author and a same-repo head', () => {
  assert.match(step3, /gh pr view <n> --json author,isCrossRepository/)
  assert.match(step3, /`author\.is_bot` true/)
  assert.match(step3, /`isCrossRepository` false/)
})

test('the bot path fetches the head before showing what it adds', () => {
  const fetch = step3.indexOf('git fetch origin pull/<n>/head')
  const log = step3.indexOf('git log --oneline origin/<base>..<sha>')
  const stat = step3.indexOf('git diff --stat origin/<base>...<sha>')
  assert.ok(log >= 0 && stat >= 0, 'commits or changed-files command missing')
  assert.ok(fetch >= 0 && fetch < log && fetch < stat, 'fetch must come before the commands that read the head')
})

test('a dependency change on the bot path warns and recommends a read-only review', () => {
  assert.match(step3, /lockfiles change[^\n]*third-party code the diff doesn't show[^\n]*read-only review/)
})
