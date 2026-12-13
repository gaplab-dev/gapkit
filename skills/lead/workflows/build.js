export const meta = {
  name: 'gapkit-lead-build',
  description: 'gapkit lead: implement tickets test-first, review three ways, integrate, then run QA',
  whenToUse: 'Started by /gapkit:lead after Gate 1 approval in build mode; args carry the approved plan.',
  phases: [
    { title: 'Implement', detail: 'test-first, one worktree per attempt' },
    { title: 'Review', detail: 'spec review, code review, test audit' },
    { title: 'Integrate', detail: 'merge in dependency order, full suite' },
    { title: 'QA', detail: 'qa-api, qa-ui, security-audit as planned, once no ticket is pending' },
  ],
}

// args (built by the lead from plan.md; see skills/lead/modes/build.md):
// {
//   pluginRoot, runDir, lessonsDir, slug, integrationBranch,
//   integrationTree,                     // required: absolute path of the run's integration tree, .gapkit/runs/<slug>/tree (shared/integration-tree.md)
//   commands: { test, typecheck, lint }, baselineSeconds, lean,
//   maxParallel,                         // optional, default 3
//   agentPrefix,                         // optional: "gapkit:" when gapkit's agent types are listed in the session
//   layers: [["01","02"], ["03"]],
//   tickets: { "01": { file, title, dependsOn: [], sensitive, implementer: {model, effort},
//                      specReviewer: {model, effort}, codeReviewer: {model, effort} } },
//   testAuditor: {model, effort}, integrator: {model, effort},
//   done: { "01": { branch } },          // finished in an earlier run of this plan
//   resume: { "02": { branch, attempt, route } }, // blocked or failed in an earlier run: continue after that attempt
//   answers: { "02": "human's answer" }, // blocker answers since the last run
//   qa: [{ kind: "qa-api" | "qa-ui" | "security-audit", model, effort, notes }]
// }

const A = args

// Checked before anything else, so a lead that skips the arg gets an answer instead of empty results.
// The location check matters as much as the arg: the integrator merges and resets --hard wherever
// the path points, and git resolves a folder that isn't a worktree to the repo around it.
const ABSOLUTE = /^(\/|[A-Za-z]:\/)/
// Forward slashes only: the integrator's guard compares the path with git rev-parse --show-toplevel,
// which prints forward slashes on every platform, so a backslash path would pass here and fail there.
// A slug is kebab-case (shared/workspace.md), so it needs no escaping inside the pattern.
const RUN_TREE = typeof A.slug === 'string' && A.slug
  ? new RegExp(`/\\.gapkit/runs/${A.slug}/tree$`)
  : null
if (typeof A.integrationTree !== 'string' || !ABSOLUTE.test(A.integrationTree) || !RUN_TREE || !RUN_TREE.test(A.integrationTree)) {
  return {
    error: `integrationTree must be the absolute path of the run's integration tree, ending in .gapkit/runs/${A.slug}/tree, with forward slashes as git rev-parse --show-toplevel prints it; got ${JSON.stringify(A.integrationTree)}. Nothing ran. `
      + 'Take it from the "Integration tree:" line in state.md; when that says none, create the tree first (integration-tree.md, "Resume").',
  }
}
const TREE = A.integrationTree
const DO_NOT_READ = 'Never read, print or search git-ignored files in the tree: they may hold secrets copied from the main checkout. '
  + 'When unsure whether a file is ignored, check with git check-ignore; git grep and git ls-files leave ignored files out.'
const P = Math.max(1, A.maxParallel || 3)
const TOP = { model: 'opus', effort: 'high' }
const LADDER = [{ model: 'haiku', effort: 'low' }, { model: 'sonnet', effort: 'medium' }, TOP]

// The role's own agent type carries its tool limits; without the prefix, agents get the default type.
const as = (role) => (A.agentPrefix ? { agentType: `${A.agentPrefix}${role}` } : {})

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
  // Lean merges the spec check into code review, except on sensitive tickets (routing.md).
  if (!A.lean || t.sensitive) {
    jobs.push(() => agent(header('spec-reviewer', agentFile('spec-reviewer')) + common,
      { label: `spec review ${id}`, phase: 'Review', schema: REVIEW, isolation: 'worktree', ...as('spec-reviewer'), ...t.specReviewer }))
  }
  jobs.push(() => agent(header('code-reviewer', agentFile('code-reviewer')) + common,
    { label: `code review ${id}`, phase: 'Review', schema: REVIEW, isolation: 'worktree', ...as('code-reviewer'), ...t.codeReviewer }))
  jobs.push(() => agent(header('test-auditor', agentFile('test-auditor')) + common + '\nAudit: ticket',
    { label: `test audit ${id}`, phase: 'Review', schema: REVIEW, isolation: 'worktree', ...as('test-auditor'), ...A.testAuditor }))
  const results = await parallel(jobs)
  // A dead reviewer, or one that fails the ticket without a single finding, says nothing about the
  // ticket: rerun only that review, once.
  const unusable = (r) => !r || (!r.pass && !(r.findings && r.findings.length))
  const bad = results.map((r, i) => (unusable(r) ? i : null)).filter((i) => i !== null)
  if (bad.length) {
    const again = await parallel(bad.map((i) => jobs[i]))
    bad.forEach((i, k) => { results[i] = again[k] })
    if (results.some(unusable)) return { died: true, results }
  }
  // Role files define pass as "no must-fix findings"; a bare pass:false with only nits counts as a pass.
  const mustFix = results.flatMap((r) => r.findings.filter((f) => f.severity === 'must-fix').map(describe))
  return { pass: mustFix.length === 0, mustFix, results }
}

