import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'

// Section names of shared/integration-tree.md are a contract: modes, gates and skills cite them
// by name, as `<plugin>/shared/integration-tree.md` "Create", and a renamed section breaks them.
const ROOT = fileURLToPath(new URL('..', import.meta.url))
const TREE_DOC = join(ROOT, 'shared', 'integration-tree.md')
const SKIP = new Set(['.git', '.claude', '.gapkit', '.scratch', 'node_modules'])

function markdownFiles(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    if (SKIP.has(e.name)) return []
    const path = join(dir, e.name)
    if (e.isDirectory()) return markdownFiles(path)
    return e.name.endsWith('.md') && e.name !== 'CHANGELOG.md' ? [path] : []
  })
}

const headings = () => readFileSync(TREE_DOC, 'utf8').split('\n')
  .filter((l) => l.startsWith('## ')).map((l) => l.slice(3).trim())

// `integration-tree.md` "A", "B" and "C": every quoted name in the list after the file name.
const CITATION = /integration-tree\.md`?((?:\s*(?:,|and|or)?\s*["'][^"'\n]+["'])+)/g
function citations() {
  return markdownFiles(ROOT).flatMap((file) => {
    const text = readFileSync(file, 'utf8')
    return [...text.matchAll(CITATION)].flatMap((m) => [...m[1].matchAll(/["']([^"'\n]+)["']/g)]
      .map((n) => ({ file: relative(ROOT, file), section: n[1] })))
  })
}

test('integration-tree.md has the sections its callers rely on', () => {
  const have = headings()
  for (const s of ['Terms', 'Where it goes', 'Create', 'Working in the tree', 'At Gate 2', 'Removal', 'Resume', 'Kept trees']) {
    assert.ok(have.includes(s), `missing section "${s}"; have ${JSON.stringify(have)}`)
  }
})

test('every citation of an integration-tree.md section names one that exists', () => {
  const have = new Set(headings())
  const cited = citations()
  assert.ok(cited.length > 0, 'no file cites a section of integration-tree.md')
  const broken = cited.filter((c) => !have.has(c.section))
  assert.deepEqual(broken, [])
})

// Agents read these files with tools, where only a <plugin>/... path resolves. README.md is for
// people on GitHub and links by relative path instead.
test('files that cite integration-tree.md name it by its <plugin> path', () => {
  const bare = markdownFiles(ROOT)
    .filter((f) => f !== TREE_DOC && relative(ROOT, f) !== 'README.md')
    .filter((f) => {
      const text = readFileSync(f, 'utf8')
      return text.includes('integration-tree.md') && !text.includes('<plugin>/shared/integration-tree.md')
    })
    .map((f) => relative(ROOT, f))
  assert.deepEqual(bare, [])
})

const read = (...p) => readFileSync(join(ROOT, ...p), 'utf8')

test('pr-followup works in the run tree and cites sections that exist', () => {
  const t = read('skills', 'pr-followup', 'SKILL.md')
  assert.match(t, /integration-tree\.md`? "Create"/)
  assert.match(t, /"Kept trees"/)
  assert.match(t, /"At Gate 2"/)
  assert.doesNotMatch(t, /checked out locally from a clean tree/)
  assert.match(t, /gapkit\/<slug>-r\[0-9\]\+\$/)
})

test('resume and the lead point to the tree sections', () => {
  assert.match(read('shared', 'handoff.md'), /integration-tree\.md`? "Resume"/)
  assert.match(read('skills', 'lead', 'SKILL.md'), /integration-tree\.md`? "Kept trees"/)
})

// A legacy run (gapkit 0.2.0 or 0.3.x) has no `Integration tree:` line at all, so a resume step
// gated only on "is a path" never reaches the legacy handling.
test('resume reaches legacy runs that have no Integration tree line', () => {
  const step3 = read('shared', 'handoff.md').split('\n').find((l) => l.startsWith('3. '))
  assert.match(step3, /is a path,? or .*no `Integration tree:` line/)
  const scope = read('shared', 'integration-tree.md').split('\n').find((l) => l.startsWith('Used by `--resume`'))
  assert.match(scope, /is a path,? or .*no `Integration tree:` line/)
})

// A step citation such as `integration-tree.md` "Create" step 4 breaks silently when the section's
// steps are renumbered. Inside the doc itself, citations leave the file name out.
const STEP_CITATION = /"([^"\n]+)" steps? ([0-9]+)(?: to ([0-9]+))?/g
function numberedSteps(section) {
  const lines = readFileSync(TREE_DOC, 'utf8').split('\n')
  const start = lines.indexOf(`## ${section}`)
  if (start < 0) return new Set()
  const end = lines.findIndex((l, i) => i > start && l.startsWith('## '))
  return new Set(lines.slice(start + 1, end < 0 ? undefined : end)
    .map((l) => /^([0-9]+)\. /.exec(l)?.[1]).filter(Boolean).map(Number))
}
function stepCitations() {
  return markdownFiles(ROOT).flatMap((file) => {
    const text = readFileSync(file, 'utf8')
    const own = file === TREE_DOC
    return [...text.matchAll(STEP_CITATION)]
      .filter((m) => own || /integration-tree\.md`?\s*$/.test(text.slice(Math.max(0, m.index - 40), m.index)))
      .map((m) => ({ file: relative(ROOT, file), section: m[1], from: +m[2], to: +(m[3] ?? m[2]) }))
  })
}

test('every step citation of an integration-tree.md section names steps that exist', () => {
  const cited = stepCitations()
  assert.ok(cited.some((c) => c.file === join('skills', 'pr-followup', 'SKILL.md') && c.section === 'Create'),
    'pr-followup cites the "Create" step it re-copies config through')
  const broken = cited.filter((c) => {
    const have = numberedSteps(c.section)
    for (let n = c.from; n <= c.to; n++) if (!have.has(n)) return true
    return false
  })
  assert.deepEqual(broken, [])
})
