// What stands where on the Timeline, and what it says.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { demo } from '../view/demo.js';
import { RANGES, apart, bends, blend, climbOf, clockMarks, eventsOf, firstRange, flagsOf, gist, helperWords, lanesOf, rangeFor, rangeName, riseOf, roomFor, rowsFor, seatsFor, shapeOf, stepWords, timeOf, whatAt } from '../view/lanes.js';
import { pointAt, stroke, swell, trace } from '../view/line.js';

const MIN = 60e3, NOW = Date.UTC(2030, 4, 6, 12, 7), ago = (m) => NOW - m * MIN;
const agent = (id, spans, o = {}) => ({ id, kind: 'main', status: 'closed', name: id, acts: [], spans: spans.map(([a, b]) => [ago(a), ago(b)]), started: ago(spans[0]?.[0] ?? 900), last: ago(spans.at(-1)?.[1] ?? 900), ...o });
const plan = (...steps) => ({ steps: steps.map(([state, from, to]) => ({ state, text: 'x', startedAt: from == null ? undefined : ago(from), doneAt: to == null ? undefined : ago(to) })) });
const names = ({ lanes }) => lanes.map((l) => l.agent.id).join(' ');

test('a helper that rested between two jobs tells only how long it worked', () => {
  const kid = (spans, status) => agent('kid', spans, { status }), told = (k) => helperWords(k, NOW).at(-1), twice = [[60, 50], [9, 4]];
  assert.equal(told(kid([[9, 4]], 'done')), `${timeOf(ago(9))}, for 5 min`);
  assert.equal(told(kid(twice, 'done')), `${timeOf(ago(60))} to ${timeOf(ago(4))}, 15 min of work`);
  assert.equal(told(kid(twice, 'working')), 'Works for 9 min: thinking');
  assert.deepEqual(eventsOf([{ agent: agent('main', []), helpers: [kid(twice, 'done')] }], ago(90), NOW).filter((e) => /kid/.test(e.text)).map((e) => [e.t, e.text, e.long]), [[ago(9), 'Helper went on: kid', '5 min'], [ago(60), 'Helper: kid', '10 min']]);
});

test('a helper that was stopped says so, in its own words and in the list', () => {
  const kid = agent('kid', [[9, 4]]);
  assert.deepEqual(helperWords(kid, NOW).slice(-2), [`${timeOf(ago(9))}, for 5 min`, 'Closed']);
  assert.deepEqual(eventsOf([{ agent: agent('main', []), helpers: [kid] }], ago(90), NOW).filter((e) => /kid/.test(e.text)).map((e) => [e.t, e.text]), [[ago(4), 'Helper closed: kid'], [ago(9), 'Helper: kid']]);
});

test('a lane is for whoever worked in the range, works now or is chosen, the oldest on top', () => {
  const all = [agent('new', [[9, 0]], { status: 'working' }), agent('old', [[300, 190]]), agent('late', [[50, 40]]), agent('open', [[400, 300]], { status: 'needs' }), agent('ancient', [])];
  assert.equal(names(lanesOf(all, NOW, 60 * MIN)), 'open late new');
  assert.equal(names(lanesOf(all, NOW, 60 * MIN, all[1])), 'open old late new');
  const { rest, wider } = lanesOf(all, NOW, 60 * MIN); assert.deepEqual([rest, wider], [2, 720 * MIN]);
  assert.equal(lanesOf(all, NOW, 720 * MIN).wider, undefined, 'no range shows what is older than twelve hours');
});

test('a helper hangs on the agent that a person started, and keeps that lane open', () => {
  const all = [agent('main', [[200, 100]], { status: 'idle' }), agent('kid', [[100, 90]], { parent: 'main', status: 'done' }), agent('grandkid', [[8, 0]], { parent: 'kid', status: 'working' }), agent('orphan', [[5, 1]], { parent: 'gone' })];
  const { lanes } = lanesOf(all, NOW, 30 * MIN, all[2]);
  assert.deepEqual(lanes.map((l) => [l.agent.id, l.helpers.map((k) => k.id)]), [['main', ['kid', 'grandkid']], ['orphan', []]]);
});

