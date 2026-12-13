import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const read = (p) => readFileSync(fileURLToPath(new URL(p, import.meta.url)), 'utf8').replace(/\r\n/g, '\n')

test('writer keeps every text in the one outgoing language and translates template text', () => {
  const writer = read('../agents/writer.md')
  assert.match(writer, /one language/i)
  assert.match(writer, /outgoing language/i)
  assert.match(writer, /translate/i)
})

test('repo-rules language row covers template text', () => {
  const rules = read('../shared/repo-rules.md')
  const row = rules.split('\n').find((l) => l.includes('Language for outgoing text'))
  assert.ok(row, 'language row exists')
  assert.match(row, /template/i)
})

test('writer step 2 does not name a language to write in', () => {
  const writer = read('../agents/writer.md')
  const step2 = writer.split('\n').find((l) => /^2\. /.test(l))
  assert.ok(step2, 'step 2 exists')
  assert.doesNotMatch(step2, /language/i)
})
