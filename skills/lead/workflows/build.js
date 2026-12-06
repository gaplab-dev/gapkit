export const meta = {
  name: 'gapkit-lead-build',
  description: 'gapkit lead: implement tickets test-first, review three ways, integrate, then run QA',
  whenToUse: 'Started by /gapkit:lead after Gate 1 approval in build mode; args carry the approved plan.',
  phases: [
    { title: 'Implement', detail: 'test-first, one worktree per attempt' },
    { title: 'Review', detail: 'spec review, code review, test audit' },
    { title: 'Integrate', detail: 'merge in dependency order, full suite' },
    { title: 'QA', detail: 'qa-api, qa-ui, security-audit as planned' },
  ],
}

// args (built by the lead from plan.md; see skills/lead/modes/build.md):
// {
//   pluginRoot, runDir, lessonsDir, slug, integrationBranch,
//   commands: { test, typecheck, lint }, baselineSeconds, lean, maxParallel,
//   layers: [["01","02"], ["03"]],
//   tickets: { "01": { file, title, dependsOn: [], sensitive, implementer: {model, effort},
//                      specReviewer: {model, effort}, codeReviewer: {model, effort} } },
//   testAuditor: {model, effort}, integrator: {model, effort},
//   done: { "01": { branch } },          // finished in an earlier run of this plan
//   answers: { "02": "human's answer" }, // blocker answers since the last run
//   qa: [{ kind: "qa-api" | "qa-ui" | "security-audit", model, effort, notes }]
// }

const A = args
const TOP = { model: 'opus', effort: 'high' }
const LADDER = [{ model: 'haiku', effort: 'low' }, { model: 'sonnet', effort: 'medium' }, TOP]

const IMPL = {
  type: 'object',
  properties: {
    status: { type: 'string', enum: ['done', 'failed', 'blocked'] },
    branch: { type: 'string' },
    summary: { type: 'string' },
    tests: { type: 'array', items: { type: 'string' } },
    problems: { type: 'array', items: { type: 'string' } },
    blocker: {
      type: 'object',
      properties: {
        question: { type: 'string' },
        options: { type: 'array', items: { type: 'string' } },
        recommendation: { type: 'string' },
        deniedCommand: { type: 'string' },
        denial: { type: 'string' },
      },
    },
    assumptions: { type: 'array', items: { type: 'string' } },
    lessonCandidates: { type: 'array', items: { type: 'string' } },
  },
  required: ['status', 'branch', 'summary'],
}

const FINDING = {
  type: 'object',
  properties: {
    severity: { type: 'string', enum: ['must-fix', 'nit'] },
    file: { type: 'string' },
    line: { type: 'integer' },
    issue: { type: 'string' },
  },
  required: ['severity', 'issue'],
}

const REVIEW = {
  type: 'object',
  properties: {
    pass: { type: 'boolean' },
    findings: { type: 'array', items: FINDING },
    suiteSeconds: { type: 'number' },
  },
  required: ['pass', 'findings'],
}

const INTEG = {
  type: 'object',
  properties: {
    status: { type: 'string', enum: ['merged', 'failed', 'blocked'] },
    suiteSeconds: { type: 'number' },
    slowdownPercent: { type: 'number' },
    slowestTests: { type: 'array', items: { type: 'string' } },
    details: { type: 'string' },
  },
  required: ['status', 'details'],
}

const QA = {
  type: 'object',
  properties: {
    pass: { type: 'boolean' },
    findings: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          severity: { type: 'string', enum: ['must-fix', 'nit'] },
          title: { type: 'string' },
          repro: { type: 'string' },
        },
        required: ['severity', 'title'],
      },
    },
    skipped: { type: 'string' },
    lessonCandidates: { type: 'array', items: { type: 'string' } },
  },
  required: ['pass', 'findings'],
}

function header(role, roleFile) {
  return [
    `You are the ${role} in gapkit run "${A.slug}".`,
    `Read and follow your role file: ${roleFile}`,
    `Wherever gapkit files say <plugin>, it means ${A.pluginRoot}.`,
    `Run folder (absolute path): ${A.runDir}`,
    `Your lessons file: ${A.lessonsDir}/${role}.md (skip it if it doesn't exist).`,
    `Repo commands: test \`${A.commands.test}\`, typecheck \`${A.commands.typecheck}\`, lint \`${A.commands.lint}\`.`,
    A.lean ? 'This run is lean: follow the lean instructions in your role file.' : '',
  ].filter(Boolean).join('\n')
}

const agentFile = (name) => `${A.pluginRoot}/agents/${name}.md`

