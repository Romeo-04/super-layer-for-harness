// What the page says about one tool call, and what it reads in a progress file.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { test } from 'node:test';
import { describe } from '../read/action.mjs';
import { issueIn, parsePlan, planInCommand } from '../read/plan.mjs';
import { parseNumbers, parseStatus } from '../read/project.mjs';
import { clip, firstWords, plain, tidy } from '../read/text.mjs';

const windows = { skip: process.platform !== 'win32' && 'drive letters exist only on Windows' };

test('one file has one name, however its path is written', windows, () => {
  for (const p of ['c:\\work\\ferry\\a.ts', '/c/work/ferry/a.ts', 'C:/work/ferry/a.ts']) assert.equal(describe('Edit', { file_path: p }).target, 'C:/work/ferry/a.ts');
});

test('Markdown becomes plain sentences', () => {
  assert.equal(plain('## Result\n\n**All** `212` tests *pass*. See [the run](https://x.test/a_(b)) and ![a chart](c.png "Chart").\n\n- The lock works\n- Is it slow?\n\n| a | b |\n|---|---|\n| 1 | 2 |\n\n---\n```js\nconst a = 1\n```\nDone.').replace(/\s+/g, ' '), 'Result. All 212 tests pass. See the run and a chart. The lock works. Is it slow? Done.');
  for (const same of ['Fix #42 in snake_case_name', '2 * 3 * 4 = 24', 'Use [x] for done', '-1 is less than 0']) assert.equal(plain(same), same);
  assert.equal(plain('Look:\n```\nhalf a block'), 'Look:');
});

test('a long text is cut between two words, and gives a short name', () => {
  assert.equal(clip('one two three four', 12), 'one two…');
  assert.equal(clip('x'.repeat(50), 10), `${'x'.repeat(9)}…`);
  assert.equal(firstWords('Fix the seat lock. Then write a test, and so on.'), 'Fix the seat lock');
  assert.equal(firstWords('Hi. Can you fix the seat lock? Thanks.'), 'Hi. Can you fix the seat lock?');
  assert.ok(firstWords('word '.repeat(60)).length <= 70);
  assert.equal(firstWords(undefined), undefined);
});

test('a command shows its description, or else only the name of the program', () => {
  assert.deepEqual(describe('Bash', { command: 'curl -H "Authorization: Bearer abc123" https://x.test', description: 'Ask the server for its version' }), { kind: 'run', label: 'Ask the server for its version', tool: 'Bash' });
  assert.equal(describe('Bash', { command: 'cd "C:/my work" && TOKEN=abc123 /usr/bin/curl -u me:abc123 https://x.test' }).label, 'Running curl');
  assert.equal(describe('Bash', { command: '"$SECRET" --run' }).label, 'Running a command');
});

test('a check is a command that runs one, not a command that mentions one', () => {
  for (const command of [
    'npm test', 'npm test -- seats', 'cd app && npx vitest run', 'node --test "test/*.mjs"', 'timeout 60 npm run build', 'python -m pytest -q', 'git status; npx tsc --noEmit',
    'CI=1 npm run test:unit', 'pnpm --filter web test', 'go test -v ./...', 'npx next build', '.venv/Scripts/python.exe -m pytest', 'python -I tests/run.py', 'node "C:/my kit/tools/ui-check.mjs" http://localhost',
    'for f in a b; do node --test test/$f.mjs & done; wait', "cat > a.txt <<'EOF'\nIt isn't ready\nEOF\nnpm test",
  ]) assert.equal(describe('Bash', { command }).kind, 'check', command);
  for (const command of [
    'grep -rn "npm test" docs', 'grep -E "jest|vitest" package.json', 'cat test/a.mjs', 'test -f a && rm a', 'Test-Path C:/work/a', 'git commit -m "add a test"', 'git commit -m "Lock the seat\n\nnpm test passes"',
    'npm install jest', 'npx playwright install', 'node build/server.js', "p='ui-check.mjs'", "cat > a.txt <<'EOF'\ncheck the seats\nnpm test\nEOF", 'npm run dev',
  ]) assert.equal(describe('Bash', { command }).kind, 'run', command);
});

