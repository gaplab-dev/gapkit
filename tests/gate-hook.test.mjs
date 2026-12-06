import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const HOOK = fileURLToPath(new URL('../hooks/gate-check.sh', import.meta.url))

// A repo with one lead run for session "sess". `status` is the run's Status line.
function fixture(status = 'active', prefix = 'gapkit-gate-') {
  const repo = mkdtempSync(join(tmpdir(), prefix))
  execFileSync('git', ['init', '-q', repo])
  const run = join(repo, '.gapkit', 'runs', '2026-12-07-x')
  mkdirSync(run, { recursive: true })
  writeFileSync(join(run, 'state.md'), `# State: 2026-12-07-x\n\nSession: sess\nStatus: ${status}\nPhase: workflow\n`)
  return repo
}

function hook(input) {
  const out = execFileSync('sh', [HOOK], {
    input: JSON.stringify({ hook_event_name: 'PreToolUse', tool_use_id: 't1', ...input }),
    env: { ...process.env, CLAUDE_PLUGIN_ROOT: '/plugin' },
  }).toString()
  return out === '' ? null : JSON.parse(out).hookSpecificOutput
}

const subagent = { session_id: 'sess', agent_id: 'a1', agent_type: 'gapkit:implementer' }
const bash = (repo, command, who = subagent) => hook({ ...who, cwd: repo, tool_name: 'Bash', tool_input: { command } })
const mcp = (repo, tool_name, who = subagent) => hook({ ...who, cwd: repo, tool_name, tool_input: { text: 'hi' } })

test('a subagent is denied an outgoing command and told to report a class A blocker', () => {
  const out = bash(fixture(), 'git push -u origin gapkit/x')
  assert.equal(out.hookEventName, 'PreToolUse')
  assert.equal(out.permissionDecision, 'deny')
  assert.match(out.permissionDecisionReason, /git push -u origin gapkit\/x/)
  assert.match(out.permissionDecisionReason, /2026-12-07-x/)
  assert.match(out.permissionDecisionReason, /class A blocker/)
  assert.match(out.permissionDecisionReason, /\/plugin\/shared\/blockers\.md/)
})

test('a subagent keeps read-only commands', () => {
  const repo = fixture()
  for (const command of [
    'git diff master...HEAD',
    'git log --oneline -5',
    'git commit -m "fix: say no to git push"',
    'grep -rn "git push" skills/ && grep -rn "gh pr create" shared/',
    'gh pr view 3 --json title',
    'gh pr diff 3',
    'gh issue view 3 --comments',
    'gh api repos/o/r/pulls/1/comments',
    'gh api -X GET search/issues -f q=hook',
    'gh api graphql -f query=\'query { repository(owner: "o", name: "r") { pullRequest(number: 1) { reviewThreads(first: 50) { nodes { isResolved } } } } }\'',
    'rtk git status',
  ]) assert.equal(bash(repo, command), null, command)
})

test('a subagent is denied outgoing commands in their usual shapes', () => {
  const repo = fixture()
  for (const command of [
    'cd /tmp/x && rtk git -C /tmp/x push origin HEAD',
    'git -c http.extraHeader=x push',
    'npm test; git push',
    'GIT_TRACE=1 git push --force-with-lease',
    'echo $(git push)',
    'git commit -m "say \\"hi\\"" && git push',
    'gh pr create --title "feat: x" --body-file body.md',
    'gh pr comment 1 --body "ok"',
    'gh pr review 1 --approve',
    'gh pr merge 1 --squash',
    'gh issue create --title x',
    'gh issue comment 3 --body x',
    'gh release create v1.0.0',
    'gh api -X POST repos/o/r/issues/1/comments',
    'gh api --method=PATCH repos/o/r/pulls/1',
    'gh api repos/o/r/issues/1/comments -f body=hi',
    'gh api graphql -f query=\'mutation { addComment(input: {subjectId: "x", body: "hi"}) { clientMutationId } }\'',
    'git status\ngit push',
  ]) assert.equal(bash(repo, command)?.permissionDecision, 'deny', command)
})

