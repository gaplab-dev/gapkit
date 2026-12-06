// Runs a gapkit workflow script against mocked agents, so its control flow can be tested
// without Claude Code. It mirrors the documented Workflow hooks: agent() returns null when
// an agent dies, and parallel() turns a throw into null. It can't prove the scripts match
// the real Workflow tool's behaviour.
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const ROOT = fileURLToPath(new URL('..', import.meta.url))
const AsyncFunction = Object.getPrototypeOf(async () => {}).constructor

export function load(relPath) {
  const src = readFileSync(`${ROOT}/${relPath}`, 'utf8').replace('export const meta', 'const meta')
  return new AsyncFunction('args', 'agent', 'parallel', 'pipeline', 'log', 'phase', src)
}

// respond(prompt, opts, calls) returns the agent's result, or null for an agent that died.
export async function run(relPath, args, respond) {
  const calls = []
  const logs = []
  const agent = async (prompt, opts = {}) => {
    calls.push({ prompt, opts })
    return respond(prompt, opts, calls)
  }
  const parallel = async (thunks) => Promise.all(thunks.map((t) => t().catch(() => null)))
  const pipeline = async (items, ...stages) => Promise.all(items.map(async (item, i) => {
    let v = item
    try {
      for (const [k, s] of stages.entries()) v = await s(v, item, i, k)
      return v
    } catch {
      return null
    }
  }))
  const result = await load(relPath)(args, agent, parallel, pipeline, (m) => logs.push(m), () => {})
  return { result, calls, logs }
}
