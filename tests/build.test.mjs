import { test } from 'node:test'
import assert from 'node:assert/strict'
import { run } from './harness.mjs'

const SCRIPT = 'skills/lead/workflows/build.js'
const route = (model, effort) => ({ model, effort })
const TREE = '/r/.gapkit/runs/s/tree'

function plan(over = {}) {
  const ticket = (id, extra = {}) => ({
    file: `tickets/${id}.md`, title: id, dependsOn: [], sensitive: false,
    implementer: route('sonnet', 'medium'), specReviewer: route('sonnet', 'high'), codeReviewer: route('sonnet', 'high'),
    ...extra,
  })
  return {
    pluginRoot: '/p', runDir: '/r', lessonsDir: '/l', slug: 's', integrationBranch: 'gapkit/s',
    integrationTree: TREE,
    commands: { test: 't', typecheck: 'tc', lint: 'l' }, baselineSeconds: 10, lean: false, maxParallel: 3,
    layers: [['01']], tickets: { '01': ticket('01') },
    testAuditor: route('sonnet', 'medium'), integrator: route('sonnet', 'medium'),
    done: {}, answers: {}, qa: [],
    ...over,
    ...(over.tickets ? { tickets: Object.fromEntries(Object.entries(over.tickets).map(([id, t]) => [id, ticket(id, t)])) } : {}),
  }
}

const branchOf = (prompt) => prompt.match(/Create branch (\S+) from/)[1]
const passReview = { pass: true, findings: [] }

// Default behaviour: every agent succeeds. `over` replaces it per label prefix.
function responder(over = {}) {
  return (prompt, opts, calls) => {
    const label = opts.label || ''
    for (const [prefix, fn] of Object.entries(over)) {
      if (label.startsWith(prefix)) {
        const v = fn(prompt, opts, calls)
        if (v !== undefined) return v
      }
    }
    if (label.startsWith('implement')) return { status: 'done', branch: branchOf(prompt), summary: 'ok' }
    if (/review|audit/.test(label)) return passReview
    if (label.startsWith('integrate')) return { status: 'merged', suiteSeconds: 10, slowdownPercent: 0, details: 'green' }
    throw new Error(`unexpected agent: ${label}`)
  }
}

const labels = (calls, prefix) => calls.filter((c) => c.opts.label.startsWith(prefix))

test('a clean ticket is implemented, reviewed three ways and merged', async () => {
  const { result, calls } = await run(SCRIPT, plan(), responder())
  assert.equal(result.tickets[0].status, 'done')
  assert.equal(labels(calls, 'implement').length, 1)
  assert.equal(calls.filter((c) => /review|audit/.test(c.opts.label)).length, 3)
  assert.equal(labels(calls, 'integrate').length, 1)
})

test('a missing maxParallel defaults to 3 instead of running nothing', async () => {
  const { result, calls } = await run(SCRIPT, plan({ maxParallel: undefined }), responder())
  assert.equal(result.tickets[0].status, 'done')
  assert.equal(labels(calls, 'implement').length, 1)
})

test('maxParallel 0 still terminates and runs the ticket', async () => {
  const { result } = await run(SCRIPT, plan({ maxParallel: 0 }), responder())
  assert.equal(result.tickets[0].status, 'done')
})

test('a ticket missing from every layer is reported as failed', async () => {
  const { result } = await run(SCRIPT, plan({ tickets: { '01': {}, '02': {} } }), responder())
  const t2 = result.tickets.find((t) => t.id === '02')
  assert.equal(t2.status, 'failed')
  assert.match(t2.reason, /not in any layer/)
})