test('the denial stays valid JSON when the command holds quotes and backslashes', () => {
  const out = bash(fixture(), 'gh pr comment 1 --body x\\y && git push "origin" \'main\'')
  assert.equal(out.permissionDecision, 'deny')
})

test('send and post MCP tools are denied, read tools pass, unknown verbs are denied', () => {
  const repo = fixture()
  for (const tool of ['mcp__claude_ai_Slack__slack_send_message', 'mcp__claude_ai_Slack__slack_send_message_draft',
    'mcp__tracker__add_task_to_list', 'mcp__mail__createDraft', 'mcp__video__analyzeVideo', 'mcp__plugin_x_db__write_rows'])
    assert.equal(mcp(repo, tool)?.permissionDecision, 'deny', tool)
  for (const tool of ['mcp__claude_ai_Slack__slack_read_channel', 'mcp__context7__query-docs',
    'mcp__context7__resolve-library-id', 'mcp__ide__getDiagnostics', 'mcp__tracker__list_tasks', 'mcp__tracker__get_task'])
    assert.equal(mcp(repo, tool), null, tool)
})

test('the main session is asked to confirm, so a Gate 2 action runs after the human approves it', () => {
  const main = { session_id: 'sess' }
  const repo = fixture()
  const out = bash(repo, 'git push -u origin gapkit/x', main)
  assert.equal(out.permissionDecision, 'ask')
  assert.match(out.permissionDecisionReason, /Gate 2/)
  assert.equal(mcp(repo, 'mcp__claude_ai_Slack__slack_send_message', main).permissionDecision, 'ask')
  assert.equal(bash(repo, 'git diff', main), null)
})

test('a pr-open run arms the hook; a done run does not', () => {
  assert.equal(bash(fixture('pr-open'), 'gh pr comment 1 --body x')?.permissionDecision, 'deny')
  assert.equal(bash(fixture('done'), 'gh pr comment 1 --body x'), null)
})

test('sessions without an armed run get nothing', () => {
  const repo = fixture()
  assert.equal(bash(repo, 'git push', { session_id: 'other' }), null)
  const plain = mkdtempSync(join(tmpdir(), 'gapkit-gate-plain-'))
  execFileSync('git', ['init', '-q', plain])
  assert.equal(bash(plain, 'git push'), null)
  assert.equal(bash(mkdtempSync(join(tmpdir(), 'gapkit-gate-nogit-')), 'git push'), null)
})

test('a subagent of another session is still denied while the repo has an armed run', () => {
  const out = bash(fixture(), 'git push', { session_id: 'workflow-agent', agent_id: 'a2' })
  assert.equal(out?.permissionDecision, 'deny')
})

test('a subagent in a worktree finds the run in the main checkout', () => {
  const repo = fixture()
  execFileSync('git', ['-C', repo, '-c', 'user.name=t', '-c', 'user.email=t@example.com', 'commit', '-q', '--allow-empty', '-m', 'x'])
  const wt = join(repo, '.gapkit', 'wt')
  execFileSync('git', ['-C', repo, 'worktree', 'add', '-q', wt])
  assert.equal(bash(wt, 'git push')?.permissionDecision, 'deny')
})

test('a repo path with spaces still finds the run', () => {
  assert.equal(bash(fixture('active', 'gapkit gate '), 'git push')?.permissionDecision, 'deny')
})

test('a done run next to an armed run for the same session still arms the hook', () => {
  const repo = fixture()
  const old = join(repo, '.gapkit', 'runs', '2026-12-01-a')
  mkdirSync(old, { recursive: true })
  writeFileSync(join(old, 'state.md'), 'Session: sess\nStatus: done\n')
  assert.equal(bash(repo, 'git push')?.permissionDecision, 'deny')
})
