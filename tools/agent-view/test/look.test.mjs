// The look has rules that a machine can check: readable paint, a line that never folds over itself, and lists that keep their rows.
import test from 'node:test';
import assert from 'node:assert/strict';
import { PAINTS, contrast, doneWall, todoWall, todoInk, softOn, painter, paintOf } from '../view/paint.js';
import { modelName, span, sync } from '../view/parts.js';
import { GLYPHS, RIBBON, TALL, WIDE, fit, fits, place, reach, ribbon, stroke, widthOf } from '../view/line.js';

test('contrast agrees with the published examples', () => {
  assert.equal(contrast('#000000', '#FFFFFF'), 21);
  assert.equal(contrast('#777777', '#FFFFFF').toFixed(2), '4.48');
});

for (const p of PAINTS) test(`${p.name}: text reads on every wall`, () => {
  const pairs = [[p.hot, p.ink], [p.hot, softOn(p.hot, p.ink)], [p.deep, '#FFFFFF'], [p.ask.wall, p.ask.ink], [p.ask.wall, softOn(p.ask.wall, p.ask.ink)]];
  for (const n of [1, 3, 7, 19]) for (let i = 0; i < n; i++) {
    pairs.push([doneWall(p, i, n), '#FFFFFF']);
    for (const dark of [false, true]) pairs.push([todoWall(p, i, n, dark), todoInk(p, dark)]);
  }
  for (const [wall, ink] of pairs) assert.ok(contrast(wall, ink) >= 4.5, `${ink} on ${wall} is ${contrast(wall, ink).toFixed(2)}`);
});

for (const name of Object.keys(GLYPHS)) test(`the line for "${name}" stays smooth and inside its box`, () => {
  const g = place(name, { step: 0.5 });
  for (const s of g.strokes) {
    assert.ok(s.length > 20);
    for (let i = 1; i < s.points.length; i++) {
      const a = s.points[i - 1], b = s.points[i], turn = Math.acos(Math.min(1, a.nx * b.nx + a.ny * b.ny));
      assert.ok(turn < 0.51 / (RIBBON / 2) + 1e-3, `turns too sharply at ${b.x.toFixed()},${b.y.toFixed()}`);
      if (b.x > 0) assert.ok(b.x < WIDE + 24 && b.y > -1 && b.y < TALL + 1, `leaves the box at ${b.x.toFixed()},${b.y.toFixed()}`);
    }
  }
});

test('a stripe stays in its place when the wall turns light', () => {
  for (const { name, stripes, ask } of PAINTS) for (const c of ask.stripes.filter((c) => stripes.includes(c))) assert.equal(ask.stripes.indexOf(c), stripes.indexOf(c), `${name}: ${c}`);
});

test('a drawing is made again when the screen has other pixels, after a zoom or on another screen', (t) => {
  t.after(() => { delete globalThis.devicePixelRatio; });
  const canvas = { style: {}, getContext: () => ({ setTransform() {} }) };
  assert.ok(!fits(canvas, 40, 20), 'a new canvas has no size yet');
  fit(canvas, 40, 20); assert.ok(fits(canvas, 40, 20)); assert.ok(!fits(canvas, 41, 20));
  globalThis.devicePixelRatio = 1.5; assert.ok(!fits(canvas, 40, 20));
  fit(canvas, 40, 20); assert.deepEqual([canvas.width, canvas.height], [60, 30]); assert.ok(fits(canvas, 40, 20));
});

test('agents side by side never share a paint while there are enough', () => {
  const give = painter(), list = give(Array.from({ length: PAINTS.length }, (_, i) => ({ id: `agent-${i}` })));
  assert.equal(new Set(list.map((a) => paintOf(a).name)).size, PAINTS.length);
  assert.equal(paintOf(list[0]).name, 'vermilion', 'one agent alone gets the first paint');
  const [again] = give([{ id: 'agent-3' }, { id: 'late' }]);
  assert.equal(again.paint, 3, 'an agent keeps its paint');
});

test('a number is written in order, and is whole at the end', () => {
  const three = place('3', {}).strokes;
  assert.deepEqual(reach(three, 0), [0, 0]);
  const [lower, upper] = reach(three, 0.5);
  assert.ok(lower > 0 && upper === 0, 'the upper bowl waits for the lower one');
  assert.deepEqual(reach(three, 1), [1, 1]);
  assert.ok(widthOf('12') < widthOf('20'), 'a 1 takes less room');
  assert.equal(place('12', {}).strokes.length, 3);
});