test('the first range shows everyone at work from the start, but at most three hours', () => {
  const at = (...agents) => rangeName(firstRange(agents, NOW));
  assert.equal(at(agent('a', [[9, 0]], { status: 'working' }), agent('b', [[500, 400]])), '30 min');
  assert.equal(at(agent('a', [[59.9, 0]], { status: 'working' })), '3 hours', 'the start needs a little room at the edge');
  assert.equal(at(agent('a', [[600, 0]], { status: 'working' })), '3 hours');
  assert.equal(at(agent('a', [[600, 500]]), agent('b', [[100, 50]])), '1 hour', 'nobody works: the newest is in sight');
  assert.equal(at(agent('a', [])), '12 hours');
});

test('a chosen agent is in sight, also when it stopped long ago', () => {
  const all = [agent('old', [[300, 190]]), agent('kid', [[50, 45]], { parent: 'old', status: 'done' }), agent('ancient', []), agent('on', [[600, 0]], { status: 'working' })], of = (i) => rangeName(rangeFor(all[i], all, NOW));
  assert.deepEqual([of(0), of(1), of(2), of(3)], ['1 hour', '1 hour', '12 hours', '30 min']);
});

test('clock labels stand on round times and never too close', () => {
  for (const range of RANGES) for (const width of [330, 700, 1080]) {
    const marks = clockMarks(NOW, range, width), step = marks[1] - marks[0];
    assert.ok(marks.length > 1 && marks[0] >= NOW - range && marks.at(-1) <= NOW, `${range} ${width}`);
    assert.ok(step / range * width >= 72, `${width}: ${step / range * width} px`);
    for (const t of marks) assert.equal((new Date(t).getHours() * 60 + new Date(t).getMinutes()) % Math.min(60, step / MIN), 0);
  }
});

test('the line climbs once for each moment at which steps were done', () => {
  const a = agent('a', [[60, 0]], { status: 'working', plan: plan(['done'], ['done', 60, 40], ['todo'], ['done', 40, 30], ['done', 40, 30], ['now', 30]) });
  assert.deepEqual(climbOf(a), { base: 1, stops: [{ t: ago(40), level: 2 }, { t: ago(30), level: 4 }], order: [0, 1, 3, 4, 5, 2] });
  assert.deepEqual(climbOf(agent('b', [[9, 0]])), { base: 0, stops: [], order: [] });
  const untimed = agent('c', [[60, 0]], { plan: plan(['done', null, 50], ['done'], ['done'], ['now']) });
  assert.deepEqual(climbOf(untimed), { base: 0, stops: [{ t: ago(50), level: 3 }], order: [0, 1, 2, 3] }, 'a step without a time follows the one before it');
});

test('climbs too close to draw become one, and none is lost', () => {
  const stops = [[10, 1], [100, 2], [110, 3], [300, 4]].map(([t, level]) => ({ t, level })), x = (t) => t;
  assert.deepEqual(apart({ base: 0, stops }, x, 0, 28), { low: 1, rises: [{ t: 110, up: 2 }, { t: 300, up: 1 }] });
  assert.deepEqual(apart({ base: 2, stops: [] }, x, 0, 28), { low: 2, rises: [] });
  for (const gap of [1, 20, 90, 200, 999]) { const { low, rises } = apart({ base: 0, stops }, x, 0, gap); assert.equal(rises.reduce((n, r) => n + r.up, low), 4, `the end is right with a gap of ${gap}`); }
});

test('a step stands on the climb that reaches its level', () => {
  const line = { low: 1, rises: [{ t: 10, up: 2 }, { t: 20, up: 1 }] };
  assert.deepEqual([1, 2, 3, 4, 5].map((level) => riseOf(line, level)), [undefined, 10, 10, 20, undefined]);
});

test('a line goes from one state to another without a jump', () => {
  const a = { low: 0, rises: [{ t: 10, up: 1 }, { t: 30, up: 1 }] }, b = { low: 1, rises: [{ t: 30, up: 1 }, { t: 50, up: 2 }] };
  assert.deepEqual(blend(a, b, 0.5), { low: 0.5, rises: [{ t: 10, up: 0.5 }, { t: 30, up: 1 }, { t: 50, up: 1 }] });
  assert.deepEqual(blend(a, b, 0), { low: 0, rises: [{ t: 10, up: 1 }, { t: 30, up: 1 }, { t: 50, up: 0 }] });
  assert.equal(blend(a, b, 1), b); assert.equal(blend(b, b, 0.3), b);
});