test('a blocked ticket resumes on a new attempt from its blocked branch, on the same model', async () => {
  const first = await run(SCRIPT, plan(), responder({
    implement: (p) => ({ status: 'blocked', branch: branchOf(p), summary: 'q', blocker: { question: 'which?' } }),
  }))
  assert.equal(first.result.qaNotRun, null)
  const b = first.result.blocked[0]
  assert.deepEqual([b.branch, b.attempt, b.route], ['gapkit/s-01-a1', 1, route('sonnet', 'medium')])

  const second = await run(SCRIPT, plan({ resume: { '01': b }, answers: { '01': 'this one' } }), responder())
  const impl = labels(second.calls, 'implement')[0]
  assert.match(impl.prompt, /Create branch gapkit\/s-01-a2 from gapkit\/s-01-a1\./)
  assert.match(impl.prompt, /this one/)
  assert.equal(impl.opts.model, 'sonnet')
  assert.equal(second.result.tickets[0].status, 'done')
})

test('a review that fails with only nits counts as a pass, without a fix attempt', async () => {
  const { result, calls } = await run(SCRIPT, plan(), responder({
    'code review': () => ({ pass: false, findings: [{ severity: 'nit', issue: 'naming' }] }),
  }))
  assert.equal(result.tickets[0].status, 'done')
  assert.equal(labels(calls, 'implement').length, 1)
})

test('a must-fix finding reaches the next attempt as a fix item, one rung up', async () => {
  let n = 0
  const { result, calls } = await run(SCRIPT, plan(), responder({
    'code review': () => (n++ === 0 ? { pass: false, findings: [{ severity: 'must-fix', file: 'a.ts', line: 3, issue: 'null path' }] } : undefined),
  }))
  const second = labels(calls, 'implement')[1]
  assert.match(second.prompt, /Fix attempt/)
  assert.match(second.prompt, /a\.ts:3: null path/)
  assert.match(second.prompt, /from gapkit\/s-01-a1\./)
  assert.equal(second.opts.model, 'opus')
  assert.equal(result.tickets[0].status, 'done')
})

test('a reviewer that dies once is rerun without climbing the ladder', async () => {
  let n = 0
  const { result, calls } = await run(SCRIPT, plan(), responder({ 'code review': () => (n++ === 0 ? null : undefined) }))
  assert.equal(result.tickets[0].status, 'done')
  assert.equal(labels(calls, 'implement').length, 1)
  assert.equal(labels(calls, 'code review').length, 2)
})

test('a reviewer that dies twice fails the ticket as infrastructure, with no lesson', async () => {
  const { result, calls } = await run(SCRIPT, plan(), responder({ 'code review': () => null }))
  assert.equal(result.tickets[0].status, 'failed')
  assert.match(result.tickets[0].reason, /reviewer died/)
  assert.equal(labels(calls, 'implement').length, 1)
  assert.equal(result.lessonCandidates.length, 0)
})

test('a full model ID climbs straight to opus/high, not back to haiku', async () => {
  let n = 0
  const { calls } = await run(SCRIPT, plan({ tickets: { '01': { implementer: route('claude-sonnet-5-5', 'medium') } } }), responder({
    implement: (p) => (n++ === 0 ? { status: 'failed', branch: branchOf(p), summary: 'red', problems: ['red'] } : undefined),
  }))
  assert.deepEqual(
    [labels(calls, 'implement')[1].opts.model, labels(calls, 'implement')[1].opts.effort],
    ['opus', 'high'],
  )
})

test('a failed attempt without problems still gets a fix item', async () => {
  let n = 0
  const { calls } = await run(SCRIPT, plan(), responder({
    implement: (p) => (n++ === 0 ? { status: 'failed', branch: branchOf(p), summary: 'red' } : undefined),
  }))
  assert.match(labels(calls, 'implement')[1].prompt, /Fix attempt/)
})

test('a merge conflict comes back blocked with a question', async () => {
  const { result } = await run(SCRIPT, plan(), responder({
    integrate: () => ({ status: 'blocked', details: 'a.ts: both edit parse()' }),
  }))
  const b = result.blocked[0]
  assert.ok(b.blocker && b.blocker.question)
  assert.match(b.blocker.recommendation, /both edit parse/)
  assert.equal(b.attempt, 1)
})

