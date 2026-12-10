import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execFile, execFileSync } from 'node:child_process'
import { copyFileSync, mkdtempSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { delimiter, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const HOOK = fileURLToPath(new URL('../hooks/gate-check.sh', import.meta.url))

// A repo with one lead run for session "sess". `status` is the run's Status line.
function fixture(status = 'active', prefix = 'gapkit-gate-') {
  const repo = mkdtempSync(join(tmpdir(), prefix))
  execFileSync('git', ['init', '-q', repo])
  addRun(repo, '2026-12-07-x', `# State: 2026-12-07-x\n\nSession: sess\nStatus: ${status}\nPhase: workflow\n`)
  return repo
}

function addRun(repo, slug, state) {
  const run = join(repo, '.gapkit', 'runs', slug)
  mkdirSync(run, { recursive: true })
  writeFileSync(join(run, 'state.md'), state)
}

// Runs the hook through bash, as hooks.json does.
const invocation = (input, env) => [
  JSON.stringify({ hook_event_name: 'PreToolUse', tool_use_id: 't1', ...input }),
  { ...process.env, CLAUDE_PLUGIN_ROOT: '/plugin', ...env },
]
const parse = (out) => (out === '' ? null : JSON.parse(out).hookSpecificOutput)

function hook(input, extraEnv, script = HOOK) {
  const [json, env] = invocation(input, extraEnv)
  return parse(execFileSync('bash', [script], { input: json, env, timeout: 5000 }).toString())
}

const subagent = { session_id: 'sess', agent_id: 'a1', agent_type: 'gapkit:implementer' }
const bash = (repo, command, who = subagent) => hook({ ...who, cwd: repo, tool_name: 'Bash', tool_input: { command } })
const powershell = (repo, command, who = subagent) => hook({ ...who, cwd: repo, tool_name: 'PowerShell', tool_input: { command } })
const mcp = (repo, tool_name, who = subagent) => hook({ ...who, cwd: repo, tool_name, tool_input: { text: 'hi' } })

// Asserts one decision for a subagent's commands. They run at the same time:
// process starts are slow on Windows, and CI caps each test at 10 seconds.
async function assertEach(expected, commands, tool_name = 'Bash') {
  const repo = fixture()
  const decisions = await Promise.all(commands.map((command) => new Promise((resolve, reject) => {
    const [json, env] = invocation({ ...subagent, cwd: repo, tool_name, tool_input: { command, description: 'x' } })
    execFile('bash', [HOOK], { env }, (error, out) => (error ? reject(error) : resolve([command, parse(out)?.permissionDecision ?? 'pass'])))
      .stdin.end(json)
  })))
  assert.deepEqual(decisions, commands.map((command) => [command, expected]))
}
const assertDenied = (commands, tool) => assertEach('deny', commands, tool)
const assertPasses = (commands, tool) => assertEach('pass', commands, tool)

test('a subagent is denied an outgoing command and told to report a class A blocker', () => {
  const out = bash(fixture(), 'git push -u origin gapkit/x')
  assert.equal(out.hookEventName, 'PreToolUse')
  assert.equal(out.permissionDecision, 'deny')
  assert.match(out.permissionDecisionReason, /git push -u origin gapkit\/x/)
  assert.match(out.permissionDecisionReason, /2026-12-07-x/)
  assert.match(out.permissionDecisionReason, /class A blocker/)
  assert.match(out.permissionDecisionReason, /\/plugin\/shared\/blockers\.md/)
})

test('a subagent keeps read-only commands', () => assertPasses([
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
]))

test('a subagent is denied outgoing commands in their usual shapes', () => assertDenied([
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
]))

test('a quoted word still counts, whole quoted strings do not', async () => {
  await assertDenied([
    'git "push" origin HEAD',
    "git 'push'",
    '"git" push',
    'git -C "my dir" push',
    'git -C "${DIR}" push',
    `echo "don't"; git push && echo 'all done'`,
    "# Don't force it\ngit push && echo 'all done'",
    'git commit -m "say \\"hi"; git push origin "main"',
  ])
  await assertPasses([
    'git commit -m "fix; git push later"',
    'git commit -m "docs\n\ngit push is held\ngh is an allowlist"',
    'echo "a|b" | grep b',
    "git log --format='%h|%s' --grep push",
    'grep -rn push\\|gh src',
  ])
})

test('a word split by quotes, escapes or a line continuation still counts', async () => {
  await assertDenied([
    "git pu''sh origin HEAD",
    'git pu\\sh',
    'git p"us"h',
    'git p\\\nu\\\n\\\nsh',
    "g''h pr create",
    '"g"h pr create',
    "git send-pa''ck origin HEAD",
    'git send-\\\npack origin HEAD',
  ])
  await assertDenied(['git pu`sh', 'git send`-pack origin'], 'PowerShell')
})

test('a long command is checked in time, whatever it repeats', () => {
  const repo = fixture()
  for (const text of [`it's a "line" with \\ and more words\n`, "p'u's'", "'", '\n', '* '])
    assert.equal(bash(repo, `p${text.repeat(5000)}`), null, text)
})

test('an apostrophe in a heredoc or a comment does not hide the next command', async () => {
  const after = (body, next) => `cat > b.md <<'EOF'\n${body}\nEOF\n${next}`
  const create = "gh pr create --title 'fix: gate limits' --body-file b.md"
  await assertDenied([
    after("It doesn't (and can't) hold.", create),
    after("It doesn't hold (it can't).", create),
    after("Fixes `gates.md`'s limits.", create),
    after("The agents' runs stay held.", create),
    after("**Doesn't** hold", create),
    after("It doesn't (and can't) hold.", "git push origin HEAD && gh pr create --title 'fix: x' --body-file b.md"),
    "cat <<-EOF >b.md\n\tthe agents' (runs)\n\tEOF\ngit push origin 'a b'",
    "echo $((1 << 2))\n# the agents' branch\ngit push origin 'main'",
    "# the agents' branch\ngit push\n# the runs' end",
    "printf $'it\\'s' && git push && echo it\\'s",
    'bash <<EOF\ngit push\nEOF',
  ])
  await assertPasses([
    after("It doesn't (and can't) hold.", "git status && echo 'all done'"),
    "cat <<-EOF >b.md\n\tit's\n\tEOF\necho 'later; git push'",
    "echo $((1 << 2))\necho 'later; git push'",
    "git commit -m \"$(cat <<'EOF'\nfix: hold \"x\"\n\ngit push isn't run\n`gh pr create` is held\nEOF\n)\"",
  ])
})

test('a command that cannot be parsed is held when any part of it looks outgoing', async () => {
  await assertDenied([
    "echo 'unclosed; git \"push\" origin",
    'echo "unclosed\ngh pr create --title x',
    "cat <<EOF\nit's open\ngit push",
    'git push origin $(unclosed',
    'bash <<EOF\ngit "push"',
  ])
  await assertPasses(["echo 'unclosed; git status; gh pr view 1"])
})

test('outgoing commands inside command substitutions are held', async () => {
  await assertDenied([
    'git -C $(git rev-parse --show-toplevel) push -u origin HEAD',
    'git -C `pwd` push',
    'gh api repos/$(gh repo view --json nameWithOwner -q .nameWithOwner)/issues -f title=hi',
    'url="$(gh pr create --title x --body y)"',
    'OUT="$(git push 2>&1)"',
    'echo "a `git push` b"',
    'case $x in (a) git push;; esac',
  ])
  await assertPasses([
    'gh pr view "$(git branch --show-current)" --json url',
    'echo "a \\`git push\\` b" \'$(git push)\'',
  ])
})

test('a brace block holds its commands with or without a space before the brace', async () => {
  await assertDenied([
    'f(){ git push; }; f',
    'function f(){ git push origin HEAD; }',
    'f(){\n  git push\n}\nf',
    'gh api repos/{owner}/{repo}/issues -f title=hi',
    'git -C ${dir} push origin {a,b}',
  ])
  await assertPasses([
    'f(){ git status; }; f',
    'git show stash@{0} HEAD@{1} {push,b}.txt',
  ])
  await assertDenied([
    'if ($?){ git push }',
    'if ($LASTEXITCODE -eq 0){git push}',
    'try{ git push }catch{}',
    'if ($a) { x }else{ git push }',
    'foreach($r in $x){ git push $r }',
    '1..3 | ForEach-Object{ git push }',
    '%{ git push }',
    'gh api repos/{owner}/{repo}/issues -f title=hi',
    'git -C ${dir} push',
    'git -C ${env:ProgramFiles(x86)} push',
    '$h = @{a=1}; git push',
  ], 'PowerShell')
  await assertPasses([
    'if ($?){ git status }',
    'git show stash@{0} HEAD@{1}',
    '$h = @{a=1; push=2}',
  ], 'PowerShell')
})

test('a heredoc body is text only when a plain cat or tee reads it and nothing else does', async () => {
  const body = 'Run `gh auth login` first.\nThe gate (gh included) holds.\ngit push\nEOF\n'
  await assertPasses([
    `cat > n.md <<'EOF'\n${body}`,
    `cat <<"EOF" > n.md && git status | head\n${body}`,
    `tee n.md <<'EOF'\n${body}`,
    `cat > n.md <<'EOF' || true\n${body}`,
    `git commit -m "$(cat <<'EOF'\n${body})"`,
  ])
  await assertDenied([
    `cat > n.md <<EOF\n${body}`,
    `cat <<EOF <<'EOF'\n$(git push)\nEOF\nEOF`,
    `bash <<'EOF'\n${body}`,
    `cat <<'EOF' | bash\n${body}`,
    `cat <<'EOF' |\n${body}bash`,
    `cat <<'EOF' \\\n | bash\n${body}`,
    `OUT="$(cat <<EOF | bash\n${body})"`,
    `OUT="$(cat <<'EOF' | bash\n${body})"`,
    `tee >(bash) <<'EOF'\n${body}`,
    `cat <<'EOF' > >(bash)\n${body}`,
    `bash <(cat <<'EOF'\n${body})`,
    `{ cat <<'EOF'\n${body}} | bash`,
    `for i in 1; do\ncat <<'EOF'\n${body}done | bash`,
    `f(){\ncat <<'EOF'\n${body}}\nf | bash`,
  ])
})

test('the hook files are checked out with LF line endings', () => {
  const root = fileURLToPath(new URL('..', import.meta.url))
  for (const file of ['hooks/gate-check.sh', 'hooks/context-check.sh', 'hooks/first-outgoing.awk'])
    assert.match(execFileSync('git', ['-C', root, 'check-attr', 'eol', '--', file]).toString(), /eol: lf/)
})

test('git and gh are found by path, as .exe, and behind wrappers and shell keywords', async () => {
  await assertDenied([
    'git.exe push origin HEAD',
    'gh.exe pr create --title x',
    '/usr/bin/git push',
    '"C:\\Program Files\\Git\\cmd\\git.exe" push',
    'timeout 60 git push',
    'timeout -k 5 60s git push',
    'nice git push',
    'nice -n 10 git push',
    'echo origin | xargs git push',
    'echo origin | xargs -n1 -I % git push %',
    'if true; then git push; fi',
    'if false; then ls; else git push; fi',
    'for r in origin; do git push $r; done',
    '! git push',
    'if ! git push; then echo failed; fi',
    'f() { git push; }',
    'git \\\n  push origin HEAD',
    'git -C ${DIR} push',
    'git push>/dev/null',
    '>/dev/null 2>&1 git push',
    'git -C /Users/x/My\\ Repo push origin HEAD',
    '/c/Program\\ Files/Git/cmd/git.exe push',
    'git --git-dir=/a\\ b/.git push',
    'git "${OPTS[@]}" push',
    'git lfs push origin main',
    'git send-pack origin HEAD',
    "bash <<'EOF'\ngit send-pack origin HEAD\nEOF",
    'sudo -E -u bob git push',
    'gtimeout 60 git push',
    'eval git push',
    'stdbuf -oL git push',
    'setsid git push',
    'cmd /c git push',
    'git subtree push --prefix=docs origin gh-pages',
  ])
  await assertPasses([
    'git stash push -m wip',
    'git --no-pager log --grep push',
    'git subtree pull --prefix=docs origin gh-pages',
    'timeout 60 git status # before the push',
    'if git diff --quiet; then echo nothing to push; fi',
    'npm run push-docs --dry-run',
    'ls .github/workflows/push.yml',
    'command -v gh git',
    'which gh && gh --version',
  ])
})

test('gh passes only its read and local subcommands', async () => {
  await assertDenied([
    'gh pr new --title x',
    'gh issue new --title x',
    'gh pr -R o/r create --title x',
    'gh pr update-branch 1',
    'gh pr lock 1',
    'gh issue develop 1',
    'gh release delete-asset v1 a.zip',
    'gh repo sync',
    'gh repo deploy-key add key.pub',
    'gh workflow enable ci.yml',
    'gh run delete 1',
    'gh cache delete 1',
    'gh label clone o/r',
    'gh project item-add 1 --owner o --url u',
    'gh some-extension view',
    'gh some-alias',
    // Local, but it changes the account every other session posts as.
    'gh auth switch --user u',
  ])
  await assertDenied([
    // A value that looks like a read subcommand, or like a help flag.
    'gh pr --title view create --body x',
    'gh pr create --title x --body --help',
    'gh pr create --title x -h',
  ])
  await assertPasses([
    'gh pr -R o/r view 1',
    'gh pr --repo=o/r view 1',
    'gh pr checks 1',
    'gh pr checkout 1',
    'gh run view 1 --log-failed',
    'gh run watch 1',
    'gh auth status',
    'GH_TOKEN=$(gh auth token --user u) gh pr view 3',
    'gh search issues x',
    'gh issue list --repo o/r --label lesson --search "gate hook"',
    'gh status',
    'gh --version',
    'gh pr create --help',
    'gh pr --help',
    'gh 2>&1 | head',
    'gh pr ls',
    'gh issue ls',
    'gh repo ls o',
    'gh pr create -h',
    'gh repo deploy-key list',
    'gh repo autolink list',
  ])
})

test('gh api is held for writes only, wherever its flags stand', async () => {
  await assertDenied([
    'gh api repos/o/r/issues -ftitle=hi',
    'gh api repos/o/r/issues -Ftitle=hi',
    'gh api repos/{owner}/{repo}/issues -f title=hi',
    'gh api repos/o/r/issues -XPOST',
    'gh api repos/o/r/issues --input body.json',
    'gh api -X GET repos/o/r/issues -X POST',
    'gh api --paginate graphql -f query="mutation { a }"',
    'gh api -q graphql -X POST repos/o/r/issues',
  ])
  await assertPasses([
    'gh api --paginate graphql -f query="query { a }"',
    'gh api graphql -H "X-A: b" -f query="query { a }"',
  ])
})

test('PowerShell commands are held like Bash commands', async () => {
  const repo = fixture()
  assert.equal(powershell(repo, 'git push origin HEAD')?.permissionDecision, 'deny')
  assert.equal(powershell(repo, 'git push origin HEAD', { session_id: 'sess' })?.permissionDecision, 'ask')
  await assertDenied([
    'gh pr create --title x --body y',
    '& "C:\\Program Files\\Git\\cmd\\git.exe" push',
    'if ($?) {git push}',
    '$out = git push 2>&1',
    'git `\n  push origin HEAD',
    'cd C:\\src\\\ngit push',
    "git commit -m @'\nfix: don't push\n'@; git push origin 'main'",
  ], 'PowerShell')
  await assertPasses([
    'git status; Get-ChildItem .github',
    "git commit -m @'\nfix: don't\n\ngit push later\n'@",
  ], 'PowerShell')
})

test('hooks.json sends Bash, PowerShell and MCP calls to the gate and lets them through when the hook cannot run', () => {
  const { hooks } = JSON.parse(readFileSync(new URL('../hooks/hooks.json', import.meta.url), 'utf8'))
  const gate = hooks.PreToolUse.find((entry) => entry.hooks.some((h) => h.command.includes('gate-check.sh')))
  const matcher = new RegExp(`^(?:${gate.matcher})$`)
  for (const tool of ['Bash', 'PowerShell', 'mcp__x__send_message']) assert.match(tool, matcher)
  assert.doesNotMatch('Read', matcher)
  for (const h of gate.hooks) assert.equal(h.onFailure, 'continue')
})

test('a call that cannot be outgoing starts no process besides the one that reads stdin', () => {
  const repo = fixture()
  const bin = mkdtempSync(join(tmpdir(), 'gapkit-gate-bin-'))
  const log = join(bin, 'log')
  const path = process.env.PATH
  // As bash spells it: on Windows the stubs can't search Node's `C:\...;...`.
  const realPath = execFileSync('bash', ['-c', 'printf %s "$PATH"']).toString()
  for (const tool of ['cat', 'git', 'sed', 'awk', 'grep', 'tr', 'cut', 'head', 'dirname', 'basename'])
    writeFileSync(join(bin, tool), `#!/bin/sh\necho ${tool} >> "$STUB_LOG"\nPATH=$REAL_PATH exec ${tool} "$@"\n`, { mode: 0o755 })
  const started = (tool_name, command) => {
    writeFileSync(log, '')
    hook({ ...subagent, cwd: repo, tool_name, tool_input: { command } },
      { PATH: `${bin}${delimiter}${path}`, REAL_PATH: realPath, STUB_LOG: log })
    return readFileSync(log, 'utf8').split('\n').filter(Boolean)
  }
  for (const tool of ['Read', 'Bash', 'PowerShell'])
    assert.deepEqual(started(tool, 'npm test'), ['cat'], tool)
  assert.ok(started('Bash', 'git push').includes('git'))
})

test('the hook finds its scanner when its own path ends in a backslash separator', () => {
  const root = mkdtempSync(join(tmpdir(), 'gapkit-gate-hooks-'))
  mkdirSync(join(root, 'hooks'))
  copyFileSync(fileURLToPath(new URL('../hooks/first-outgoing.awk', import.meta.url)), join(root, 'hooks', 'first-outgoing.awk'))
  // Outside Windows this is a file named `hooks\gate-check.sh` next to the folder.
  const script = `${root}/hooks\\gate-check.sh`
  copyFileSync(HOOK, script)
  const input = (command) => ({ ...subagent, cwd: fixture(), tool_name: 'Bash', tool_input: { command } })
  assert.equal(hook(input('gh pr view 3'), {}, script), null)
  assert.match(hook(input('git push'), {}, script).permissionDecisionReason, /\(git push\)/)
})

test('a command is held when the check itself fails', () => {
  const bin = mkdtempSync(join(tmpdir(), 'gapkit-gate-bin-'))
  writeFileSync(join(bin, 'awk'), '#!/bin/sh\nexit 2\n', { mode: 0o755 })
  const out = hook({ ...subagent, cwd: fixture(), tool_name: 'Bash', tool_input: { command: 'gh pr view 1' } },
    { PATH: `${bin}${delimiter}${process.env.PATH}` })
  assert.equal(out?.permissionDecision, 'deny')
})

test('the denial stays valid JSON when the plugin root and the command hold quotes and backslashes', () => {
  const out = hook({ ...subagent, cwd: fixture(), tool_name: 'Bash', tool_input: { command: 'gh pr comment 1 --body x\\y && git push "origin" \'main\'' } },
    { CLAUDE_PLUGIN_ROOT: 'C:\\Users\\some "one"\\.claude\\plugins\\gapkit' })
  assert.equal(out.permissionDecision, 'deny')
  assert.match(out.permissionDecisionReason, /C:\\Users\\some "one"\\\.claude/)
})

test('a reason cut at its length limit stays valid UTF-8', () => {
  for (const pad of ['', 'x']) {
    const out = bash(fixture(), `git push origin ${pad}${'é'.repeat(200)}`)
    assert.match(out.permissionDecisionReason, /é\)/)
    assert.doesNotMatch(out.permissionDecisionReason, /\uFFFD/)
  }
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
  const repo = fixture('pr-open')
  assert.equal(bash(repo, 'gh pr comment 1 --body x')?.permissionDecision, 'deny')
  assert.equal(bash(repo, 'gh pr comment 1 --body x', { session_id: 'sess' })?.permissionDecision, 'ask')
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

test('a subagent of another session is denied only while the repo has an active run', () => {
  const other = { session_id: 'workflow-agent', agent_id: 'a2' }
  assert.equal(bash(fixture(), 'git push', other)?.permissionDecision, 'deny')
  const waiting = fixture('pr-open')
  assert.equal(bash(waiting, 'git push', other), null)
  addRun(waiting, '2026-12-08-y', 'Session: lead\nStatus: active\n')
  assert.match(bash(waiting, 'git push', other)?.permissionDecisionReason, /2026-12-08-y/)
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
  addRun(repo, '2026-12-01-a', 'Session: sess\nStatus: done\n')
  assert.equal(bash(repo, 'git push')?.permissionDecision, 'deny')
  assert.equal(bash(repo, 'git push', { session_id: 'sess' })?.permissionDecision, 'ask')
})