test('a climb ends where the step was done, and is never steeper than straight up', () => {
  for (const high of [4, 30, 80, 300]) {
    const line = trace([[0, 400], ...bends(200, 400, 400 - high, 40), [260, 400 - high]]), all = Array.from({ length: 200 }, (_, i) => pointAt(line, line.length * i / 199));
    assert.ok(all.every((p, i) => !i || (p.x >= all[i - 1].x - 1e-6 && p.y <= all[i - 1].y + 1e-6)), `${high}`);
    assert.ok(all.filter((p) => p.x >= 200.5).every((p) => Math.abs(p.y - (400 - high)) < 1e-6) && all.filter((p) => p.x < 119).every((p) => p.y === 400), `${high}`);
  }
  assert.deepEqual(bends(200, 400, 400, 40), []);
});

test('a line that loses a climb already has its last shape just before the end of the move', () => {
  const before = { low: 0, rises: [{ t: 60, up: 1 }, { t: 100, up: 1 }, { t: 130, up: 1 }] }, after = { low: 0, rises: [{ t: 60, up: 1 }, { t: 130, up: 2 }] };
  const at = (share) => { const { low, rises } = blend(before, after, share); let level = low; return roomFor(rises.map((r) => ({ x: r.t, from: level, to: level += r.up })), 0, 25); };
  const shape = (climbs) => climbs.map((c) => [Math.round(c.x), Math.round(2 * c.r)]);
  assert.deepEqual(shape(at(0)), [[60, 50], [100, 40], [130, 30]], 'a bend takes the room up to the climb before it');
  assert.deepEqual(shape(at(0.999)).toSpliced(1, 1), shape(at(1))); assert.deepEqual(shape(at(1)), [[60, 50], [130, 50]]);
  for (let share = 0; share <= 1; share += 0.05) {
    const climbs = at(share), line = trace([[0, 300], ...climbs.flatMap((c) => bends(c.x, 300 - c.from * 60, 300 - c.to * 60, c.r)), [200, 300 - climbs.at(-1).to * 60]]), all = Array.from({ length: 200 }, (_, i) => pointAt(line, line.length * i / 199));
    assert.ok(all.every((p, i) => !i || (p.x >= all[i - 1].x - 1e-6 && p.y <= all[i - 1].y + 1e-6)), `the line never turns back at ${share}`);
  }
});

test('the marks of an agent without a plan keep their distance, and stay while time goes on', () => {
  const acts = Array.from({ length: 60 }, (_, i) => ({ id: i, t: i * 7 })), at = (shift) => (t) => t - shift, box = { from: 0, to: 400, gap: 30, most: 6 };
  const first = flagsOf([], acts, at(0), box), x = first.map((a) => a.t);
  assert.equal(first.length, 6); assert.ok(x.at(-1) <= 400 && x.every((v, i) => !i || v - x[i - 1] >= 30), `${x}`);
  const more = [...acts, { id: 60, t: 425 }, { id: 61, t: 432 }], next = flagsOf(first, more, at(40), box);
  assert.deepEqual(next.map((a) => a.id), [...first.slice(1).map((a) => a.id), next.at(-1).id]); assert.ok(next.at(-1).id > first.at(-1).id);
  assert.deepEqual(flagsOf([], [], at(0), box), []);
});

test('a long helper goes round the short ones, and rows are used again', () => {
  const run = (id, x0, x1, runs) => ({ id, x0, x1, runs });
  const rows = Object.fromEntries(rowsFor([run('long', 0, 300), run('short', 50, 90), run('next', 200, 240), run('later', 400, 500)], 10));
  assert.deepEqual(rows, { short: 0, next: 0, long: 1, later: 0 });
  assert.deepEqual(Object.fromEntries(rowsFor([run('first', 400, 500, true), run('second', 480, 500, true)], 10)), { second: 0, first: 1 });
});