function nextRoute(route) {
  if (route.model === TOP.model && route.effort === TOP.effort) return null
  if (route.model === 'opus' || route.model === 'fable') return TOP
  const i = LADDER.findIndex((r) => r.model === route.model)
  // A model outside the ladder (a full model ID, say) goes straight to the top rung.
  if (i === -1) return TOP
  return LADDER[Math.min(i + 1, LADDER.length - 1)]
}

// Runs one ticket through implement → review → fix, climbing the ladder on failure.
async function runTicket(id, start) {
  const history = []
  let route = start.route
  let base = start.base
  let findings = start.findings
  let attempt = start.attempt
  let branch = null
  try {
    for (;;) {
      // A sibling name, not a child: git can't hold both refs/heads/x and refs/heads/x/y.
      branch = `${A.integrationBranch}-${id}-a${attempt}`
      const impl = await agent(implPrompt(id, branch, base, findings), {
        label: `implement ${id} (a${attempt}, ${route.model}/${route.effort})`,
        phase: 'Implement', schema: IMPL, isolation: 'worktree', ...as('implementer'), ...route,
      })
      if (!impl) return { id, status: 'failed', reason: 'implementer died', branch, attempt, route, history }
      const step = { attempt, route, status: impl.status, summary: impl.summary }
      history.push(step)
      if (impl.status === 'blocked') {
        return { id, status: 'blocked', branch: impl.branch, attempt, route, blocker: impl.blocker, impl, history }
      }
      if (impl.status === 'done') {
        const r = await review(id, impl.branch)
        step.review = r.results
        if (r.died) return { id, status: 'failed', reason: 'a reviewer died or returned no usable result twice; review this ticket again', branch: impl.branch, attempt, route, history }
        if (r.pass) return { id, status: 'done', branch: impl.branch, impl, attempt, route, history }
        findings = r.mustFix
      } else {
        findings = impl.problems && impl.problems.length ? impl.problems : ['Tests or checks still fail; your previous attempt\'s work is committed on your base branch.']
      }
      const next = nextRoute(route)
      if (!next) {
        return {
          id, status: 'blocked', branch: impl.branch, attempt, route, history,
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
  } catch (e) {
    // A throw (agent() once the token budget is spent, say) still returns what resume needs, and the
    // message reaches the human. The attempt's branch may or may not exist; a resumed implementer
    // falls back to the integration branch when it doesn't.
    return { id, status: 'failed', reason: `ticket run threw: ${(e && e.message) || e}`, branch, attempt, route, history }
  }
}

async function integrate(result) {
  const p = [
    header('integrator', agentFile('integrator')),
    '',
    `Integration branch: ${A.integrationBranch}`,
    `Integration tree (absolute path): ${TREE}`,
    `Run every command there: start each shell call with cd "${TREE}" && …, and put file-tool paths under ${TREE}/. Never change the main checkout.`,
    `Every write (merge, merge --abort, conflict commit, reset --hard) runs in the same call as this guard, which proves git sees the tree and not the repo around it: cd "${TREE}" && test "$(git rev-parse --show-toplevel)" = "${TREE}" && test "$(git branch --show-current)" = "${A.integrationBranch}" && …`,
    DO_NOT_READ,
    `Ticket branch: ${result.branch}`,
    `Baseline suite duration: ${A.baselineSeconds} seconds`,
  ].join('\n')
  // A throw here would end the whole workflow; treat it like a dead integrator instead.
  return agent(p, { label: `integrate ${result.id}`, phase: 'Integrate', schema: INTEG, ...as('integrator'), ...A.integrator })
    .catch(() => null)
}

// Where a ticket starts: after its last attempt when resuming, else fresh from the integration branch.
function startOf(id) {
  const r = A.resume && A.resume[id]
  if (r && Number.isInteger(r.attempt) && r.route && r.branch) {
    return { route: r.route, base: r.branch, attempt: r.attempt + 1, findings: null }
  }
  if (r) log(`Ticket ${id}: resume entry lacks branch, attempt or route; starting fresh`)
  return { route: A.tickets[id].implementer, base: A.integrationBranch, findings: null, attempt: 1 }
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
    // An unmet dependency outside the plan (a ticket the human dropped, say) can never finish, so the
    // ticket fails and the human is asked about it, instead of being skipped on every rerun.
    const missing = unmet.filter((d) => !A.tickets[d])
    if (missing.length) {
      const list = missing.length > 1 ? `${missing.slice(0, -1).join(', ')} and ${missing[missing.length - 1]}` : missing[0]
      results[id] = { id, status: 'failed', reason: `depends on ${list}, which ${missing.length > 1 ? 'are' : 'is'} not in the plan` }
      log(`Ticket ${id} failed: depends on ${missing.join(', ')}, not in the plan`)
    } else if (unmet.length) {
      results[id] = { id, status: 'skipped', reason: `waiting on ${unmet.join(', ')}` }
      log(`Ticket ${id} skipped: depends on ${unmet.join(', ')}`)
    } else {
      todo.push(id)
    }
  }
  for (let i = 0; i < todo.length; i += P) {
    const chunk = todo.slice(i, i + P)
    const ran = await parallel(chunk.map((id) => () => runTicket(id, startOf(id))))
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
          else if (integ.status === 'blocked') {
            r = {
              ...r, status: 'blocked', integration: integ, reason: integ.details,
              blocker: {
                question: `Merging ticket ${r.id} into ${A.integrationBranch} conflicts and the integrator couldn't keep both sides' intent. How should it be resolved?`,
                options: ['resolve it together in the main session', 'change the ticket so it no longer conflicts'],
                recommendation: `Conflict details: ${integ.details}`,
              },
            }
          } else r = { ...r, status: 'failed', integration: integ, reason: integ.details }
        }
      }
      results[r.id] = r
    }
  }
}

