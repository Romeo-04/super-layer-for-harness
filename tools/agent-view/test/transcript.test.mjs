// What is kept from a transcript, and that a long or half-written file reads the same as a short one.
import assert from 'node:assert/strict';
import { appendFileSync, writeFileSync } from 'node:fs';
import { test } from 'node:test';
import { follower, plansOf } from '../read/transcript.mjs';
import { NOW, at, call, lines, madeUpHome, result, says, user } from './made-up.mjs';

const made = madeUpHome([]); let n = 0;
test.after(() => made.remove());
const fileWith = (records) => made.write(`${made.home}/t${++n}.jsonl`, typeof records === 'string' ? records : lines(records));
const read = (...records) => follower()(fileWith(records));
const ago = (spans) => spans.map((s) => s.map((t) => Math.round((NOW - t) / 1e3))); // stretches of work, in seconds ago
const edit = (removed, added, more) => ({ filePath: 'C:\\work\\ferry\\a.ts', structuredPatch: [{ oldStart: 1, oldLines: 1, newStart: 1, newLines: 1, lines: [' keep', ...removed.map((l) => `-${l}`), ...added.map((l) => `+${l}`), ' keep'] }], originalFile: 'x', ...more });

test('an action starts with the call and ends with its result', async () => {
  const f = await read(user(60, 'Fix the seats'), call(50, 'a', 'Bash', { command: 'npm test', description: 'Run the tests' }), result(40, 'a', {}, true), call(30, 'b', 'Read', { file_path: '/work/a.ts' }));
  assert.deepEqual(f.acts.map((a) => [a.label, a.ok, a.end - a.t]), [['Run the tests', false, 10e3], ['Reading', undefined, NaN]]);
  assert.deepEqual([[...f.open.keys()], f.checks, f.request, f.model, f.effort, f.context, f.branch], [['b'], { ok: 0, failed: 1, last: { label: 'Run the tests', ok: false } }, 'Fix the seats', 'claude-opus-5-6', 'high', 1000, 'fix/42-double-booking']);
});

test('the last change shows its lines in order, with a gap between two places', async () => {
  const two = edit(['old'], ['new']); two.structuredPatch.push({ lines: ['+more'] });
  const f = await read(call(9, 'a', 'Edit', { file_path: '/work/a.ts' }), result(8, 'a', two));
  assert.deepEqual(f.touch.lines, ['-old', '+new', '', '+more']);
  assert.deepEqual([...f.files.values()].map((x) => [x.edits, x.isNew]), [[1, undefined]]);
});

test('a new file is new, and an edit that failed is no edit', async () => {
  const f = await read(call(9, 'a', 'Write', { file_path: '/work/new.ts', content: 'one\ntwo\n' }), result(8, 'a', { type: 'create', content: 'one\ntwo\n', structuredPatch: [] }), call(7, 'b', 'Edit', { file_path: '/work/b.ts' }), result(6, 'b', undefined, true));
  assert.deepEqual([...f.files.values()].map((x) => [x.edits, x.isNew]), [[1, true], [0, undefined]]);
  assert.deepEqual(f.touch.lines, ['+one', '+two']);
});

