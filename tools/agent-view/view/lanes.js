// The Timeline without a page: which agents get a lane, where their steps and helpers stand on the clock, and what to
// say about them. The drawing is in time.js.
import { STATUS, allDone, finished, isLive, many, runsOf, say, span, standing, stepsOf, took } from './parts.js';

const MIN = 60e3, clock = new Intl.DateTimeFormat([], { hour: 'numeric', minute: '2-digit' });
export const RANGES = [30, 60, 180, 720].map((n) => n * MIN);
export const rangeName = (r) => r < 60 * MIN ? `${r / MIN} min` : many(r / MIN / 60, 'hour');
export const timeOf = (t) => clock.format(t);

// ---- Which agents ------------------------------------------------------------------------------------
// A helper of a helper also hangs on the line of the agent that a person started.
export function rootOf(agent, agents) {
  let a = agent, up;
  while (a.parent && (up = agents.find((x) => x.id === a.parent))) a = up;
  return a;
}
const lastRun = (a) => a.spans?.at(-1)?.[1] ?? a.last;
function families(agents) {
  const all = new Map(agents.filter((a) => rootOf(a, agents) === a).map((a) => [a, { agent: a, helpers: [] }]));
  for (const a of agents) if (!all.has(a)) all.get(rootOf(a, agents)).helpers.push(a);
  return [...all.values()].map((f) => ({ ...f, live: [f.agent, ...f.helpers].some(isLive), last: Math.max(...[f.agent, ...f.helpers].map(lastRun)) }));
}

// The oldest stands on top and a new one comes in at the bottom, so no lane ever changes its place.
export const older = (a, b) => a.started - b.started || (a.id < b.id ? -1 : 1);

// Who gets a lane: whoever worked inside the range, whoever works now, and the chosen one.
export function lanesOf(agents, now, range, chosen) {
  const all = families(agents), mine = chosen && rootOf(chosen, agents), wanted = (r) => (f) => f.live || f.agent === mine || f.last >= now - r;
  const lanes = all.filter(wanted(range)).sort((a, b) => older(a.agent, b.agent));
  return { lanes, rest: all.length - lanes.length, wider: RANGES.find((r) => r > range && all.filter(wanted(r)).length > lanes.length) };
}

// The range to begin with: the shortest that shows everyone at work from their start, but never more than three hours.
// When nobody works, the shortest that shows somebody.
export function firstRange(agents, now) {
  const all = families(agents), live = all.filter((f) => f.live), back = (t) => (now - t) * 1.02;
  const need = live.length ? Math.min(180 * MIN, Math.max(...live.map((f) => back(f.agent.spans?.[0]?.[0] ?? f.agent.started)))) : Math.min(...all.map((f) => back(f.last)));
  return RANGES.find((r) => r >= need) ?? RANGES.at(-1);
}
// The shortest range in which one agent did something.
export const rangeFor = (agent, agents, now) => { const f = families(agents).find((x) => x.agent === rootOf(agent, agents)); return f.live ? RANGES[0] : RANGES.find((r) => r >= (now - f.last) * 1.02) ?? RANGES.at(-1); };

// ---- Where things stand on the clock -----------------------------------------------------------------
// Round times of the day, far enough apart to read.
const EVERY = [5, 10, 15, 30, 60, 120, 180].map((n) => n * MIN);
export function clockMarks(now, range, width, gap = 72) {
  const step = EVERY.find((s) => s / range * width >= gap) ?? EVERY.at(-1), zone = new Date(now).getTimezoneOffset() * MIN, out = [];
  for (let t = Math.ceil((now - range - zone) / step) * step + zone; t <= now; t += step) out.push(t);
  return out;
}