test('lean skips the separate spec review, except on sensitive tickets', async () => {
  const lean = await run(SCRIPT, plan({ lean: true }), responder())
  assert.equal(labels(lean.calls, 'spec review').length, 0)
  const sensitive = await run(SCRIPT, plan({ lean: true, tickets: { '01': { sensitive: true } } }), responder())
  assert.equal(labels(sensitive.calls, 'spec review').length, 1)
})

test('agentPrefix runs each role as its own agent type', async () => {
  const { calls } = await run(SCRIPT, plan({ agentPrefix: 'gapkit:' }), responder())
  const typeOf = (prefix) => labels(calls, prefix)[0].opts.agentType
  assert.deepEqual(
    ['implement', 'spec review', 'code review', 'test audit', 'integrate'].map(typeOf),
    ['gapkit:implementer', 'gapkit:spec-reviewer', 'gapkit:code-reviewer', 'gapkit:test-auditor', 'gapkit:integrator'],
  )
  const plain = await run(SCRIPT, plan(), responder())
  assert.equal(labels(plain.calls, 'code review')[0].opts.agentType, undefined)
})

test('a failed ticket comes back with its branch and resumes after that attempt', async () => {
  const first = await run(SCRIPT, plan(), responder({ 'code review': () => null }))
  const f = first.result.failed[0]
  assert.deepEqual([f.branch, f.attempt, f.route], ['gapkit/s-01-a1', 1, route('sonnet', 'medium')])

  const second = await run(SCRIPT, plan({ resume: { '01': f } }), responder())
  assert.match(labels(second.calls, 'implement')[0].prompt, /Create branch gapkit\/s-01-a2 from gapkit\/s-01-a1\./)
})

test('a ticket whose run throws comes back with what resume needs, and resumes', async () => {
  let n = 0
  const first = await run(SCRIPT, plan(), responder({
    implement: () => { if (n++ === 0) throw new Error('token budget spent') },
  }))
  const f = first.result.failed[0]
  assert.match(f.reason, /token budget spent/)
  assert.deepEqual([f.branch, f.attempt, f.route], ['gapkit/s-01-a1', 1, route('sonnet', 'medium')])

  const second = await run(SCRIPT, plan({ resume: { '01': f } }), responder())
  assert.match(labels(second.calls, 'implement')[0].prompt, /Create branch gapkit\/s-01-a2 from gapkit\/s-01-a1\./)
  assert.equal(second.result.tickets[0].status, 'done')
})

test('an integrator that throws fails the ticket instead of the whole workflow', async () => {
  const { result } = await run(SCRIPT, plan(), responder({
    integrate: () => { throw new Error('token budget spent') },
  }))
  const f = result.failed[0]
  assert.match(f.reason, /integrator/)
  assert.deepEqual([f.branch, f.attempt], ['gapkit/s-01-a1', 1])
})

test('a QA agent that throws leaves the merged tickets in the result', async () => {
  const { result } = await run(SCRIPT, plan({ qa: [{ kind: 'qa-api', model: 'sonnet', effort: 'medium' }] }), responder({
    'qa-api': () => { throw new Error('token budget spent') },
  }))
  assert.equal(result.tickets[0].status, 'done')
  assert.equal(result.qa[0].result, null)
})

const qaPlan = [{ kind: 'qa-api', model: 'sonnet', effort: 'medium' }, { kind: 'security-audit', model: 'opus', effort: 'high' }]
const qaPass = { 'qa-api': () => ({ pass: true, findings: [] }), 'security-audit': () => ({ pass: true, findings: [] }) }

