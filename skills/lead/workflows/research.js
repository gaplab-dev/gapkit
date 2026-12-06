export const meta = {
  name: 'gapkit-lead-research',
  description: 'gapkit lead: answer research sub-questions in parallel, then try to refute each answer',
  whenToUse: 'Started by /gapkit:lead after Gate 1 approval in research mode.',
  phases: [
    { title: 'Research', detail: 'one researcher per sub-question' },
    { title: 'Refute', detail: 'devil\'s advocate per answer' },
  ],
}

// args: { pluginRoot, runDir, lessonsDir, slug, lean, question,
//         subquestions: [{ id, question, model, effort }],
//         devilsAdvocate: { model, effort },
//         agentPrefix }  // optional: "gapkit:" when gapkit's agent types are listed in the session

const A = args
const as = (role) => (A.agentPrefix ? { agentType: `${A.agentPrefix}${role}` } : {})

const ANSWER = {
  type: 'object',
  properties: {
    answer: { type: 'string' },
    findings: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          claim: { type: 'string' },
          source: { type: 'string' },
          confidence: { type: 'string', enum: ['high', 'medium', 'low'] },
        },
        required: ['claim', 'source', 'confidence'],
      },
    },
    unresolved: { type: 'array', items: { type: 'string' } },
  },
  required: ['answer', 'findings'],
}

const OBJECTIONS = {
  type: 'object',
  properties: {
    objections: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          target: { type: 'string' },
          argument: { type: 'string' },
          evidence: { type: 'string' },
          severity: { type: 'string', enum: ['serious', 'minor'] },
        },
        required: ['target', 'argument', 'severity'],
      },
    },
  },
  required: ['objections'],
}

function header(role) {
  return [
    `You are the ${role} in gapkit run "${A.slug}".`,
    `Read and follow your role file: ${A.pluginRoot}/agents/${role}.md`,
    `Wherever gapkit files say <plugin>, it means ${A.pluginRoot}.`,
    `Run folder (absolute path): ${A.runDir}`,
    `Your lessons file: ${A.lessonsDir}/${role}.md (skip it if it doesn't exist).`,
    `The overall research question: ${A.question}`,
  ].join('\n')
}

const answered = await pipeline(
  A.subquestions,
  (sq) => agent(`${header('researcher')}\n\nYour sub-question (${sq.id}): ${sq.question}`, {
    label: `research ${sq.id}`, phase: 'Research', schema: ANSWER, ...as('researcher'), model: sq.model, effort: sq.effort,
  }),
  (ans, sq) => {
    if (!ans) return { id: sq.id, question: sq.question, answer: null, objections: [] }
    return agent(
      `${header('devils-advocate')}\n\nAttack this research conclusion.\nSub-question (${sq.id}): ${sq.question}\nConclusion and findings:\n${JSON.stringify(ans, null, 2)}`,
      { label: `refute ${sq.id}`, phase: 'Refute', schema: OBJECTIONS, ...as('devils-advocate'), ...A.devilsAdvocate },
    ).then((obj) => ({ id: sq.id, question: sq.question, answer: ans, objections: obj ? obj.objections : [] }))
  },
)

return { question: A.question, results: answered.filter(Boolean) }
