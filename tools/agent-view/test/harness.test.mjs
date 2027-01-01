// What the Map says about each part of the harness.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { demo } from '../view/demo.js';
import { USES, contents, partOf } from '../view/harness.js';
import { notesOf } from '../view/parts.js';

const none = { rules: [], skills: {}, servers: {}, tools: {}, checks: { ok: 0, failed: 0 }, hooks: [], files: { changed: 0, read: 0 } };
const agent = (o = {}) => ({ id: 'a', kind: 'main', status: 'working', cwd: '/work', files: [], acts: [], ...o, harness: { ...none, ...o.harness } });
const texts = (part) => part.items.map((x) => [x.name, x.detail].filter(Boolean).join(' '));

test('every kind of action belongs to one part of the harness', () => {
  const at = (part, act) => assert.equal(partOf(act), part, JSON.stringify(act));
  at('', undefined);
  at('files', { kind: 'read', target: '/work/a.ts', tool: 'Read' }); at('files', { kind: 'change', target: '/work/a.ts', tool: 'Edit' });
  at('tools', { kind: 'read', tool: 'Grep' }); at('tools', { kind: 'run', tool: 'Bash' }); at('tools', { kind: 'guide', tool: 'ToolSearch' });
  at('checks', { kind: 'check', tool: 'Bash' }); at('helpers', { kind: 'delegate', tool: 'Agent' });
  at('rules', { kind: 'guide', tool: 'Skill', skill: 'tdd' }); at('plan', { kind: 'guide', tool: 'Edit' });
  at('servers', { kind: 'read', tool: 'mcp__x__y', server: 'x', target: '/work/a.ts' }); at('you', { kind: 'ask', tool: 'AskUserQuestion' });
});

test('rules with the same name become one, and skills lose the name of their plugin', () => {
  const { rules } = contents(agent({ harness: { rules: [{ path: '/home/a/CLAUDE.md', scope: 'every project' }, { path: '/home/b/CLAUDE.md', scope: 'every project' }, { path: '/work/CLAUDE.md', scope: 'this project' }, { path: '/work/AGENTS.md', scope: 'this project' }], skills: { 'superpowers:tdd': 1, tdd: 2, 'design-workflow': 5 } } }));
  assert.deepEqual(texts(rules), ['CLAUDE.md 3 files, every project and this project', 'AGENTS.md this project']);
  assert.equal(rules.text, 'Skills it opened: design-workflow, tdd');
});

test('a sum counts everything, also what the list has no room for', () => {
  const tools = Object.fromEntries('abcdefgh'.split('').map((k, i) => [k, i + 1])), { tools: t, files, checks, hooks, servers } = contents(agent({ harness: { tools, servers: { playwright: 4 }, checks: { ok: 11, failed: 2 }, files: { changed: 61, read: 1 }, hooks: [{ event: 'PostToolUse', runs: 9, failed: 1 }, { event: 'SessionStart', runs: 1, failed: 0 }, { event: 'NewThing', runs: 3, failed: 0 }] } }));
  assert.deepEqual([t.sum, texts(t)[0], t.items.length + t.more], ['36 uses', 'h 8', 8]);
  assert.deepEqual([files.sum, checks.sum, servers.sum, hooks.sum], ['61 changed, 1 read', '11 passed, 2 failed', '4 uses', '13 runs, 1 failed']);
  assert.deepEqual(texts(hooks), ['After an action 9', 'New thing 3', 'At the start 1']);
});

test('the last check says how it ended, also when it is older than every action on the page', () => {
  const read = { kind: 'read', label: 'Reading', t: 1, end: 2, ok: true }, said = (last, ...acts) => contents(agent({ acts: [read, ...acts], harness: { checks: { ok: 3, failed: 1, last } } })).checks.text;
  assert.equal(said({ label: 'Run the tests', ok: true }), 'Last: Run the tests, passed');
  assert.equal(said({ label: 'Run the tests', ok: false }), 'Last: Run the tests, failed');
  assert.equal(said({ label: 'Build', ok: true }, { kind: 'check', label: 'Run the tests', t: 3 }), 'Now: Run the tests');
  assert.equal(said({ label: 'Build', ok: true }, { kind: 'check', label: 'Run the tests', t: 3, end: 4 }), 'Last: Build, passed', 'a check that was cut off has not passed');
});

test('the notes are the log with the newest first, or the first list of a file without steps', () => {
  const plan = { file: '.progress/seats.md', steps: [], log: [], notes: [] };
  assert.deepEqual(notesOf(agent({ plan: { ...plan, log: ['Read the lock', 'Added a test'] } })), { title: 'Notes', items: ['Added a test', 'Read the lock'] });
  assert.deepEqual(notesOf(agent({ plan: { ...plan, notes: [{ title: 'Done', items: ['The login works', 'The logo is in'] }] } })), { title: 'Done', items: ['The login works', 'The logo is in'] });
  assert.deepEqual([notesOf(agent({ plan })), notesOf(agent({ plan: undefined }))], [{ title: 'Notes', items: [] }, { title: 'Notes', items: [] }]);
});

test('the plan part names the step, all done, notes without steps, and no plan', () => {
  const plan = (steps, more) => contents(agent({ plan: { file: '.progress/seats.md', log: [], notes: [], steps, ...more } })).plan;
  assert.deepEqual([plan([{ state: 'done', text: 'a' }, { state: 'now', text: 'b' }]).head, plan([{ state: 'done', text: 'a' }, { state: 'now', text: 'b' }]).text], ['Step 2 of 2', 'b']);
  assert.equal(plan([{ state: 'done', text: 'a' }]).head, 'The only step is done');
  assert.equal(plan([{ state: 'done', text: 'a' }, { state: 'done', text: 'b' }]).head, 'All 2 steps done');
  assert.equal(plan([], { title: 'Handover' }).text, 'Handover');
  assert.match(contents(agent()).plan.none, /No plan yet/);
});

test('helpers that work stand first, then the one that finished last', () => {
  const kid = (id, status, last) => ({ id, status, last, name: id }), { helpers } = contents(agent(), [kid('old', 'done', 1), kid('late', 'done', 5), kid('busy', 'working', 3), kid('stopped', 'closed', 2)]);
  assert.deepEqual([helpers.sum, helpers.items.map((k) => k.id), helpers.more], ['1 working, 2 finished, 1 closed', ['busy', 'late'], 2]);
});

test('an agent with nothing yet still gets a sentence in every part', () => {
  const all = contents(agent());
  for (const [key] of USES) assert.ok(all[key].none && !all[key].sum && !all[key].items.length, key);
  for (const a of demo(20).agents) for (const part of Object.values(contents(a, []))) assert.ok(part, a.name);
});