test('QA waits while any ticket is blocked, failed or skipped, and says which', async () => {
  const { result, calls } = await run(SCRIPT, plan({
    layers: [['01', '02', '04'], ['03']],
    tickets: { '01': {}, '02': {}, '03': { dependsOn: ['02'] }, '04': {} },
    qa: qaPlan,
  }), responder({
    ...qaPass,
    'implement 02': (p) => ({ status: 'blocked', branch: branchOf(p), summary: 'q', blocker: { question: 'which?' } }),
    'code review 04': () => null,
  }))
  assert.equal(labels(calls, 'qa-api').length + labels(calls, 'security-audit').length, 0)
  assert.deepEqual(result.qa, [])
  assert.deepEqual(result.qaNotRun.tickets, [
    { id: '02', status: 'blocked' }, { id: '03', status: 'skipped' }, { id: '04', status: 'failed' },
  ])
  assert.match(result.qaNotRun.reason, /02 \(blocked\), 03 \(skipped\), 04 \(failed\)/)
})

test('QA runs at the end of the run that finishes the last pending ticket', async () => {
  const { result, calls } = await run(SCRIPT, plan({
    layers: [['01', '02']],
    tickets: { '01': {}, '02': {} },
    done: { '01': { branch: 'gapkit/s-01-a1' } },
    resume: { '02': { branch: 'gapkit/s-02-a1', attempt: 1, route: route('sonnet', 'medium') } },
    qa: qaPlan,
  }), responder(qaPass))
  assert.equal(labels(calls, 'qa-api').length, 1)
  assert.equal(labels(calls, 'security-audit').length, 1)
  assert.equal(result.qaNotRun, null)
})

test('QA runs when every ticket in the plan is already done and nothing is left to implement', async () => {
  const { result, calls } = await run(SCRIPT, plan({
    layers: [['01', '03']],
    tickets: { '01': {}, '03': {} },
    done: { '01': { branch: 'gapkit/s-01-a1' }, '03': { branch: 'gapkit/s-03-a1' } },
    qa: qaPlan,
  }), responder(qaPass))
  assert.equal(labels(calls, 'implement').length, 0)
  assert.equal(labels(calls, 'qa-api').length, 1)
  assert.equal(labels(calls, 'security-audit').length, 1)
  assert.equal(result.qaNotRun, null)
})

test('a ticket depending on a dropped ticket fails with a reason and holds QA, without running an agent', async () => {
  const { result, calls } = await run(SCRIPT, plan({
    layers: [['03']],
    tickets: { '03': { dependsOn: ['02'] } },
    done: { '01': { branch: 'gapkit/s-01-a1' } },
    qa: qaPlan,
  }), responder(qaPass))
  const t3 = result.tickets.find((t) => t.id === '03')
  assert.equal(t3.status, 'failed')
  assert.equal(t3.reason, 'depends on 02, which is not in the plan')
  assert.deepEqual(result.failed.map((f) => f.id), ['03'])
  assert.equal(calls.length, 0)
  assert.deepEqual(result.qaNotRun.tickets, [{ id: '03', status: 'failed' }])
})

test('several missing dependencies are listed readably, and a dependent of the failed ticket is skipped', async () => {
  const { result } = await run(SCRIPT, plan({
    layers: [['03'], ['04']],
    tickets: { '03': { dependsOn: ['02', '05', '06'] }, '04': { dependsOn: ['03'] } },
  }), responder())
  assert.equal(result.tickets.find((t) => t.id === '03').reason, 'depends on 02, 05 and 06, which are not in the plan')
  assert.equal(result.tickets.find((t) => t.id === '04').status, 'skipped')
})

test('a planned dependency that has not run is waited on, not reported as missing from the plan', async () => {
  const { result } = await run(SCRIPT, plan({
    layers: [['01']], tickets: { '01': { dependsOn: ['02'] }, '02': {} },
  }), responder())
  assert.equal(result.tickets.find((t) => t.id === '01').status, 'skipped')
})