function implPrompt(id, branch, base, findings) {
  const t = A.tickets[id]
  const lines = [
    header('implementer', agentFile('implementer')),
    '',
    `Ticket: ${A.runDir}/${t.file}`,
    `Integration branch: ${A.integrationBranch}`,
    `Create branch ${branch} from ${base}.`,
  ]
  if (A.answers && A.answers[id]) lines.push('', `The human answered this ticket's blocker: ${A.answers[id]}`)
  if (findings && findings.length) {
    lines.push('', 'Fix attempt. Address every item below, then verify and commit again:')
    for (const f of findings) lines.push(`- ${f}`)
  }
  return lines.join('\n')
}

function describe(f) {
  return `${f.file ? `${f.file}${f.line ? `:${f.line}` : ''}: ` : ''}${f.issue}`
}

async function review(id, branch) {
  const t = A.tickets[id]
  const range = `${A.integrationBranch}...${branch}`
  const common = `\n\nTicket: ${A.runDir}/${t.file}\nDiff range: ${range}\nTicket branch: ${branch}`
  const jobs = []
  if (!A.lean) {
    jobs.push(() => agent(header('spec-reviewer', agentFile('spec-reviewer')) + common,
      { label: `spec review ${id}`, phase: 'Review', schema: REVIEW, ...t.specReviewer }))
  }
  jobs.push(() => agent(header('code-reviewer', agentFile('code-reviewer')) + common,
    { label: `code review ${id}`, phase: 'Review', schema: REVIEW, ...t.codeReviewer }))
  jobs.push(() => agent(header('test-auditor', agentFile('test-auditor')) + common + '\nAudit: ticket',
    { label: `test audit ${id}`, phase: 'Review', schema: REVIEW, isolation: 'worktree', ...A.testAuditor }))
  const results = await parallel(jobs)
  if (results.some((r) => !r)) return { pass: false, mustFix: ['A reviewer died before finishing; review again.'], results }
  const mustFix = results.flatMap((r) => r.findings.filter((f) => f.severity === 'must-fix').map(describe))
  return { pass: results.every((r) => r.pass) && mustFix.length === 0, mustFix, results }
}

function nextRoute(route) {
  if (route.model === TOP.model && route.effort === TOP.effort) return null
  if (route.model === 'opus' || route.model === 'fable') return TOP
  const i = LADDER.findIndex((r) => r.model === route.model)
  return LADDER[Math.min(i + 1, LADDER.length - 1)]
}

// Runs one ticket through implement → review → fix, climbing the ladder on failure.
async function runTicket(id, start) {
  const history = []
  let route = start.route
  let base = start.base
  let findings = start.findings
  let attempt = start.attempt
  for (;;) {
    // A sibling name, not a child: git can't hold both refs/heads/x and refs/heads/x/y.
    const branch = `${A.integrationBranch}-${id}-a${attempt}`
    const impl = await agent(implPrompt(id, branch, base, findings), {
      label: `implement ${id} (a${attempt}, ${route.model}/${route.effort})`,
      phase: 'Implement', schema: IMPL, isolation: 'worktree', ...route,
    })
    if (!impl) return { id, status: 'failed', reason: 'implementer died', branch, history }
    const step = { attempt, route, status: impl.status, summary: impl.summary }
    history.push(step)
    if (impl.status === 'blocked') return { id, status: 'blocked', branch: impl.branch, blocker: impl.blocker, impl, history }
    if (impl.status === 'done') {
      const r = await review(id, impl.branch)
      step.review = r.results
      if (r.pass) return { id, status: 'done', branch: impl.branch, impl, attempt, route, history }
      findings = r.mustFix
    } else {
      findings = impl.problems && impl.problems.length ? impl.problems : ['Tests or checks still fail; see your previous attempt.']
    }
    const next = nextRoute(route)
    if (!next) {
      return {
        id, status: 'blocked', branch: impl.branch, history,
        blocker: {
          question: `Ticket ${id} still fails at ${TOP.model}/${TOP.effort}. Grill further, work through it together, or widen the intake?`,
          options: ['more grilling', 'work through it together', 'wider intake'],
          recommendation: 'See the last attempt\'s findings: ' + findings.join(' | '),
        },
      }
    }
    log(`Ticket ${id}: attempt ${attempt} failed on ${route.model}/${route.effort}; moving to ${next.model}/${next.effort}`)
    route = next
    base = impl.branch
    attempt += 1
  }
}

async function integrate(result) {
  const p = [
    header('integrator', agentFile('integrator')),
    '',
    `Integration branch: ${A.integrationBranch}`,
    `Ticket branch: ${result.branch}`,
    `Baseline suite duration: ${A.baselineSeconds} seconds`,
  ].join('\n')
  return agent(p, { label: `integrate ${result.id}`, phase: 'Integrate', schema: INTEG, ...A.integrator })
}