test('tools of a server name the server, and reading is told apart from doing', () => {
  assert.deepEqual(describe('mcp__claude_ai_Google_Drive__search_files', {}), { kind: 'read', label: 'Google Drive: search files', tool: 'mcp__claude_ai_Google_Drive__search_files', server: 'Google Drive' });
  assert.equal(describe('mcp__plugin_playwright_playwright__browser_take_screenshot', {}).label, 'Taking a screenshot');
  assert.equal(describe('mcp__plugin_playwright_playwright__browser_click', {}).server, 'playwright');
  assert.equal(describe('mcp__linear__create_issue', {}).kind, 'run');
  assert.equal(describe('ATool', {}).label, 'Using ATool');
});

test('its own progress file is its plan, not a file it works on', () => {
  assert.deepEqual(describe('Edit', { file_path: 'C:\\work\\.progress\\ferry.md' }), { kind: 'guide', label: 'Updating its plan', tool: 'Edit' });
  assert.equal(describe('Read', { file_path: '/work/.superpowers/sdd/ferry/progress.md' }).label, 'Reading its plan');
  assert.equal(describe('Edit', { file_path: '/work/docs/progress.md' }).kind, 'change');
});

test('a progress file with checkboxes gives the goal, the issue, the steps and the log', () => {
  const p = parsePlan('# Seats\n\nGoal: Nobody **loses** a seat.\nIssue: #42 Two people hold one seat\nNow: Locking\n\n## Plan\n- [x] Read `lock.ts`\n  - [x] and its test\n- [>] Lock the seat\n- [!] Ask for a review\n- [ ] Ship it\n\n## Checks\n- [ ] not a step\n\n## Log\n- 2026-03-01: Three places book a seat\n');
  assert.deepEqual(p.steps.map((s) => [s.state, s.text]), [['done', 'Read lock.ts'], ['now', 'Lock the seat'], ['blocked', 'Ask for a review'], ['todo', 'Ship it']]);
  assert.deepEqual([p.title, p.goal, p.issue, p.log], ['Seats', 'Nobody loses a seat.', { number: '42', title: 'Two people hold one seat' }, ['2026-03-01: Three places book a seat']]);
});

test('a key in a progress file is hidden, wherever it stands', () => {
  const key = `ghp_${'a1B2'.repeat(9)}`;
  const { steps: [step], ...plan } = parsePlan(`# Move ${key}\nGoal: Replace ${key}\nIssue: #42 Replace ${key}\n\n## Plan\n- [>] Delete ${key}\n\n## Log\n- Found ${key}\n`);
  assert.deepEqual([plan.title, plan.goal, plan.issue.title, step.text, plan.log[0]], ['Move (hidden)', 'Replace (hidden)', 'Replace (hidden)', 'Delete (hidden)', 'Found (hidden)']);
});

test('the template of the kit is a plan with every kind of step', () => {
  const p = parsePlan(readFileSync(new URL('../../../templates/progress.md', import.meta.url), 'utf8').split(/^---$/m)[1].replace('{N}', '42'));
  assert.deepEqual([p.steps.map((s) => s.state), p.issue.number, p.log.length, !!p.title, !!p.goal], [['done', 'now', 'blocked', 'todo'], '42', 1, true, true]);
});

test('without a mark, the current step is the first one that is not done', () => {
  assert.deepEqual(parsePlan('- [x] a\n- [ ] b\n- [ ] c').steps.map((s) => s.state), ['done', 'now', 'todo']);
  assert.deepEqual(parsePlan('- [ ] a\n- [ ] b').steps.map((s) => s.state), ['todo', 'todo']);
  assert.deepEqual(parsePlan('- [x] a\n- [x] b').steps.map((s) => s.state), ['done', 'done']);
});