test('once the plan drops the dependency, the ticket runs and QA follows', async () => {
  const { result, calls } = await run(SCRIPT, plan({
    layers: [['03']],
    tickets: { '03': {} },
    done: { '01': { branch: 'gapkit/s-01-a1' } },
    qa: qaPlan,
  }), responder(qaPass))
  assert.equal(labels(calls, 'implement').length, 1)
  assert.equal(result.tickets.find((t) => t.id === '03').status, 'done')
  assert.equal(labels(calls, 'qa-api').length, 1)
  assert.equal(result.qaNotRun, null)
})

test('an incomplete resume entry starts the ticket fresh instead of crashing', async () => {
  const { result, calls, logs } = await run(SCRIPT, plan({ resume: { '01': { reason: 'ticket run died' } } }), responder())
  assert.match(labels(calls, 'implement')[0].prompt, /Create branch gapkit\/s-01-a1 from gapkit\/s\./)
  assert.ok(logs.some((l) => /starting fresh/.test(l)))
  assert.equal(result.tickets[0].status, 'done')
})

test('a review that fails with no findings at all is rerun, not passed', async () => {
  let n = 0
  const { result, calls } = await run(SCRIPT, plan(), responder({
    'test audit': () => (n++ === 0 ? { pass: false, findings: [] } : undefined),
  }))
  assert.equal(labels(calls, 'test audit').length, 2)
  assert.equal(result.tickets[0].status, 'done')

  const twice = await run(SCRIPT, plan(), responder({ 'test audit': () => ({ pass: false, findings: [] }) }))
  assert.equal(twice.result.tickets[0].status, 'failed')
})

test('red after merge retries once, one rung up, with the failure as a fix item', async () => {
  let n = 0
  const { result, calls } = await run(SCRIPT, plan(), responder({
    integrate: () => (n++ === 0 ? { status: 'failed', details: 'auth.test fails' } : undefined),
  }))
  const retry = labels(calls, 'implement')[1]
  assert.match(retry.prompt, /from gapkit\/s-01-a1\./)
  assert.match(retry.prompt, /suite went red: auth\.test fails/)
  assert.equal(retry.opts.model, 'opus')
  assert.equal(labels(calls, 'integrate').length, 2)
  assert.equal(result.tickets[0].status, 'done')
})

const noCalls = (calls) => assert.equal(calls.length, 0)

test('a missing integrationTree returns only an error and calls no agent, even on a rerun', async () => {
  const { result, calls } = await run(SCRIPT, plan({
    integrationTree: undefined,
    done: { '01': { branch: 'gapkit/s-01-a1' } },
    resume: { '02': { branch: 'gapkit/s-02-a1', attempt: 1, route: route('sonnet', 'medium') } },
  }), responder())
  assert.deepEqual(Object.keys(result), ['error'])
  assert.match(result.error, /integrationTree/)
  assert.match(result.error, /Nothing ran/)
  assert.match(result.error, /Integration tree:/)
  assert.match(result.error, /integration-tree\.md/)
  noCalls(calls)
})

// The tree has one home, .gapkit/runs/<slug>/tree: the repo root, another run's tree or any other
// folder would put the integrator's merge and reset --hard somewhere else.
for (const bad of ['tree', './tree', 42, '', null, 'C:tree', '/r', '/r/tree', '/r/s/tree',
  '/r/.gapkit/runs/other/tree', '/r/.gapkit/runs/s-r2/tree', '/r/.gapkit/runs/s/tree/sub',
  // Backslashes would pass a separator-blind check, then fail the guard: git prints forward slashes.
  'C:\\r\\.gapkit\\runs\\s\\tree', 'C:/r\\.gapkit\\runs\\s\\tree']) {
  test(`integrationTree ${JSON.stringify(bad)} is rejected the same way`, async () => {
    const { result, calls } = await run(SCRIPT, plan({ integrationTree: bad }), responder())
    assert.deepEqual(Object.keys(result), ['error'])
    assert.match(result.error, /integrationTree/)
    noCalls(calls)
  })
}

