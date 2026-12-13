import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

// Checks only the terms that carry review-pr's trust rule; the prose around them is checked by reading the diff.
const skill = readFileSync(new URL('../skills/review-pr/SKILL.md', import.meta.url), 'utf8').replace(/\r\n/g, '\n')
const start = skill.indexOf('3. **Get the code')
const end = skill.indexOf('\n4. **', start)
const step3 = skill.slice(start, end)

test('step 3 is found in the skill', () => {
  assert.ok(start >= 0 && end > start, 'step 3 heading or step 4 heading moved')
})

test('only admin or write from the permission check is trusted', () => {
  assert.match(step3, /collaborators\/\{author\}\/permission/)
  assert.match(step3, /`admin` or `write` is trusted/)
  assert.match(step3, /If the call fails[^\n]*treat the author as untrusted/)
})

test('the bot path needs a bot author and a same-repo head', () => {
  assert.match(step3, /gh pr view <n> --json author,isCrossRepository/)
  assert.match(step3, /`author\.is_bot` true/)
  assert.match(step3, /`isCrossRepository` false/)
})

test('the bot path fetches the head before showing what it adds', () => {
  const fetch = step3.indexOf('git fetch origin pull/<n>/head')
  const log = step3.indexOf('git log --oneline <default>..<sha>')
  const stat = step3.indexOf('git diff --stat <default>...<sha>')
  assert.ok(log >= 0 && stat >= 0, 'commits or changed-files command missing')
  assert.ok(fetch >= 0 && fetch < log && fetch < stat, 'fetch must come before the commands that read the head')
})

test('a dependency change on the bot path warns and recommends a read-only review', () => {
  assert.match(step3, /lockfiles change[^\n]*third-party code the diff doesn't show[^\n]*read-only review/)
})

const botStart = step3.indexOf('**A bot author on a same-repo branch.**')
const botEnd = step3.indexOf('\n     - ', botStart)
const botPath = step3.slice(botStart, botEnd)

test('the bot path is found in step 3', () => {
  assert.ok(botStart >= 0 && botEnd > botStart, 'bot path heading or the line after it moved')
})

test('the bot path applies when the permission check does not return admin or write for a bot', () => {
  assert.match(botPath, /applies when the permission check doesn't return `admin` or `write` for a bot/)
})

test('the bot path shows the full diff with no name from the PR in a command', () => {
  assert.doesNotMatch(botPath, /-- <file>/)
  assert.match(botPath, /`git diff <default>\.\.\.<sha> > \.gapkit\/review-pr\/<n>\/bot-diff\.patch`/)
  assert.match(botPath, /Never put a file name, branch name or other text from the PR into a shell command/)
})

test('the bot path lists every kind of file that runs during install or test', () => {
  for (const kind of ['test-runner and build config', 'package-manager rc files', 'task runners', 'source the tests import']) {
    assert.ok(botPath.includes(kind), `missing: ${kind}`)
  }
})

test('the bot path compares against the default branch fetched without a name, not the base the PR chose', () => {
  const fetchHead = botPath.indexOf('git fetch origin pull/<n>/head')
  const fetchDefault = botPath.indexOf('git fetch origin HEAD')
  const recordDefault = botPath.indexOf('git rev-parse FETCH_HEAD', fetchDefault)
  const firstCompare = botPath.indexOf('<default>..')
  assert.ok(fetchHead >= 0 && fetchDefault > fetchHead, 'the default branch is not fetched after the head')
  assert.ok(recordDefault > fetchDefault && recordDefault < firstCompare, 'the default SHA must be recorded from FETCH_HEAD before the commands compare against it')
  assert.doesNotMatch(step3, /origin\/<base>/)
  assert.doesNotMatch(botPath, /git fetch origin <base>/)
})

test('no command on the bot path takes a branch name', () => {
  const commands = botPath.match(/`[^`\n]+`/g).filter(c => /^`(git|gh) /.test(c))
  assert.ok(commands.length > 0, 'no commands found on the bot path')
  for (const c of commands) assert.doesNotMatch(c, /<base>|<branch>/, `branch name in ${c}`)
  assert.doesNotMatch(botPath, /letters, digits/)
  assert.doesNotMatch(botPath, /not text the PR wrote/)
})

test('a PR base other than the default branch is named and gets a read-only recommendation', () => {
  const step1Start = skill.indexOf('1. **Read first.**')
  const step1 = skill.slice(step1Start, skill.indexOf('\n2. **', step1Start))
  assert.match(step1, /`gh pr view <n> --json [^`]*baseRefName[^`]*`/)
  assert.match(botPath, /base from step 1 isn't the default branch[^\n]*say so[^\n]*recommend a read-only review/)
})

test('the user gets the path of the full diff with pointers to the runnable files', () => {
  assert.match(botPath, /give the user its path[^\n]*sections of every changed file that would run/)
})

test('an untrusted author off the bot path sees the commits, files and diff before the question', () => {
  const otherStart = step3.indexOf('**Any other untrusted author:**')
  const other = step3.slice(otherStart, step3.indexOf('\n', otherStart))
  assert.ok(otherStart > botStart, 'the bullet for other untrusted authors is missing or moved')
  assert.match(other, /before asking[^\n]*bot path's sub-steps 1 and 2[^\n]*name the SHA in the question/)
})

const afterYesStart = step3.indexOf('**After a yes for an untrusted author**')
const afterYesEnd = step3.indexOf('\n   - ', afterYesStart)
const afterYes = step3.slice(afterYesStart, afterYesEnd)

test('a yes for an untrusted author, the bot path included, covers one SHA with no second fetch', () => {
  assert.ok(afterYesStart >= 0 && afterYesEnd > afterYesStart, 'the after-yes bullet is missing or moved')
  assert.match(afterYes, /the bot path included/)
  assert.match(afterYes, /the yes covers that one SHA/)
  assert.match(afterYes, /git worktree add --detach \.gapkit\/review-pr\/<n>\/tree <sha>/)
  assert.match(afterYes, /no second fetch/)
  assert.doesNotMatch(afterYes, /record the new head/)
})

test('a head that moved since the yes does not run until the user sees it and says yes again', () => {
  assert.match(afterYes, /moved since the yes, the new head doesn't run[^\n]*new commits and the full diff again[^\n]*ask again/)
})

test('after a yes the head is checked before the worktree is built', () => {
  const check = afterYes.indexOf('gh pr view <n> --json headRefOid')
  const build = afterYes.indexOf('git worktree add')
  assert.ok(check >= 0 && build > check, 'the head check must come before the worktree is built')
})

test('only a trusted author gets the new head recorded after the fetch', () => {
  const trusted = step3.slice(step3.indexOf('**Trusted author:**'), afterYesStart)
  assert.match(trusted, /record the new head and say so/)
  assert.equal(step3.split('record the new head and say so').length - 1, 1, 'the re-record rule appears outside the trusted bullet')
})
