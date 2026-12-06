import { test } from 'node:test'
import assert from 'node:assert/strict'
import { run } from './harness.mjs'

const SCRIPT = 'skills/lead/workflows/review.js'
const r = (kind) => ({ kind, model: 'sonnet', effort: 'high' })
const args = (over = {}) => ({
  pluginRoot: '/p', runDir: '/r', lessonsDir: '/l', slug: 's', lean: false, range: 'master...pr', headRef: 'pr',
  commands: { test: 't', typecheck: 'tc', lint: 'l' },
  reviewers: [r('code-reviewer'), r('test-auditor'), r('security-audit')],
  devilsAdvocate: { model: 'opus', effort: 'high' },
  ...over,
})
const respond = () => ({ pass: true, findings: [] })
const promptOf = (calls, kind) => calls.find((c) => c.opts.label === kind).prompt

test('without the opt-in, reviewers that would run the PR are read-only', async () => {
  const { calls } = await run(SCRIPT, args(), respond)
  assert.match(promptOf(calls, 'test-auditor'), /Read-only/)
  assert.match(promptOf(calls, 'security-audit'), /Read-only/)
  assert.doesNotMatch(promptOf(calls, 'code-reviewer'), /Read-only/)
})

test('with execute, the PR code may run', async () => {
  const { calls } = await run(SCRIPT, args({ execute: true }), respond)
  assert.doesNotMatch(promptOf(calls, 'test-auditor'), /Read-only/)
})

test('agentPrefix types the agents, but not security-audit, which is a skill', async () => {
  const { calls } = await run(SCRIPT, args({ agentPrefix: 'gapkit:' }), respond)
  const typeOf = (kind) => calls.find((c) => c.opts.label === kind).opts.agentType
  assert.equal(typeOf('code-reviewer'), 'gapkit:code-reviewer')
  assert.equal(typeOf('test-auditor'), 'gapkit:test-auditor')
  assert.equal(typeOf('security-audit'), undefined)
})

test('the test-auditor keeps its worktree either way, since it checks out the PR head', async () => {
  const { calls } = await run(SCRIPT, args(), respond)
  assert.equal(calls.find((c) => c.opts.label === 'test-auditor').opts.isolation, 'worktree')
})