test('secrets do not reach the page', async () => {
  const key = `sk-${'a1B2'.repeat(8)}`;
  const f = await read(call(9, 'a', 'Edit', { file_path: '/work/a.ts' }), result(8, 'a', edit([], [`const key = "${key}"`])));
  assert.deepEqual(f.touch.lines, ['+const key = "(hidden)"']);
  // Also a key that the end of a long line would cut in two, and a password inside an address.
  const wide = await read(call(9, 'a', 'Edit', { file_path: '/work/a.ts' }), result(8, 'a', edit([], [`${' '.repeat(190)}${key}`, `db: "postgres://ferry:${'swim'}ming@db.example/calendar"`])));
  assert.equal(wide.touch.lines[0], `+${' '.repeat(190)}(hidden)`);
  assert.equal(wide.touch.lines[1], '+db: "postgres://ferry:(hidden)@db.example/calendar"');
  for (const name of ['.env', '.env.local', 'credentials.json', 'server.pem']) {
    const g = await read(call(9, 'a', 'Write', { file_path: `/work/${name}` }), result(8, 'a', { type: 'create', content: 'PASSWORD=hello', structuredPatch: [] }));
    assert.deepEqual([g.touch.lines, g.touch.hidden], [[], true], name);
    assert.ok(!JSON.stringify([g.touch, g.acts]).includes('hello'));
  }
  // A person can paste a key too, and an agent can repeat it. Nothing that is kept for the page holds it.
  const told = await read(user(60, `Use **${key}** for the ferry page`), says(50, `I use \`${key}\` now.`), call(40, 'a', 'Grep', { pattern: key }), call(30, 'b', 'Bash', { command: 'node a.mjs', description: `Try ${key}` }), call(20, 'c', 'TodoWrite', { todos: [{ content: `Replace ${key}`, status: 'in_progress' }] }), call(10, 'd', 'AskUserQuestion', { questions: [{ question: `Is ${key} still right?`, options: [{ label: `Keep ${key}` }] }] }));
  assert.deepEqual([told.request, told.says.text, told.acts[0].label, told.acts[1].label, told.list.steps[0].text, told.acts[3].ask.questions[0]], ['Use (hidden) for the ferry page', 'I use (hidden) now.', 'Searching for "(hidden)"', 'Try (hidden)', 'Replace (hidden)', { question: 'Is (hidden) still right?', options: ['Keep (hidden)'] }]);
});

test('files that a shell command changed are files the agent changed', async () => {
  const f = await read(call(9, 'a', 'Bash', { command: 'node fix.mjs', description: 'Fix the names' }), result(8, 'a', { bashEditDiff: { files: [{ filePath: 'C:\\work\\ferry\\a.ts', hunks: [{ lines: ['-old', '+new'] }] }], changedFiles: ['C:\\work\\ferry\\a.ts', 'C:\\work\\ferry\\b.ts'], createdFiles: ['C:\\work\\ferry\\b.ts'] } }));
  assert.deepEqual([...f.files.values()].map((x) => [x.path.split('/').pop(), x.edits, x.isNew]), [['a.ts', 1, undefined], ['b.ts', 1, true]]);
  assert.deepEqual(f.touch.lines, ['-old', '+new']);
});

test('a background command runs until its message comes', async () => {
  const start = [call(90, 'a', 'Bash', { command: 'npm run build', description: 'Build' }), result(89, 'a', { backgroundTaskId: 'x' })];
  const f = await read(...start); assert.deepEqual([f.behind.size, f.open.size, f.acts[0].end], [1, 0, undefined]);
  const note = user(30, '<task-notification>\n<task-id>x</task-id>\n<tool-use-id>a</tool-use-id>\n<status>failed</status>\n</task-notification>', { origin: { kind: 'task-notification' } });
  const g = await read(...start, note); assert.deepEqual([g.behind.size, g.acts[0].ok, g.acts[0].end, g.checks.failed, g.request], [0, false, Date.parse(at(30)), 1, undefined]);
});

test('a question keeps its words and its options', async () => {
  const f = await read(call(5, 'a', 'AskUserQuestion', { questions: [{ question: 'Which ferry first?', options: [{ label: 'North', description: 'x' }, { label: 'South' }] }] }));
  assert.deepEqual(f.acts[0].ask.questions, [{ question: 'Which ferry first?', options: ['North', 'South'] }]);
});

test('the request is what the person wrote, not what the tools added', async () => {
  const f = await read(user(90, [{ type: 'text', text: '<system-reminder>rules</system-reminder>\nFix the seats' }, { type: 'text', text: '[Image: x.png]' }]), user(80, 'This session is being continued from a previous conversation', { isCompactSummary: true }), user(70, '<command-name>/compact</command-name><command-args></command-args>'), user(60, 'Added by a hook', { isMeta: true }));
  assert.equal(f.request, 'Fix the seats');
  assert.equal((await read(user(9, '<command-name>/review</command-name><command-args>the seat lock please</command-args>'))).request, '/review the seat lock please');
});

