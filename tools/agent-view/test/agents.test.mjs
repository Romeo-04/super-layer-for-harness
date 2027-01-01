// Which agents are shown, and how each one is doing.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { watcher } from '../read/agents.mjs';
import { NOW, call, lines, madeUpHome, result, says, user } from './made-up.mjs';

const RUNS = 100, GONE = 999, isRunning = (pid) => pid === RUNS;
const look = async (t, sessions, more = []) => {
  const made = [sessions, ...more].map(madeUpHome); t.after(() => made.forEach((m) => m.remove()));
  const read = watcher({ from: made.map((m) => m.home), isRunning }), { agents } = await read();
  return { agents, read, made: made[0], by: (id) => agents.find((a) => a.id === id) };
};
const busy = [user(60, 'Fix the seats'), call(50, 'a', 'Bash', { command: 'npm test', description: 'Run the tests' })];

test('each agent has the right status', async (t) => {
  const { agents, by } = await look(t, [
    { id: 'works', pid: RUNS, status: 'busy', records: busy },
    { id: 'waits', pid: RUNS, records: [user(60, 'Read the notes'), says(50, 'Done')] },
    { id: 'asks', pid: RUNS, status: 'busy', records: [user(60, 'Plan the pier'), call(50, 'q', 'AskUserQuestion', { questions: [{ question: 'North or south?', options: [{ label: 'North' }] }] })] },
    { id: 'gone', pid: GONE, status: 'busy', records: [user(60, 'Count the boats'), call(50, 'a', 'Bash', { command: 'npm test' })] },
    { id: 'unlisted', records: [user(60, 'Paint the bow'), call(5, 'a', 'Read', { file_path: '/work/a.ts' })] },
    { id: 'empty', pid: RUNS, records: [user(60, '<command-name>/usage</command-name><command-args></command-args>')] },
  ]);
  assert.deepEqual(Object.fromEntries(agents.map((a) => [a.id, a.status])), { works: 'working', waits: 'idle', asks: 'needs', gone: 'closed', unlisted: 'working' });
  assert.equal(by('works').now.label, 'Run the tests');
  assert.deepEqual(by('asks').ask.questions, [{ question: 'North or south?', options: ['North'] }]);
  assert.deepEqual([by('gone').now, by('gone').acts[0].end], [undefined, by('gone').last]); // it stopped with its agent
  assert.deepEqual([by('works').project, by('works').branch, by('works').issue], ['ferry', 'fix/42-double-booking', { number: '42' }]);
});

test('an agent has the name that a person knows', async (t) => {
  const title = (text) => ({ type: 'ai-title', aiTitle: text }), { by } = await look(t, [
    { id: 'given', pid: RUNS, name: 'Seats', records: [...busy, title('Fix double booking')] },
    { id: 'made', pid: RUNS, name: 'ferry-3f', nameSource: 'derived', records: [...busy, title('Fix double booking')] },
    { id: 'asked', pid: RUNS, name: 'ferry-4a', nameSource: 'derived', records: [user(60, 'Fix the seats on every ferry. Start with the north route, and tell me what you find.'), ...busy.slice(1)] },
  ]);
  assert.deepEqual(['given', 'made', 'asked'].map((id) => by(id).name), ['Seats', 'Fix double booking', 'Fix the seats on every ferry']);
});

test('the same job, run again and again, shows once', async (t) => {
  const { agents } = await look(t, [1, 2, 3].map((n) => ({ id: `run${n}`, ago: 600 * n, records: [user(600 * n + 60, 'Check the weather'), says(600 * n, 'Fine')] })));
  assert.deepEqual(agents.map((a) => [a.id, a.runs]), [['run1', 3]]);
});