test('the name of a helper stands where nothing else is', () => {
  const run = (id, x0, x1, wide, runs) => ({ id, x0, x1, wide, runs }), seats = (...runs) => Object.fromEntries(seatsFor(runs, rowsFor(runs, 10), { left: 0, right: 600, pad: 10 }));
  assert.deepEqual(seats(run('a', 200, 260, 80)), { a: 'before' });
  assert.deepEqual(seats(run('a', 40, 100, 80)), { a: 'after' }, 'the edge of the page is too near');
  assert.deepEqual(seats(run('a', 100, 160, 80), run('b', 240, 300, 80)), { a: 'before', b: 'after' }, 'another run is in the way');
  assert.deepEqual(seats(run('a', 100, 160, 80), run('b', 180, 240, 70), run('c', 330, 590, 80)), { a: 'before', b: 'after' }, 'a name is in the way');
  assert.deepEqual(seats(run('short', 150, 200, 120), run('long', 50, 500, 30)), { short: 'after', long: 'before' }, 'a line to a lower row is in the way');
  assert.deepEqual(seats(run('short', 150, 200, 60), run('long', 76, 500, 30)), { short: 'after', long: 'before' }, 'a line is wide: its edge covers what stands close to its middle');
  assert.deepEqual(seats(run('a', 100, 160, 80), run('b', 252, 320, 80)), { a: 'before', b: 'after' }, 'too near to the line before it on its row');
  assert.deepEqual(seats(run('late', 560, 600, 90, true), run('early', 480, 600, 90, true)), { early: 'before' }, 'no name covers the line of an earlier one');
});

test('a line that gets wide in a climb has no notch in its edge', () => {
  for (const width of [21, 36, 72]) for (let from = 60; from < 320; from += 5) {
    const { points } = stroke([[0, 300], [200, 300, 0.9 * width], [200, 168, 0.9 * width], [400, 168]], 3), wide = swell(points, [[from, Infinity]], width);
    let most = -Infinity, back = 0; points.forEach((p, i) => { const x = p.x - p.nx * wide[i] / 2; if (p.nx > 0.7) { back = Math.max(back, most - x); most = Math.max(most, x); } }); // the left edge of the climb
    assert.ok(most > 0 && back < 0.5, `${width} wide, from ${from}: ${back.toFixed(1)} px back`);
  }
});

test('a line is wide in its runs and thin between them, also when a run is shorter than its steps', () => {
  const { points } = stroke([[0, 20], [300, 20]], 3), wide = (...runs) => { const w = swell(points, runs, 72); return (x) => w[Math.round(x / 3)]; };
  const twice = wide([-90, 60], [150, Infinity]), thin = twice(105); assert.ok(thin < 24); assert.deepEqual([0, 60, 150, 300].map(twice), [72, 72, 72, 72]); assert.ok(twice(75) < 72 && twice(75) > thin);
  assert.ok(wide([100.2, 100.9])(99) > 66); // shorter than a step
  const past = wide([-90, -10]); assert.ok(past(0) > thin && past(0) < 72); assert.equal(past(60), thin); // over before the line begins
});

test('a lane has room for its labels, and the open one takes what is free', () => {
  for (let levels = 1; levels <= 30; levels++) for (const room of [0, 420, 700, 1300]) for (const tracks of [0, 1, 5]) for (const narrow of [false, true]) for (const lines of [1, 2]) {
    const s = shapeOf({ levels, tracks, open: true, room, lines, narrow }), what = `${levels} steps, ${tracks} rows, ${room} px, a name of ${lines}`;
    assert.ok(s.line / 2 <= s.row - 10, `${what}: a label meets the line`); assert.ok(s.ground - levels * s.row - s.line / 2 >= 40 + 32 * lines - 1e-6, `${what}: the line meets the name`);
    assert.ok(s.tall >= room - 1e-6 && s.line % 3 === 0, what);
  }
  assert.equal(shapeOf({ levels: 7, open: true, room: 600 }).tall, 600); assert.equal(shapeOf({ levels: 0, open: true, room: 600 }).tall, 600);
  assert.deepEqual(shapeOf({ levels: 5, tracks: 2, room: 900 }), shapeOf({ levels: 5, tracks: 2 }), 'a low lane stays low');
  assert.ok(shapeOf({ levels: 5 }).tall < shapeOf({ levels: 5, tracks: 2 }).tall);
});

