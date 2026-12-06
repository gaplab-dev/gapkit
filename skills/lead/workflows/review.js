export const meta = {
  name: 'gapkit-lead-review',
  description: 'gapkit lead: review a diff from several angles, then try to refute each must-fix finding',
  whenToUse: 'Started by /gapkit:lead after Gate 1 approval in review mode.',
  phases: [
    { title: 'Review', detail: 'spec, code, tests, security' },
    { title: 'Refute', detail: 'devil\'s advocate per must-fix finding' },
  ],
}

// args: { pluginRoot, runDir, lessonsDir, slug, lean, range, headRef,
//         ticketFile,  // optional: absolute path to the ticket/spec the change implements
//         commands: { test, typecheck, lint },
//         execute,     // true only when the human opted in to running the PR's code on this machine
//         agentPrefix, // optional: "gapkit:" when gapkit's agent types are listed in the session
//         reviewers: [{ kind: "spec-reviewer" | "code-reviewer" | "test-auditor" | "security-audit", model, effort }],
//         devilsAdvocate: { model, effort } }

const A = args
const as = (role) => (A.agentPrefix && role !== 'security-audit' ? { agentType: `${A.agentPrefix}${role}` } : {})
const RUNS_CODE = ['test-auditor', 'security-audit']

const REVIEW = {
  type: 'object',
  properties: {
    pass: { type: 'boolean' },
    findings: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          severity: { type: 'string', enum: ['must-fix', 'nit'] },
          file: { type: 'string' },
          line: { type: 'integer' },
          issue: { type: 'string' },
        },
        required: ['severity', 'issue'],
      },
    },
  },
  required: ['pass', 'findings'],
}

const VERDICT = {
  type: 'object',
  properties: {
    real: { type: 'boolean' },
    argument: { type: 'string' },
  },
  required: ['real', 'argument'],
}

function prompt(r) {
  const file = r.kind === 'security-audit'
    ? `${A.pluginRoot}/skills/security-audit/SKILL.md`
    : `${A.pluginRoot}/agents/${r.kind}.md`
  return [
    `You are the ${r.kind} in gapkit run "${A.slug}".`,
    `Read and follow: ${file}`,
    `Wherever gapkit files say <plugin>, it means ${A.pluginRoot}.`,
    `Run folder (absolute path): ${A.runDir}`,
    `Your lessons file: ${A.lessonsDir}/${r.kind}.md (skip it if it doesn't exist).`,
    `Repo commands: test \`${A.commands.test}\`, typecheck \`${A.commands.typecheck}\`, lint \`${A.commands.lint}\`.`,
    `Diff range: ${A.range}`,
    `Head: ${A.headRef}`,
    A.ticketFile ? `What the change should do: ${A.ticketFile}` : 'No ticket or spec was given; review the change on its own terms.',
    r.kind === 'test-auditor' ? 'Audit: ticket' : '',
    RUNS_CODE.includes(r.kind) && !A.execute
      ? 'Read-only: the human has not opted in to running this PR\'s code. Do not run its tests, scripts or app; judge from reading the code, and list the checks you skipped.'
      : '',
    A.lean ? 'This run is lean: follow the lean instructions in your role file.' : '',
  ].filter(Boolean).join('\n')
}

const reviewed = await pipeline(
  A.reviewers,
  (r) => agent(prompt(r), {
    label: r.kind, phase: 'Review', schema: REVIEW, ...as(r.kind), model: r.model, effort: r.effort,
    ...(r.kind === 'test-auditor' ? { isolation: 'worktree' } : {}),
  }),
  (res, r) => {
    if (!res) return { kind: r.kind, findings: [], died: true }
    const mustFix = res.findings.filter((f) => f.severity === 'must-fix')
    const nits = res.findings.filter((f) => f.severity !== 'must-fix')
    return parallel(mustFix.map((f) => () => agent(
      [
        `You are the devils-advocate in gapkit run "${A.slug}".`,
        `Read and follow your role file: ${A.pluginRoot}/agents/devils-advocate.md`,
        `Your lessons file: ${A.lessonsDir}/devils-advocate.md (skip it if it doesn't exist).`,
        `Diff range: ${A.range}`,
        `Try to show this ${r.kind} finding is not real. Default to real=false when its failure scenario can't be confirmed by reading the code.`,
        JSON.stringify(f, null, 2),
      ].join('\n'),
      { label: `refute ${r.kind}`, phase: 'Refute', schema: VERDICT, ...as('devils-advocate'), ...A.devilsAdvocate },
    ).then((v) => ({ ...f, verdict: v })))).then((checked) => ({
      kind: r.kind,
      confirmed: checked.filter(Boolean).filter((f) => !f.verdict || f.verdict.real),
      refuted: checked.filter(Boolean).filter((f) => f.verdict && !f.verdict.real),
      nits,
    }))
  },
)

return { range: A.range, reviews: reviewed.filter(Boolean) }