// How the work climbed: one stop for each moment at which steps were done. A step without a time counts from the done
// step before it in the plan, and without one it was done before the line begins (base).
// order says which step stands on which level: first the done ones as they were done, then the current one, then the rest.
export function climbOf(agent) {
  let t = 0;
  const steps = stepsOf(agent).map((s, i) => ({ i, done: s.state === 'done', t: s.state === 'done' ? t = s.doneAt ?? t : 0 })), at = standing(agent), stops = [];
  const done = steps.filter((s) => s.done).sort((a, b) => a.t - b.t || a.i - b.i), left = steps.filter((s) => !s.done);
  done.forEach((s, i) => { const last = stops.at(-1); if (last?.t === s.t) last.level = i + 1; else if (s.t) stops.push({ t: s.t, level: i + 1 }); });
  return { base: done.filter((s) => !s.t).length, stops, order: [...done, ...left.filter((s) => s.i === at), ...left.filter((s) => s.i !== at)].map((s) => s.i) };
}

// Stops too close to draw become one rise: the later one also takes the steps of the one before it. What stands too
// close to where the line begins is the level on which it begins.
export function apart({ base, stops }, xOf, first, gap) {
  const kept = []; let low = base;
  for (const s of stops.toReversed()) {
    const x = xOf(s.t);
    if (x - first < gap) { low = s.level; break; }
    if (!kept.length || xOf(kept[0].t) - x >= gap) kept.unshift(s);
  }
  return { low, rises: kept.map((s, i) => ({ t: s.t, up: s.level - (i ? kept[i - 1].level : low) })) };
}
// The time of the climb that reaches a level. Nothing for a level on which the line begins, or that it does not reach yet.
export function riseOf({ low, rises }, level) {
  let top = low;
  return level > low ? rises.find((r) => (top += r.up) >= level)?.t : undefined;
}
// Between two such states every rise has a part of its height, so nothing jumps when stops become one or part again.
export function blend(a, b, share) {
  if (share >= 1 || a === b) return b;
  const up = new Map();
  for (const [from, part] of [[a, 1 - share], [b, share]]) for (const r of from.rises) up.set(r.t, (up.get(r.t) ?? 0) + r.up * part);
  return { low: a.low + (b.low - a.low) * share, rises: [...up].sort(([s], [t]) => s - t).map(([t, up]) => ({ t, up })) };
}

// Where each climb ends and how wide its bends are. A bend takes its room from the stretch before it, up to the climb
// there. Between two states a climb takes only as much of it as it is high, and makes way for the one behind it: so a
// line that loses a climb ends its move in the shape it then has.
export function roomFor(climbs, start, most) {
  const out = climbs.map((c, i) => {
    let from = Math.max(start, c.x - 2 * most);
    for (const o of climbs.slice(0, i)) if (o.x > from) from += (o.x - from) * Math.min(1, o.to - o.from);
    return { ...c, room: from, r: Math.max(0, c.x - from) / 2 };
  });
  for (let i = out.length - 2; i >= 0; i--) { const c = out[i], next = out[i + 1]; c.x = Math.min(c.x, next.x - 2 * next.r); c.r = Math.min(c.r, Math.max(0, c.x - c.room) / 2); }
  return out;
}
// The corners of one climb that ends at x: two bends of radius r, and a straight part between them if it is high.
export function bends(x, from, to, r) {
  const high = Math.abs(from - to), turn = high >= 2 * r ? Math.PI / 2 : Math.acos(1 - high / (2 * r)), half = r * Math.tan(turn / 2) * Math.cos(turn), mid = x - r * Math.sin(turn);
  return high < 0.3 ? [] : [[mid - half, from, r], [mid + half, to, r]];
}

// An agent without a plan shows some of its actions. A mark that is there stays, so no mark changes its place while time
// goes on. from, to: where marks may stand.
export function flagsOf(kept, acts, xOf, { from, to, gap, most }) {
  const out = [...kept];
  if (!out.length) for (const a of acts.toReversed()) { const x = xOf(a.t); if (x <= to && (!out.length || xOf(out[0].t) - x >= gap)) out.unshift(a); }
  for (const a of acts) if (out.length && a.t > out.at(-1).t && xOf(a.t) <= to && xOf(a.t) - xOf(out.at(-1).t) >= gap) out.push(a);
  return out.filter((a) => xOf(a.t) >= from).slice(-Math.max(1, most));
}