// As much of a list on the page as sync() needs.
function madeUpList() {
  const rows = [], leave = (e) => { const i = rows.indexOf(e); if (i >= 0) rows.splice(i, 1); };
  const make = (text) => ({ text, dataset: {}, get nextElementSibling() { return rows[rows.indexOf(this) + 1] ?? null; }, remove() { leave(this); } });
  return { rows, make, list: { children: rows, get firstElementChild() { return rows[0] ?? null; }, insertBefore(e, at) { leave(e); rows.splice(at ? rows.indexOf(at) : rows.length, 0, e); } } };
}
test('two pieces of the line overlap even on the inside of the tightest bend, or the wall shines through', () => {
  const arcs = [], ctx = { beginPath() {}, moveTo() {}, lineTo() {}, stroke() {}, arc: (x, y, r, from, to) => arcs.push({ r, from, to }) };
  const width = 45, r = 11 * width / RIBBON, before = width * 1.8; // so the first joint lies in the middle of the bend
  ribbon(ctx, stroke([[0, 0], [0, before + r, r], [400, before + r]]), { width, stripes: ['#111111', '#222222', '#333333'] });
  const least = Math.min(...arcs.map((a) => a.r)), [one, two, ...more] = arcs.filter((a) => a.r === least);
  assert.equal(more.length, 0); assert.ok(two, 'the joint is in the bend');
  assert.ok(Math.abs(one.to - two.from) * least >= 1, 'at least a pixel on the inner stripe');
});

test('two notes with the same words stay two rows, and a row that stays is not made again', () => {
  const { rows, make, list } = madeUpList(), show = (...notes) => { sync(list, notes, (x) => x, make); return rows.map((e) => e.text); };
  assert.deepEqual(show('Tests pass', 'Lock added', 'Tests pass'), ['Tests pass', 'Lock added', 'Tests pass']); const before = [...rows];
  assert.deepEqual(show('Tests pass', 'Lock added', 'Tests pass'), ['Tests pass', 'Lock added', 'Tests pass']); assert.ok(before.every((e, i) => e === rows[i]));
  assert.deepEqual(show('Merged', 'Tests pass', 'Lock added', 'Tests pass'), ['Merged', 'Tests pass', 'Lock added', 'Tests pass']); assert.ok(before.every((e, i) => e === rows[i + 1]));
  assert.deepEqual(show('Lock added'), ['Lock added']); assert.equal(rows[0], before[1]);
});

test('a row that only moves is never taken off the page, so the focus stays in it', () => {
  const { rows, make, list } = madeUpList(), { insertBefore } = list; let taken = 0;
  list.moveBefore = insertBefore; list.insertBefore = (e, at) => { taken += rows.includes(e); insertBefore(e, at); };
  for (const order of [['one', 'two', 'three'], ['three', 'one', 'two'], ['two', 'new', 'three']]) { sync(list, order, (x) => x, make); assert.deepEqual(rows.map((e) => e.text), order); }
  assert.equal(taken, 0);
});

test('a time that counts on is no part of the words, or they would come in again every second', async () => {
  globalThis.matchMedia = () => ({ matches: false });
  const { telling } = await import('../view/words.js'), at = 1e6;
  for (const agent of [{ status: 'needs', ask: { t: at, questions: [{ question: 'Which port?', options: [] }] } }, { status: 'working', now: { t: at, kind: 'read', label: 'Reading', target: 'map.ts' } }, { status: 'idle' }, { status: 'done' }, { status: 'closed' }]) {
    const [a, b] = [7e3, 9e3].map((later) => telling({ started: 0, last: at, ...agent }, 0, at + later));
    assert.equal(a.now, b.now); assert.notEqual(a.time, b.time);
  }
});

test('the head counts the work since your last message, also in a chat that is open for days', async () => {
  const { since } = await import('../view/words.js'), H = 3600e3, chat = { started: 0, last: 30.2 * H, spans: [[0, H], [30 * H, 30.2 * H]] };
  assert.equal(since({ ...chat, status: 'working' }, 30.5 * H), 'Working for 30 min');
  assert.equal(since({ ...chat, status: 'idle' }, 30.5 * H), 'Started 1 day ago');
  assert.equal(since({ status: 'working', started: 0, last: 0 }, H), 'Working for 1 h');
});

test('a model has the name that people use', () => {
  const names = { 'claude-opus-5-6': 'Opus 5.6', 'claude-opus-5-6[1m]': 'Opus 5.6', 'claude-haiku-5-5-20260401': 'Haiku 5.5', 'claude-fable-6-20270301': 'Fable 6', 'us.anthropic.claude-sonnet-5-6-v1:0': 'Sonnet 5.6', opus: 'Opus' };
  for (const [id, name] of Object.entries(names)) assert.equal(modelName(id), name);
});

test('a time says no more than it needs', () => {
  assert.deepEqual([4e3, 90e3, 3600e3, 18000e3, 18060e3, 2 * 86400e3].map(span), ['4 s', '1 min', '1 h', '5 h', '5 h 1 min', '2 days']);
});