test('without a slug no tree location can be checked, so the run is rejected', async () => {
  const { result, calls } = await run(SCRIPT, plan({ slug: undefined }), responder())
  assert.deepEqual(Object.keys(result), ['error'])
  noCalls(calls)
})

for (const ok of ['C:/r/.gapkit/runs/s/tree', '/r/my repo/.gapkit/runs/s/tree']) {
  test(`the run's tree at ${ok} is accepted and the run proceeds`, async () => {
    const { result } = await run(SCRIPT, plan({ integrationTree: ok }), responder())
    assert.equal(result.tickets[0].status, 'done')
  })
}

// A folder that isn't a registered worktree resolves to the main checkout, so the branch check alone
// would let a merge or reset --hard land there whenever the main checkout is on that branch.
test('every integrator prompt, including the one after a red-after-merge retry, names the quoted tree and guards writes', async () => {
  const tree = '/r/my repo/.gapkit/runs/s/tree'
  let n = 0
  const { calls } = await run(SCRIPT, plan({ integrationTree: tree }), responder({
    integrate: () => (n++ === 0 ? { status: 'failed', details: 'red' } : undefined),
  }))
  const integ = labels(calls, 'integrate')
  assert.equal(integ.length, 2)
  for (const c of integ) {
    assert.ok(c.prompt.includes(`Integration tree (absolute path): ${tree}`))
    assert.match(c.prompt, /Run every command there/)
    assert.ok(c.prompt.includes(`cd "${tree}" && `))
    assert.ok(c.prompt.includes(`test "$(git rev-parse --show-toplevel)" = "${tree}"`))
    assert.ok(c.prompt.includes('test "$(git branch --show-current)" = "gapkit/s"'))
    assert.ok(!c.prompt.includes('git -C'), 'git -C skips the guard')
    assert.match(c.prompt, /never change the main checkout/i)
    assert.ok(c.prompt.includes(`file-tool paths under ${tree}/`))
  }
})

test('integrator and QA prompts forbid reading git-ignored files in the tree', async () => {
  const { calls } = await run(SCRIPT, plan({ qa: qaPlan }), responder(qaPass))
  const inTree = [...labels(calls, 'integrate'), ...labels(calls, 'qa-api'), ...labels(calls, 'security-audit')]
  assert.equal(inTree.length, 3)
  for (const c of inTree) {
    assert.match(c.prompt, /never read, print or search git-ignored files in the tree/i, c.opts.label)
    assert.match(c.prompt, /git check-ignore/, c.opts.label)
  }
})

test('every QA prompt names the tree, the run-folder-only output and the port rule', async () => {
  const { calls } = await run(SCRIPT, plan({ qa: qaPlan }), responder(qaPass))
  const qas = [...labels(calls, 'qa-api'), ...labels(calls, 'security-audit')]
  assert.equal(qas.length, 2)
  for (const c of qas) {
    assert.ok(c.prompt.includes(`checked out in the integration tree "${TREE}"`))
    assert.match(c.prompt, /run every command there/)
    assert.match(c.prompt, /write output only to the run folder/)
    assert.ok(c.prompt.includes(`file-tool paths under ${TREE}/`))
    assert.match(c.prompt, /port already in use is a blocker/)
    assert.match(c.prompt, /never stop a process you didn't start/)
  }
})

test('implementer, reviewer and auditor prompts do not carry the tree path', async () => {
  const { calls } = await run(SCRIPT, plan(), responder())
  const others = calls.filter((c) => !/^integrate|^qa|^security/.test(c.opts.label))
  assert.equal(others.length, 4)
  for (const c of others) assert.ok(!c.prompt.includes(TREE), c.opts.label)
})

test('spec and code review run in their own worktree, like the test audit', async () => {
  const { calls } = await run(SCRIPT, plan(), responder())
  for (const l of ['spec review', 'code review', 'test audit']) {
    assert.equal(labels(calls, l)[0].opts.isolation, 'worktree', l)
  }
})