// Every helper gets the highest row that is free. The short ones choose first, so a long one goes round them. One that
// still runs counts as long, and the newest of those chooses first.
export function rowsFor(runs, gap) {
  const rows = [], long = (r) => r.runs ? Infinity : r.x1 - r.x0, order = [...runs].sort((a, b) => (long(a) === long(b) ? 0 : long(a) - long(b)) || b.x0 - a.x0);
  return new Map(order.map((r) => {
    let i = rows.findIndex((row) => row.every((o) => r.x0 > o.x1 + gap || r.x1 < o.x0 - gap));
    if (i < 0) i = rows.push([]) - 1;
    rows[i].push(r);
    return [r.id, i];
  }));
}

// Where the name of each helper stands: before its run, or after it. A name never covers another run or name on its row,
// nor a line that goes further down. runs: with wide, the width of the name. pad: the room between a line and a name.
export function seatsFor(runs, rows, { left, right, pad }) {
  const seats = new Map(), names = [];
  for (const r of runs) {
    const row = rows.get(r.id), clear = (a, b) => a >= left && b <= right && names.every((n) => n.row !== row || b < n.a || a > n.b)
      && runs.every((o) => o === r || rows.get(o.id) < row || (rows.get(o.id) === row ? b <= o.x0 - pad || a >= o.x1 + pad : ![o.x0, o.runs ? NaN : o.x1].some((x) => x > a - pad && x < b + pad)));
    const seat = [['before', r.x0 - pad - r.wide], ['after', r.x1 + pad]].find(([, a]) => clear(a, a + r.wide));
    if (seat) { names.push({ row, a: seat[1], b: seat[1] + r.wide }); seats.set(r.id, seat[0]); }
  }
  return seats;
}

// How tall a lane is, and where its line stands in it. levels: how many steps the plan has. tracks: rows for helpers.
// lines: how many the name takes.
// The open lane gets one row for each step, so no two labels can meet: room is the height that is free for it. The line may
// be so thick that a label still fits between two levels.
export function shapeOf({ levels, tracks = 0, open, room = 0, lines = 1, narrow }) {
  if (!open) { const rise = levels ? 30 : 0, line = 21, ground = 62 + line / 2 + rise; return { tall: ground + line / 2 + tracks * 18 + 16, ground, row: rise / (levels || 1), line, pitch: 18 }; }
  const pitch = tracks > 3 ? 30 : 40, text = 40 + 32 * lines, foot = 20, need = levels ? levels * 28 + 36 : 200, free = Math.max(need, room - text - foot - tracks * pitch);
  const line = Math.min(narrow ? 36 : 72, Math.max(21, Math.floor(2 * ((free + 20) / (levels + 2) - 10) / 3) * 3)), row = levels ? Math.min(132, (free - line) / levels) : 0;
  return { tall: text + free + tracks * pitch + foot, ground: text + free - line / 2, row, line, pitch };
}

// ---- What to say -------------------------------------------------------------------------------------
// One line under the name. brief: the steps already stand on the wall, so it tells the action instead.
export function gist({ agent, helpers }, now, brief) {
  const steps = stepsOf(agent), i = standing(agent), busy = helpers.filter(isLive).length, q = agent.ask?.questions?.[0]?.question;
  if (agent.status === 'needs') return `Asked ${span(now - (agent.ask?.t ?? agent.last))} ago${q ? `: ${q}` : ''}`;
  const where = !steps.length ? '' : allDone(agent) ? finished(steps.length) : `Step ${i + 1} of ${steps.length}`, and = (what) => [where, what].filter(Boolean).join('. ');
  if (agent.status === 'closed' || agent.status === 'done') return and(`${STATUS[agent.status]} ${span(now - agent.last)} ago`);
  if (agent.status === 'idle') return and(busy ? `Waiting for ${many(busy, 'helper')}` : 'Waiting for your next message');
  return where && !brief && i >= 0 ? `${where}: ${steps[i].text}` : and(agent.hold ? 'It may need your permission' : say(agent.now) || 'Thinking');
}

