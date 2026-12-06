import { test } from 'node:test'
import assert from 'node:assert/strict'
import { run } from './harness.mjs'

const SCRIPT = 'skills/lead/workflows/research.js'
const args = (over = {}) => ({
  pluginRoot: '/p', runDir: '/r', lessonsDir: '/l', slug: 's', lean: false, question: 'q',
  subquestions: [{ id: 'q1', question: 'sub', model: 'sonnet', effort: 'medium' }],
  devilsAdvocate: { model: 'opus', effort: 'high' },
  ...over,
})
const respond = (prompt, opts) => (opts.label.startsWith('research')
  ? { answer: 'a', findings: [{ claim: 'c', source: 's', confidence: 'high' }] }
  : { objections: [] })

test('each sub-question gets a researcher and a refutation', async () => {
  const { result } = await run(SCRIPT, args(), respond)
  assert.equal(result.results[0].answer.answer, 'a')
})

test('agentPrefix types the researcher and the devils-advocate', async () => {
  const { calls } = await run(SCRIPT, args({ agentPrefix: 'gapkit:' }), respond)
  assert.deepEqual(calls.map((c) => c.opts.agentType), ['gapkit:researcher', 'gapkit:devils-advocate'])
})