const results = {}
for (const id of Object.keys(A.done || {})) {
  results[id] = { id, status: 'done', branch: A.done[id].branch, carriedOver: true }
}

for (const layer of A.layers) {
  const todo = []
  for (const id of layer) {
    if (results[id]) continue
    const deps = A.tickets[id].dependsOn || []
    const unmet = deps.filter((d) => !results[d] || results[d].status !== 'done')
    if (unmet.length) {
      results[id] = { id, status: 'skipped', reason: `waiting on ${unmet.join(', ')}` }
      log(`Ticket ${id} skipped: depends on ${unmet.join(', ')}`)
    } else {
      todo.push(id)
    }
  }
  for (let i = 0; i < todo.length; i += A.maxParallel) {
    const chunk = todo.slice(i, i + A.maxParallel)
    const ran = await parallel(chunk.map((id) => () => runTicket(id, {
      route: A.tickets[id].implementer, base: A.integrationBranch, findings: null, attempt: 1,
    })))
    // Merge one at a time: each merge must see the previous one.
    for (let j = 0; j < chunk.length; j += 1) {
      let r = ran[j] || { id: chunk[j], status: 'failed', reason: 'ticket run died' }
      if (r.status === 'done') {
        let integ = await integrate(r)
        if (integ && integ.status === 'failed') {
          const next = nextRoute(r.route)
          if (next) {
            log(`Ticket ${r.id}: red after merge; one more attempt on ${next.model}/${next.effort}`)
            const retry = await runTicket(r.id, {
              route: next, base: r.branch, attempt: r.attempt + 1,
              findings: [`After merging into ${A.integrationBranch} the suite went red: ${integ.details}`],
            })
            retry.history = (r.history || []).concat(retry.history || [])
            r = retry
            integ = r.status === 'done' ? await integrate(r) : null
          }
        }
        if (r.status === 'done') {
          if (!integ) r = { ...r, status: 'failed', reason: 'integrator died' }
          else if (integ.status === 'merged') r = { ...r, integration: integ }
          else r = { ...r, status: integ.status === 'blocked' ? 'blocked' : 'failed', integration: integ, reason: integ.details }
        }
      }
      results[r.id] = r
    }
  }
}

const merged = Object.values(results).filter((r) => r.status === 'done')
const qa = []
if (merged.length && A.qa && A.qa.length) {
  // Sequential on purpose: QA starts the app and would collide on ports.
  for (const q of A.qa) {
    const p = [
      `You are running ${q.kind} for gapkit run "${A.slug}".`,
      `Read and follow the skill: ${A.pluginRoot}/skills/${q.kind}/SKILL.md`,
      `Wherever gapkit files say <plugin>, it means ${A.pluginRoot}.`,
      `Run folder (absolute path): ${A.runDir}`,
      `Your lessons file: ${A.lessonsDir}/${q.kind}.md (skip it if it doesn't exist).`,
      `Code under test: branch ${A.integrationBranch}, changes ${A.integrationBranch} compared with the base it started from.`,
      q.notes ? `Plan notes: ${q.notes}` : '',
    ].filter(Boolean).join('\n')
    const res = await agent(p, { label: q.kind, phase: 'QA', schema: QA, model: q.model, effort: q.effort })
    qa.push({ kind: q.kind, result: res })
  }
}

const all = Object.values(results)
const lastSuite = all.map((r) => r.integration).filter(Boolean).pop()
return {
  tickets: all,
  blocked: all.filter((r) => r.status === 'blocked').map((r) => ({ id: r.id, branch: r.branch, blocker: r.blocker })),
  failed: all.filter((r) => r.status === 'failed').map((r) => ({ id: r.id, reason: r.reason })),
  skipped: all.filter((r) => r.status === 'skipped').map((r) => ({ id: r.id, reason: r.reason })),
  qa,
  suite: lastSuite ? { seconds: lastSuite.suiteSeconds, slowdownPercent: lastSuite.slowdownPercent, slowestTests: lastSuite.slowestTests } : null,
  assumptions: all.flatMap((r) => (r.impl && r.impl.assumptions) || []),
  lessonCandidates: all.flatMap((r) => (r.impl && r.impl.lessonCandidates) || [])
    .concat(all.filter((r) => r.history && r.history.length > 1).map((r) =>
      `Ticket ${r.id} needed ${r.history.length} attempts (${r.history.map((h) => `${h.route.model}/${h.route.effort}`).join(' → ')})`))
    .concat(qa.flatMap((q) => (q.result && q.result.lessonCandidates) || [])),
}