test('a ledger takes its steps from the plan it names, and a ruling does not finish a task', () => {
  const plan = '**Goal:** Accounts\n\n### Task 1: Add the table\n\ntext\n\n### Task 2: Add the form\n\n### Task 3: Ship\n';
  const p = parsePlan('# SDD ledger — plan: docs/plans/accounts.md\nTask 1: complete (commits a..b, review clean)\nTask 2: Ruling: call it done when the form works\n', plan);
  assert.deepEqual(p.steps.map((s) => [s.state, s.text]), [['done', 'Add the table'], ['now', 'Add the form'], ['todo', 'Ship']]);
  assert.equal(p.goal, 'Accounts');
});

test('a progress file in free text shows its first list', () => {
  const p = parsePlan('# Handover\n\nSome text.\n\n## Done\n- The login works\n- The logo is in\n\n## Next\n- Test on a phone\n');
  assert.deepEqual([p.steps, p.notes], [[], [{ title: 'Done', items: ['The login works', 'The logo is in'] }]]);
});

test('an issue is a number, a number with a title, or an address', () => {
  assert.deepEqual(issueIn('42'), { number: '42', title: undefined });
  assert.deepEqual(issueIn('#42: Two people hold one seat'), { number: '42', title: 'Two people hold one seat' });
  assert.equal(issueIn('https://example.test/o/r/issues/42').number, '42');
  assert.deepEqual(['(#42) Two people', '#42 (Two people)', '#42 (Two) people'].map((s) => issueIn(s).title), ['Two people', 'Two people', '(Two) people']);
  assert.equal(issueIn('none yet'), undefined);
});

test('a progress file that is kept through the shell is found, and reading it is not writing it', windows, () => {
  const found = (command, cwd = 'C:/work') => { const f = planInCommand(command, cwd); return f && [f.path, f.how > 1]; };
  assert.deepEqual(found("cat > .progress/seats.md <<'EOF'\n- [x] a\nEOF"), [tidy('C:/work/.progress/seats.md'), true]);
  assert.deepEqual(found("cd /d/other && sed -i 's/a/b/' .progress/seats.md"), ['D:/other/.progress/seats.md', true]);
  assert.deepEqual(found('cat C:/work/.progress/seats.md 2>/dev/null'), ['C:/work/.progress/seats.md', false]);
  assert.deepEqual(found('head ~/kit/.progress/seats.md'), [tidy(`${homedir()}/kit/.progress/seats.md`), false]);
  assert.deepEqual(found('npm test && echo "Task 2: complete" >> .superpowers/sdd/seats/progress.md'), [tidy('C:/work/.superpowers/sdd/seats/progress.md'), true]);
  assert.deepEqual([`sed -E -i 's/a/b/'`, `perl -pi -e 's/a/b/'`, `sed -n '1,9p'`].map((c) => found(`${c} .progress/seats.md`)[1]), [true, true, false]);
  assert.deepEqual(found("cd web && sed -i 's/a/b/' progress.md"), [tidy('C:/work/web/progress.md'), true]);
  assert.deepEqual(found('cat >> "C:/Users/Jane Doe/ferry/.progress/seats.md" <<EOF\n- [x] a\nEOF'), ['C:/Users/Jane Doe/ferry/.progress/seats.md', true]);
  assert.deepEqual(['ls .progress', 'cat my-progress.md', 'npm run progress'].map((c) => found(c)), [undefined, undefined, undefined]);
});

test('git names new files, moved files and changed lines', () => {
  assert.deepEqual(parseStatus(' M a.ts\n?? new/\nR  old.ts -> moved.ts\n?? "with space.ts"\n'), [{ path: 'a.ts', isNew: false }, { path: 'new/', isNew: true }, { path: 'moved.ts', isNew: false }, { path: 'with space.ts', isNew: true }]);
  assert.deepEqual(parseNumbers('3\t1\ta.ts\n-\t-\tlogo.png\n').get('logo.png'), { added: 0, removed: 0 });
});