test('a session that ended is not read again at every look, also when nothing was done in it', async (t) => {
  const made = madeUpHome([{ id: 'empty', ago: 900 }, { id: 'ended', ago: 900, records: [user(960, 'Fix the booking form'), says(900, 'Done.')] }]); t.after(made.remove);
  const read = watcher({ from: [made.home], isRunning }), looks = t.mock.method(fs.promises, 'stat');
  const again = async () => { looks.mock.resetCalls(); await read(); return looks.mock.calls.map((c) => path.basename(c.arguments[0])).filter((n) => n.endsWith('.jsonl')); };
  assert.deepEqual([...new Set(await again())].sort(), ['empty.jsonl', 'ended.jsonl']);
  for (let n = 0; n < 40 && (await again()).length; n++) await new Promise((r) => setTimeout(r, 50)); // git answers a moment later
  assert.deepEqual(await again(), []);
});

test('a chat starts with its first message, not when the program was opened', async (t) => {
  const { by } = await look(t, [{ id: 'one', pid: RUNS, records: [user(1500, 'Fix the tides'), says(1400, 'Done.')] }]); // the register says: opened an hour ago
  assert.equal(by('one').started, NOW - 1500e3);
});

test('while only the end of a long chat is read, it starts when the program was opened', async (t) => {
  const { read, by } = await look(t, [{ id: 'long', pid: RUNS, records: [user(1500, 'Fix the tides'), { type: 'pad', text: '.'.repeat(4.2e6) }, call(60, 'a', 'Read', { file_path: '/work/tides.csv' })] }]);
  assert.equal(by('long').started, NOW - 3600e3);
  let now; for (let n = 0; n < 100 && now !== NOW - 1500e3; n++) { await new Promise((r) => setTimeout(r, 20)); now = (await read()).agents[0].started; } // the rest is read behind it
  assert.equal(now, NOW - 1500e3);
});

test('an agent counts its work from the moment it became busy, also before its message is in the transcript', async (t) => {
  const records = [user(900, 'One'), says(600, 'Done')], of = async (since) => (await look(t, [{ id: 'main', pid: RUNS, status: 'busy', statusUpdatedAt: NOW - since * 1e3, records }])).agents[0].spans.map((s) => s.map((x) => Math.round((NOW - x) / 1e3)));
  assert.deepEqual(await of(4), [[900, 600], [4, 4]]);
  assert.deepEqual(await of(900), [[900, 600]], 'it has only just stopped');
});

test('a helper stands under the agent that started it', async (t) => {
  const helper = (id, meta, records, ago) => ({ id, ago, meta: { agentType: 'Explore', toolUseId: id, ...meta }, records });
  const { agents } = await look(t, [{ id: 'main', pid: RUNS, status: 'busy', records: [...busy, call(40, 'one', 'Agent', { description: 'Find the timetable', subagent_type: 'Explore' })], helpers: [
    helper('one', {}, [user(40, 'Look for it'), call(20, 'r', 'Read', { file_path: '/work/times.csv' })]),
    helper('two', { description: 'Count the seats', finished: true }, [user(90, 'Count them'), says(70, '120')]),
    helper('three', { description: 'Old look' }, [user(9e3, 'Look'), call(8e3, 'r', 'Read', { file_path: '/a' })], 8e3),
  ] }]);
  assert.deepEqual(agents.map((a) => [a.id, a.parent, a.name, a.status]), [['main', undefined, 'Fix the seats', 'working'], ['agent-one', 'main', 'Find the timetable', 'working'], ['agent-three', 'main', 'Old look', 'closed'], ['agent-two', 'main', 'Count the seats', 'done']]);
  assert.equal(agents[1].now.target, '/work/times.csv');
});