test('the permission mode is the one that the last message was sent with', async () => {
  const f = await read(user(90, 'Fix the seats', { permissionMode: 'default' }), user(50, 'Do not ask me each time', { permissionMode: 'acceptEdits' }), call(40, 'a', 'Read', { file_path: '/a' }), result(39, 'a'));
  assert.equal(f.mode, 'acceptEdits');
  assert.equal((await read(user(9, 'Hello'))).mode, undefined);
});

test('a turn ends when the agent stops or is stopped', async () => {
  const f = await read(user(100, 'One'), says(90, 'Done'), user(50, 'Two'), call(40, 'a', 'Read', { file_path: '/a' }), result(39, 'a'), user(38, '[Request interrupted by user]'), user(10, 'Three'));
  assert.deepEqual(f.spans.map(([a, b]) => (b - a) / 1e3), [10, 11, 0]);
});

test('an answer in two pieces ends the turn with its words, not with the thinking before them', async () => {
  const thinks = says(90, ''); thinks.message.content = [{ type: 'thinking', thinking: 'x' }];
  assert.ok(!(await read(user(100, 'One'), thinks)).over);
  const f = await read(user(100, 'One'), thinks, says(80, 'Done'));
  assert.deepEqual([f.over, f.spans.map(([a, b]) => (b - a) / 1e3)], ['answered', [20]]);
});

test('a word between two actions counts, although Claude Code files it under thinking. Other thinking stays out', async () => {
  const thinks = (s, thinking, more) => { const r = { ...says(s, '', 'tool_use'), ...more }; r.message.content = [{ type: 'thinking', thinking }]; return r; };
  const before = [user(100, 'One'), says(90, 'I read the seats first.'), user(80, 'Two')], after = call(40, 'a', 'Read', { file_path: '/a' });
  const f = await read(...before, thinks(60, 'Two people get the same seat. I **lock** it next.', { staysIfReplyIsCut: true }), after);
  assert.deepEqual([f.says, f.over], [{ t: Date.parse(at(60)), text: 'Two people get the same seat. I lock it next.' }, '']);
  assert.equal((await read(...before, thinks(60, 'Is the person right?'), after)).says.text, 'I read the seats first.');
});

test('the time until the person answers a question is a wait, not work', async () => {
  const f = await read(user(100, 'One'), call(90, 'q', 'AskUserQuestion', { questions: [{ question: 'Which port?', options: [] }] }), result(30, 'q'), says(20, 'Done'));
  assert.deepEqual(ago(f.spans), [[100, 90], [30, 20]]);
});

test('every message starts a stretch of work at once, but a command or a summary does not', async () => {
  const before = [user(100, 'One'), says(80, 'Done')], over = async (...more) => { const f = await read(...before, ...more); return [f.over, ago(f.spans)]; };
  assert.deepEqual(await over(user(50, 'Look at the refunds too', { isMeta: true, origin: { kind: 'coordinator' } })), ['', [[100, 80], [50, 50]]]);
  assert.deepEqual(await over(user(50, '<task-notification>\n<status>completed</status></task-notification>')), ['', [[100, 80], [50, 50]]]);
  assert.deepEqual(await over(user(50, '[Image #1]')), ['', [[100, 80], [50, 50]]]);
  assert.deepEqual(await over(user(50, '<system-reminder>x</system-reminder>Two')), ['', [[100, 80], [50, 50]]]);
  for (const quiet of [user(50, '<command-name>/exit</command-name>'), user(50, '<local-command-stdout>Bye</local-command-stdout>'), user(50, 'This session is being continued', { isCompactSummary: true })]) assert.deepEqual(await over(quiet), ['answered', [[100, 80]]]);
});

test('a step gets its times from the moment the agent wrote it down', async () => {
  const plan = (a, b) => ({ file_path: '/work/.progress/seats.md', content: `- [${a}] Read\n- [${b}] Lock\n` });
  const f = await read(call(90, 'a', 'Write', plan('>', ' ')), result(89, 'a'), call(50, 'b', 'Write', plan('x', '>')), result(49, 'b')), [steps] = f.steps.values();
  assert.deepEqual([...steps], [['read', { startedAt: Date.parse(at(90)), state: 'done', doneAt: Date.parse(at(50)) }], ['lock', { state: 'now', startedAt: Date.parse(at(50)) }]]);
  assert.equal(f.files.size, 0);
});