// What an agent did at one moment: its step, and its action or its wait. near: how far the pointer may miss an action.
export function whatAt(agent, t, now, near = 0) {
  const { spans = [], acts = [] } = agent, open = agent.status !== 'closed' && agent.status !== 'done', i = spans.findLastIndex(([from]) => from <= t);
  if (t < agent.started) return { did: 'Not started yet' };
  if (!open && t > agent.last) return { did: STATUS[agent.status] };
  const k = stepsOf(agent).findIndex((s) => s.startedAt <= t && t < (s.doneAt ?? now + 1)), step = k < 0 ? '' : `Step ${k + 1}: ${stepsOf(agent)[k].text}`;
  const works = i >= 0 && (t <= spans[i][1] + near || (agent.status === 'working' && i === spans.length - 1));
  if (!works) { const to = spans[i + 1]?.[0] ?? now; return { step, did: i < 0 ? 'Nothing is known about this time' : `Waited ${span(to - spans[i][1])}` }; }
  const act = acts.findLast((a) => a.t <= t + near && (a.end ?? now) >= t - near);
  return { step, did: act ? `${say(act)}${act.ok === false ? ', failed' : ''}` : 'Working' };
}

export function stepWords(s, i) {
  const state = { blocked: 'It cannot go on', now: s.startedAt ? `Since ${timeOf(s.startedAt)}` : 'In progress', todo: 'Not started yet', done: `Done${s.doneAt ? ` at ${timeOf(s.doneAt)}` : ''}${took(s) && `, after ${took(s)}`}` }[s.state];
  return [`Step ${i + 1}: ${s.text}`, state, s.acts ? `${many(s.acts, 'action')}${s.failed ? `, ${many(s.failed, 'failed check')}` : ''}` : ''].filter(Boolean);
}
// A helper can rest for an hour and be sent back to work. Only the work counts.
export function helperWords(k, now) {
  const runs = runsOf(k, now), [from, to] = runs.at(-1);
  const long = isLive(k) ? `Works for ${span(to - from)}: ${say(k.now) || 'thinking'}` : runs.length > 1 ? `${timeOf(runs[0][0])} to ${timeOf(to)}, ${span(runs.reduce((n, [a, b]) => n + b - a, 0))} of work` : `${timeOf(from)}, for ${span(to - from)}`;
  return [k.name, k.type && `Helper of the type ${k.type}`, long, k.status === 'closed' && STATUS.closed].filter(Boolean);
}

// The same as a list, newest first: everyone who cannot see the lines, or wants the exact time, reads this.
export function eventsOf(lanes, from, now) {
  const out = [];
  for (const { agent, helpers } of lanes) {
    const add = (t, text, long = '') => t >= from && t <= now && out.push({ t, id: agent.id, name: agent.name, text, long });
    runsOf(agent, now).forEach(([a, b], i, all) => { add(a, i || a > agent.started + MIN ? 'Went on' : 'Started', span(b - a)); if (all[i + 1]) add(b, 'Waited', span(all[i + 1][0] - b)); });
    stepsOf(agent).forEach((s, i) => s.state === 'done' && add(s.doneAt, `Step ${i + 1} done: ${s.text}`, took(s)));
    for (const k of helpers) { runsOf(k, now).forEach(([a, b], i, all) => add(a, `${isLive(k) && !all[i + 1] ? 'Helper at work' : i ? 'Helper went on' : 'Helper'}: ${k.name}`, span(b - a))); if (k.status === 'closed') add(k.last, `Helper closed: ${k.name}`); }
    if (agent.status === 'needs') add(agent.ask?.t ?? agent.last, `Asked you: ${agent.ask?.questions?.[0]?.question ?? 'a question'}`, span(now - (agent.ask?.t ?? agent.last)));
    if (agent.status === 'closed') add(agent.last, STATUS.closed);
  }
  return out.sort((a, b) => b.t - a.t);
}