test('a helper that is sent back to work does not count as finished, until it ends again', async (t) => {
  const about = { agentType: 'Explore', description: 'Count the seats' }, first = [user(90, 'Count the seats'), says(70, '120')], sent = user(9, 'Count the boats too', { isMeta: true, origin: { kind: 'coordinator' } });
  const { read, made } = await look(t, [{ id: 'main', pid: RUNS, status: 'busy', records: busy, helpers: [{ id: 'one', ago: 70, meta: { ...about, finished: true }, records: first }] }]);
  const place = path.join(made.home, 'projects', 'C--work-ferry', 'main', 'subagents'), goesOn = (records, ago) => made.write(path.join(place, 'agent-one.jsonl'), lines([...first, ...records]), ago), mark = (meta, ago) => made.write(path.join(place, 'agent-one.meta.json'), JSON.stringify(meta), ago);
  const status = async () => (await read()).agents.find((a) => a.id === 'agent-one').status;
  assert.equal(await status(), 'done');
  goesOn([sent], 9); assert.equal(await status(), 'working'); // the old mark is still there for a moment
  mark(about, 8); assert.equal(await status(), 'working');
  goesOn([sent, call(7, 'b', 'Bash', { command: 'node boats.mjs' }), result(5, 'b')], 5); mark({ ...about, finished: true }, 5); assert.equal(await status(), 'done'); // it can end without a last answer
});

test('a helper that the person stopped does not count as working', async (t) => {
  const { by } = await look(t, [{ id: 'main', pid: RUNS, status: 'busy', records: busy, helpers: [{ id: 'one', meta: { agentType: 'Explore', description: 'Count the seats' }, records: [user(40, 'Count the seats'), call(30, 'r', 'Read', { file_path: '/work/seats.csv' }), result(20, 'r'), user(19, '[Request interrupted by user]')] }] }]);
  assert.equal(by('agent-one').status, 'closed');
});

test('a session that two accounts know counts once, and the one that runs is right', async (t) => {
  const { agents } = await look(t, [{ id: 'same', pid: RUNS, status: 'busy', updatedAt: 1, records: busy }], [[{ id: 'same', pid: GONE, status: 'idle', updatedAt: 2 }]]);
  assert.deepEqual(agents.map((a) => [a.id, a.status]), [['same', 'working']]);
});

test('the plan it keeps comes before a list, and a list before a plan it only read', async (t) => {
  const list = call(30, 't', 'TodoWrite', { todos: [{ content: 'From the list', status: 'in_progress' }] }), made = madeUpHome([]); t.after(made.remove);
  const own = made.write(path.join(made.home, 'work', '.progress', 'own.md'), 'Goal: No seat sold twice\nIssue: #42 Double booking\n\n## Plan\n- [x] Read\n- [>] Lock\n'), other = made.write(path.join(made.home, 'work', '.progress', 'other.md'), '- [>] From another agent\n');
  const write = call(40, 'w', 'Write', { file_path: own, content: '- [>] Read\n- [ ] Lock\n' }), glance = call(20, 'r', 'Read', { file_path: other });
  const plans = { a: [write, list, glance], b: [list, glance], c: [glance] };
  for (const [id, records] of Object.entries(plans)) made.write(path.join(made.home, 'projects', `C--work-${id}`, `${id}.jsonl`), [user(60, `Job ${id}`), ...records].map((r) => `${JSON.stringify(r)}\n`).join(''));
  const { agents } = await watcher({ from: [made.home], isRunning })(), of = (id) => agents.find((a) => a.id === id);
  assert.deepEqual([of('a').plan.goal, of('a').issue, of('a').plan.steps.map((s) => [s.state, s.text])], ['No seat sold twice', { number: '42', title: 'Double booking' }, [['done', 'Read'], ['now', 'Lock']]]);
  assert.deepEqual(['b', 'c'].map((id) => of(id).plan.steps.map((s) => s.text)), [['From the list'], ['From another agent']]);
});