test('a step gets its times from a command too, also when the command cuts its name short', async () => {
  const file = '.progress/seats.md', run = (ago, id, command, failed) => [call(ago, id, 'Bash', { command }), result(ago - 1, id, {}, failed)];
  const first = run(90, 'a', `cat > ${file} <<'EOF'\n## Plan\n- [>] Read src/seats.ts\n- [ ] Don't lose a seat\n- [ ] Don't sell one twice\n- [ ] Show it (on a phone)\nEOF`);
  const f = await read(...first, ...run(70, 'b', `sed -i 's/- \\[>\\] Read/- [x] Read/; s/- \\[ \\] Don.t lose/- [>] Don'"'"'t lose/' ${file}`),
    ...run(50, 'c', `python fix.py ${file} --write "- [>] Don't lose a seat\\n- [ ] Don't sell" "- [x] Don't lose a seat\\n- [>] Don't sell"`, true), // it failed, so nothing changed
    ...run(40, 'd', `sed -i "s/- \\[>\\] Don/- [x] Don/" ${file}`),
    ...run(20, 'e', `python -c "p = '${file}'; s = open(p).read(); open(p, 'w').write(s.replace('- [ ] Show it', '- [!] Show it'))"`)), [steps] = f.steps.values(), ago = (t) => t && Math.round((Date.parse(at(0)) - t) / 1e3);
  assert.deepEqual([...steps].map(([name, s]) => [name, s.state, ago(s.startedAt), ago(s.doneAt)]), [['read src/seats.ts', 'done', 90, 70], ["don't lose a seat", 'done', 70, 40], ["don't sell one twice", 'todo', undefined, undefined], ['show it (on a phone)', 'blocked', 20, undefined]]);
});

test('a progress file it wrote stands before one that a script names, and before one it only read', async () => {
  const run = (ago, id, command) => [call(ago, id, 'Bash', { command }), result(ago - 1, id, {})], tool = (ago, id, name, input) => [call(ago, id, name, input), result(ago - 1, id, {})];
  const f = await read(...run(90, 'a', 'cat /work/.progress/read.md'), ...run(80, 'b', "cat > /work/.progress/own.md <<'EOF'\n- [>] Read\nEOF"), ...run(70, 'c', `python -c "s = open('/work/.progress/other.md').read(); open('/work/all.txt', 'w').write(s)"`),
    ...tool(60, 'd', 'Read', { file_path: '/work/.progress/late.md' }), ...tool(50, 'e', 'Write', { file_path: '/work/progress.md', content: 'x' }), ...run(40, 'f', "sed -i 's/a/b/; s/c/d/' /work/a.ts && cat /work/.progress/seen.md")), names = (least) => plansOf(f, least).map((p) => p.split('/').pop());
  assert.deepEqual(names(2), ['own.md', 'progress.md', 'seen.md', 'other.md']);
  assert.deepEqual(names(1).slice(4), ['late.md', 'read.md']);
});

test('a ledger that is kept with echo gives the times of its tasks', async () => {
  const add = (ago, id, words) => [call(ago, id, 'Bash', { command: `npm test && echo "${words}" >> .superpowers/sdd/seats/progress.md` }), result(ago - 1, id, {})];
  const f = await read(...add(60, 'a', 'Task 1: complete (4 tests pass)'), ...add(20, 'b', "Task 2: complete (it's fast)")), [steps] = f.steps.values();
  assert.deepEqual([...steps], [['task 1', { state: 'done', doneAt: Date.parse(at(60)) }], ['task 2', { state: 'done', doneAt: Date.parse(at(20)) }]]);
});

test('a to-do list that is kept with a tool is a plan too', async () => {
  const todo = (...states) => ({ items: states.map((status, i) => ({ content: `Step ${i + 1}`, status })) });
  const f = await read(call(90, 'a', 'TodoWrite', { todos: todo('in_progress', 'pending', 'pending').items }), call(60, 'b', 'mcp__ccd_turn__update_plan', todo('completed', 'in_progress', 'pending')), call(30, 'c', 'mcp__ccd_turn__update_plan', { advance: true }));
  assert.deepEqual(f.list.steps.map((s) => [s.state, s.startedAt && Math.round((Date.now() - s.startedAt) / 1e4), s.doneAt && Math.round((Date.now() - s.doneAt) / 1e4)]), [['done', 9, 6], ['done', 6, 3], ['now', 3, undefined]]);
});