test('one line says where an agent stands', () => {
  const steps = [['done', 60, 40], ['now', 40], ['todo']], line = (o, helpers = [], brief) => gist({ agent: agent('a', [[60, 4]], o), helpers }, NOW, brief);
  assert.equal(line({ status: 'working', plan: plan(...steps) }), 'Step 2 of 3: x');
  assert.equal(line({ status: 'working', plan: plan(...steps), now: { label: 'Reading', target: '/a/b.ts' } }, [], true), 'Step 2 of 3. Reading b.ts');
  assert.equal(line({ status: 'working' }), 'Thinking');
  assert.equal(line({ status: 'needs', ask: { t: ago(4), questions: [{ question: 'Feet or metres?' }] } }), 'Asked 4 min ago: Feet or metres?');
  assert.equal(line({ status: 'idle', plan: plan(['done', 9, 4]) }, [agent('k', [[9, 0]], { status: 'working' })]), 'The only step is done. Waiting for 1 helper');
  assert.equal(line({ plan: plan(...steps) }), 'Step 2 of 3. Closed 4 min ago');
  assert.equal(line({ status: 'done' }), 'Finished 4 min ago', 'a helper whose agent is gone has a lane of its own');
});

test('a moment tells the step and the action, or how long it waited', () => {
  const a = agent('a', [[60, 40], [20, 0]], { status: 'working', plan: plan(['done', 60, 30], ['now', 30]), acts: [{ t: ago(50), end: ago(49), label: 'Run the tests', ok: false }] });
  assert.deepEqual(whatAt(a, ago(49.5), NOW), { step: 'Step 1: x', did: 'Run the tests, failed' });
  assert.deepEqual(whatAt(a, ago(45), NOW), { step: 'Step 1: x', did: 'Working' });
  assert.deepEqual(whatAt(a, ago(25), NOW), { step: 'Step 2: x', did: 'Waited 20 min' });
  assert.equal(whatAt(a, ago(70), NOW).did, 'Not started yet');
  assert.equal(whatAt(agent('b', [[60, 40]]), ago(10), NOW).did, 'Closed');
  assert.equal(whatAt(agent('c', [[60, 40]], { status: 'idle' }), ago(10), NOW).did, 'Waited 40 min');
});

test('the list holds every step, helper, question and wait inside the range', () => {
  const { at, agents } = demo(40, NOW), { lanes } = lanesOf(agents, at, 60 * MIN), list = eventsOf(lanes, at - 60 * MIN, at), said = list.filter((e) => e.id === 'demo-1').map((e) => e.text);
  assert.deepEqual(said, ['Asked you: Turn the seat lock on for every ferry, or start with one route?', 'Step 5 done: Run every test', 'Step 4 done: Show a taken seat in the calendar', 'Helper: Review the seat lock for security', 'Step 3 done: Lock the seat while someone books it', 'Step 2 done: Write a test that shows the bug', 'Went on', 'Waited', 'Step 1 done: Read how a booking is saved', 'Helper: Find every place that books a seat', 'Started']);
  assert.ok(list.every((e, i) => !i || e.t <= list[i - 1].t));
  assert.equal(list.find((e) => e.text === 'Waited').long, '10 min');
});

test('the steps of a made-up agent lie inside its own runs', () => {
  for (const second of [0, 20, 40, 62]) for (const a of demo(second, NOW).agents) for (const s of a.plan?.steps ?? []) for (const t of [s.startedAt, s.doneAt])
    if (t) assert.ok(a.spans.some(([from, to]) => t >= from - 1 && t <= to + 1), `${a.id}, second ${second}: ${s.text}`);
});

test('a step says when it was done, how long it took and what failed', () => {
  assert.deepEqual(stepWords({ state: 'todo', text: 'Ship it' }, 6), ['Step 7: Ship it', 'Not started yet']);
  assert.deepEqual(stepWords({ state: 'now', text: 'Test it' }, 1), ['Step 2: Test it', 'In progress']);
  const [name, done, acts] = stepWords({ state: 'done', text: 'Test it', startedAt: ago(9), doneAt: ago(4), acts: 3, failed: 1 }, 1);
  assert.equal(name, 'Step 2: Test it'); assert.match(done, /^Done at .+ after 5 min$/); assert.equal(acts, '3 actions, 1 failed check');
});