test('a step keeps its time when a session only changed a plan it did not make', async (t) => {
  const made = madeUpHome([]); t.after(made.remove);
  const file = made.write(path.join(made.home, 'work', '.progress', 'own.md'), '## Plan\n- [x] Read the seats\n- [x] Lock the row\n- [>] Show it\n').replaceAll('\\', '/');
  const tick = call(30, 'a', 'Bash', { command: `sed -i 's/- \\[>\\] Lock/- [x] Lock/; s/- \\[ \\] Show/- [>] Show/' ${file}` });
  made.write(path.join(made.home, 'projects', 'C--work-a', 'a.jsonl'), [user(60, 'Go on'), tick, result(29, 'a', {})].map((r) => `${JSON.stringify(r)}\n`).join(''));
  const { agents: [a] } = await watcher({ from: [made.home], isRunning })(), known = ({ startedAt, doneAt }) => [!!startedAt, !!doneAt];
  assert.deepEqual(a.plan.steps.map(known), [[false, false], [false, true], [true, false]]);
});

test('a progress file that does not exist does not hide the plan', async (t) => {
  const made = madeUpHome([]); t.after(made.remove);
  const file = made.write(path.join(made.home, 'work', '.progress', 'own.md'), '- [x] Read\n- [>] Lock\n'), test = `cat > test.sh <<'EOF'\necho "- [>] Made up" >> .progress/made-up.md\nEOF`;
  made.write(path.join(made.home, 'projects', 'C--work-a', 'a.jsonl'), [user(60, 'Go on'), call(50, 'a', 'Edit', { file_path: file, new_string: '- [x] Read' }), result(49, 'a', {}), call(30, 'b', 'Bash', { command: test }), result(29, 'b', {})].map((r) => `${JSON.stringify(r)}\n`).join(''));
  const { agents: [a] } = await watcher({ from: [made.home], isRunning })();
  assert.deepEqual(a.plan?.steps.map((s) => s.text), ['Read', 'Lock']);
});

test('a file write that stays open probably waits for a permission', async (t) => {
  const { by } = await look(t, [{ id: 'held', pid: RUNS, status: 'busy', records: [user(60, 'One'), call(50, 'a', 'Edit', { file_path: '/a.ts' })] }, { id: 'quick', pid: RUNS, status: 'busy', records: [user(60, 'Two'), call(5, 'a', 'Edit', { file_path: '/a.ts' })] }]);
  assert.deepEqual([by('held').hold, by('quick').hold], [true, undefined]);
});

test('changed files stand before files that were only read, and each group starts with the newest', async (t) => {
  const uses = [['Edit', 'old.ts'], ['Edit', 'new.ts'], ['Read', 'a.png'], ['Read', 'b.png']].map(([tool, name], i) => call(40 - i, name, tool, { file_path: `/work/${name}` }));
  const { by } = await look(t, [{ id: 'main', pid: RUNS, status: 'busy', records: [user(60, 'One'), ...uses] }]);
  assert.deepEqual(by('main').files.map((f) => path.posix.basename(f.path)), ['new.ts', 'old.ts', 'b.png', 'a.png']);
});

test('the number of files is right, also when the list has no room for all of them', async (t) => {
  const uses = Array.from({ length: 45 }, (_, i) => call(50 - i, `f${i}`, i < 42 ? 'Edit' : 'Read', { file_path: `/work/${i}.ts` }));
  const { by } = await look(t, [{ id: 'main', pid: RUNS, status: 'busy', records: [user(60, 'One'), ...uses, call(1, 'again', 'Read', { file_path: '/work/3.ts' })] }]);
  assert.deepEqual([by('main').files.length, by('main').harness.files], [40, { changed: 42, read: 3 }]);
});

test('commands that still run are counted while the agent waits', async (t) => {
  const { by } = await look(t, [{ id: 'main', pid: RUNS, records: [user(60, 'One'), call(50, 'a', 'Bash', { command: 'npm run dev', description: 'Start the app' }), result(49, 'a', { backgroundTaskId: 'x' }), says(40, 'It runs')] }]);
  assert.deepEqual([by('main').status, by('main').waits, by('main').now], ['idle', 1, undefined]);
});