// Every planned ticket must come back with a result, so a ticket missing from the layers can't vanish silently.
for (const id of Object.keys(A.tickets)) {
  if (!results[id]) results[id] = { id, status: 'failed', reason: 'not in any layer of the plan; the workflow never ran it' }
}

const merged = Object.values(results).filter((r) => r.status === 'done')
// QA waits until no ticket is pending: a pass over a partial integration branch has to be run again
// once the pending tickets merge, so it would only double QA's cost. A ticket the human drops leaves
// the plan's tickets, so it doesn't hold QA back; a ticket that still depends on it fails above and does.
const pending = Object.values(results).filter((r) => r.status !== 'done')
  .map((r) => ({ id: r.id, status: r.status }))
  .sort((a, b) => a.id.localeCompare(b.id))
const qaPlanned = Boolean(A.qa && A.qa.length)
const qaNotRun = qaPlanned && pending.length
  ? { reason: `tickets not done: ${pending.map((t) => `${t.id} (${t.status})`).join(', ')}`, tickets: pending }
  : null
const qa = []
if (merged.length && qaPlanned && !qaNotRun) {
  // Sequential on purpose: QA starts the app and would collide on ports.
  for (const q of A.qa) {
    const p = [
      `You are running ${q.kind} for gapkit run "${A.slug}".`,
      `Read and follow the skill: ${A.pluginRoot}/skills/${q.kind}/SKILL.md`,
      `Wherever gapkit files say <plugin>, it means ${A.pluginRoot}.`,
      `Run folder (absolute path): ${A.runDir}`,
      `Your lessons file: ${A.lessonsDir}/${q.kind}.md (skip it if it doesn't exist).`,
      `Code under test: branch ${A.integrationBranch}, checked out in the integration tree "${TREE}"; changes compared with the base it started from.`,
      `Start the app from the tree and run every command there (cd "${TREE}" && …), with file-tool paths under ${TREE}/; write output only to the run folder.`,
      DO_NOT_READ,
      'A port already in use is a blocker: report it as skipped with the port, and never stop a process you didn\'t start.',
      q.notes ? `Plan notes: ${q.notes}` : '',
    ].filter(Boolean).join('\n')
    const res = await agent(p, { label: q.kind, phase: 'QA', schema: QA, model: q.model, effort: q.effort }).catch(() => null)
    qa.push({ kind: q.kind, result: res })
  }
}

const all = Object.values(results)
const lastSuite = all.map((r) => r.integration).filter(Boolean).pop()
return {
  tickets: all,
  blocked: all.filter((r) => r.status === 'blocked').map((r) => ({ id: r.id, branch: r.branch, attempt: r.attempt, route: r.route, blocker: r.blocker })),
  failed: all.filter((r) => r.status === 'failed').map((r) => ({ id: r.id, reason: r.reason, branch: r.branch, attempt: r.attempt, route: r.route })),
  skipped: all.filter((r) => r.status === 'skipped').map((r) => ({ id: r.id, reason: r.reason })),
  qa,
  qaNotRun,
  suite: lastSuite ? { seconds: lastSuite.suiteSeconds, slowdownPercent: lastSuite.slowdownPercent, slowestTests: lastSuite.slowestTests } : null,
  assumptions: all.flatMap((r) => (r.impl && r.impl.assumptions) || []),
  lessonCandidates: all.flatMap((r) => (r.impl && r.impl.lessonCandidates) || [])
    .concat(all.filter((r) => r.history && r.history.length > 1).map((r) =>
      `Ticket ${r.id} needed ${r.history.length} attempts (${r.history.map((h) => `${h.route.model}/${h.route.effort}`).join(' → ')})`))
    .concat(qa.flatMap((q) => (q.result && q.result.lessonCandidates) || [])),
}