test('a half-written line waits for its other half', async () => {
  const [first, second] = [lines([user(9, 'One')]), lines([call(8, 'a', 'Read', { file_path: '/work/é.ts' })])], cut = Buffer.from(second).indexOf(Buffer.from('é')) + 1; // in the middle of a letter
  const file = fileWith(first), follow = follower(); await follow(file);
  appendFileSync(file, Buffer.from(second).subarray(0, cut)); assert.equal((await follow(file)).acts.length, 0);
  appendFileSync(file, Buffer.from(second).subarray(cut)); assert.equal((await follow(file)).acts[0].target.endsWith('é.ts'), true);
});

test('a long file is quick at first and whole soon after', async () => {
  const records = Array.from({ length: 300 }, (_, i) => call(900 - i, `a${i}`, 'Read', { file_path: `/work/${i}.ts` })), file = fileWith([user(999, 'The first words'), ...records]);
  const follow = follower({ first: 5000 }), quick = await follow(file);
  assert.ok(quick.acts.length > 5 && quick.acts.length < 50 && quick.cut, `${quick.acts.length} actions`);
  appendFileSync(file, lines([call(1, 'last', 'Read', { file_path: '/work/last.ts' })])); await quick.whole;
  const whole = await follow(file); assert.deepEqual([whole.acts.length, whole.request, whole.cut, whole.acts.at(-1).id], [301, 'The first words', undefined, 'last']);
});

test('the text of a long file does not stay in memory', async () => {
  const records = Array.from({ length: 900 }, (_, i) => call(900 - i, `a${i}`, 'Read', { file_path: `/work/${i}.ts` })), file = fileWith(lines(records) + '{"type":"us'), f = await follower()(file);
  assert.deepEqual([f.acts.length, f.rest.toString()], [900, '{"type":"us']);
  assert.ok(f.rest.buffer.byteLength <= Buffer.poolSize, `${f.rest.buffer.byteLength} bytes are kept for the 11 that are needed`);
});

test('a file that became shorter is read again from its start', async () => {
  const file = fileWith([user(9, 'One'), call(8, 'a', 'Read', { file_path: '/a' }), result(7, 'a')]), follow = follower(); await follow(file);
  writeFileSync(file, lines([user(5, 'Two')]));
  const f = await follow(file); assert.deepEqual([f.request, f.acts.length], ['Two', 0]);
});

test('screenshots are left out, and the rest of the line is kept', async () => {
  const picture = 'iVBO'.repeat(20000), quoted = 'say \\"hi\\" '.repeat(8000);
  const record = result(8, 'a', { file: { base64: picture }, data: 'x'.repeat(6000) + JSON.parse(`"${quoted}"`), type: 'create', content: 'new line', structuredPatch: [] });
  record.message.content[0].content = [{ type: 'image', source: { data: picture } }];
  const f = await read(call(9, 'a', 'Write', { file_path: '/work/a.ts' }), record);
  assert.deepEqual([f.touch.lines, f.acts[0].ok], [['+new line'], true]);
});

test('the rules and the hooks come from the records', async () => {
  const attachment = (a) => ({ type: 'attachment', timestamp: at(9), attachment: a });
  const f = await read(attachment({ type: 'instructions', files: [{ path: '/me/CLAUDE.md', type: 'User', content: 'x' }, { path: '/work/AGENTS.md', type: 'Project', content: 'x' }] }), attachment({ type: 'hook_success', hookEvent: 'PostToolUse', exitCode: 0 }), attachment({ type: 'hook_success', hookEvent: 'PostToolUse', exitCode: 2 }));
  assert.deepEqual([...f.rules.values()], ['every project', 'this project']);
  assert.deepEqual([...f.hooks], [['PostToolUse', { runs: 2, failed: 1 }]]);
});
