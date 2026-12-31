// The Timeline view: every agent on one clock. Its line runs to the right until now, and climbs one level with each step
// that is done, so its height is its progress file. A helper hangs on the line of the agent that started it.
// Where things stand, and what to say about them, is in lanes.js.
import { badge } from './board.js';
import { RANGES, apart, bends, blend, climbOf, clockMarks, eventsOf, firstRange, flagsOf, gist, helperWords, lanesOf, older, rangeFor, rangeName, riseOf, roomFor, rootOf, rowsFor, seatsFor, shapeOf, stepWords, timeOf, whatAt } from './lanes.js';
import { fit, fits, pointAt, ribbon, stroke, trace, way } from './line.js';
import { CSS, DOOR, HAND, burst, calm, clock } from './motion.js';
import { lookOf } from './paint.js';
import { STATUS, doing, dress, h, headline, icon, isLive, many, put, runsOf, say, stepsOf, sync } from './parts.js';

const THIN = 0.28; // how wide a line is while its agent waits, as a share of its full width
const MOVE = 520, NAMES = ['top', 'ground', 'row', 'line', 'pitch', 'in', 'mix', 'tint', 'out'];
let wanted = 0;    // the range a person chose. It stays for the next time this view opens.

// How wide the line is at x: full while the agent works, thin while it waits.
function swell(runs, line) {
  const soft = 8 + 0.3 * line;
  return (x) => {
    const away = runs.reduce((least, [a, b]) => Math.min(least, Math.max(a - x, x - b, 0)), Infinity), near = Math.max(0, 1 - away / soft);
    return line * (THIN + (1 - THIN) * near * near * (3 - 2 * near));
  };
}
// Where a finished step stands: on the line, in front of it, or as the one number on its start. before: how many steps were
// done before the line can show them. column: there is room for their names in front of it.
const spotOf = (level, { before, column }) => (level > before ? 'line' : column ? 'front' : level === before ? 'start' : null);
// The levels that a low lane marks: the start of the line and the top of each climb.
const topsOf = ({ low, rises, before }) => { let top = low; return new Set([before, ...rises.map((r) => (top += r.up))]); };
// A ribbon with a width of its own at every point. The middle stripe goes first and a little wider, so no seam shows.
// wall: the colour of an edge around it, for a ribbon that runs over others.
function brush(ctx, points, widths, stripes, wall) {
  const edge = (share, more, back) => { for (let j = 0; j < points.length; j++) { const i = back ? points.length - 1 - j : j, p = points[i], off = widths[i] * share + more; ctx.lineTo(p.x + p.nx * off, p.y + p.ny * off); } };
  const lay = (a, b, more, colour) => { ctx.beginPath(); edge(a, -more); edge(b, more, true); ctx.fillStyle = colour; ctx.fill(); };
  if (wall) lay(-0.5, 0.5, 3, wall);
  lay(-1 / 6, 1 / 6, 0.75, stripes[1]); lay(1 / 6, 0.5, 0, stripes[0]); lay(-0.5, -1 / 6, 0, stripes[2]);
}

export function timeline({ pick, begin = 'first', quick = false }) {
  const choose = h('div', { class: 'choose', role: 'group', 'aria-label': 'How far back' }, RANGES.map((r) => h('button', { type: 'button', onclick: (e) => show(r, e) }, rangeName(r))));
  const keys = h('ul', { class: 'keys' }, [['works', 'Working'], ['waits', 'Waiting'], ['did', 'Step done']].map(([sign, name]) => h('li', { 'data-sign': sign }, h('i'), name)));
  const flat = h('button', { type: 'button', class: 'flat', onclick: () => { listed = !listed; hush(); settle('still'); } }, 'As a list');
  const hours = h('ol', { class: 'hours', 'aria-hidden': 'true' }), ruler = h('div', { class: 'ruler' }, choose, keys, flat, hours);
  const rest = h('div', { class: 'others' }, h('p'), h('button', { type: 'button', onclick: (e) => { show(further, e); if (!further) choose.querySelector('[aria-pressed="true"]').focus({ preventScroll: true }); } })), sheet = h('div', { class: 'sheet' }, rest);
  const rows = h('tbody'), list = h('div', { class: 'events', hidden: true }, h('table', {}, h('caption', { class: 'unseen' }, 'What happened, newest first'), h('thead', {}, h('tr', {}, ['Time', 'Agent', 'What happened', 'Took'].map((c) => h('th', { scope: 'col' }, c)))), rows));
  const tip = h('div', { class: 'tip', 'aria-hidden': 'true' }), news = h('p', { class: 'unseen', role: 'status' });
  const root = h('section', { class: 'stage lanes', 'aria-label': 'Timeline' }, ruler, sheet, list, tip, news);
  const lanes = new Map(), ends = new WeakMap(), pen = document.createElement('canvas').getContext('2d'); // ends: the time at which each label ends
  let W = 0, H = 0, font, left = 24, right = 0, agent, all = [], now = 0, range = 0, further, order = [], marks = [], listed = false, picked, touched = false, moved = 0, timer, soon;
  const time = clock(draw), v = time.values, at = (l, n) => v[`${l.id} ${n}`];
  const show = (r, event) => { wanted = range = r; settle(event.detail ? 'move' : 'still'); };

  function lane(id) {
    const l = { id, size: 0, flags: [], points: [], canvas: h('canvas', { class: 'line', 'aria-hidden': 'true' }), mark: badge(), hair: h('i', { class: 'hair' }), tags: h('div', { class: 'tags', 'aria-hidden': 'true' }), posts: h('div', { class: 'posts' }), call: h('button', { type: 'button', class: 'call' }), words: h('p', { class: 'gist' }) };
    l.el = h('section', { class: 'lane', role: 'group', onclick: (e) => { const to = e.target.closest('[data-agent]')?.dataset.agent ?? id; to === agent.id && touched ? point(e) : pick(to, e); } }, l.canvas, l.hair, l.tags, l.posts, l.mark.el, h('div', { class: 'say' }, l.call, l.words));
    lanes.set(id, l); return l;
  }
  // Labels that change their place fade out where they were, from the strength they have now.
  function fade(l, labels) {
    const ghost = l.tags.cloneNode(), gone = () => ghost.remove(), strong = (e) => getComputedStyle(e).opacity;
    ghost.append(...labels.map((e) => { const copy = e.cloneNode(true); copy.style.opacity = strong(e) * strong(e.firstChild); return copy; })); l.tags.before(ghost);
    ghost.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 120, easing: CSS.out }).finished.then(gone, gone);
  }
  const enter = (e, delay) => e.firstChild.animate([{ opacity: 0, transform: 'translateX(-8px)' }, { opacity: 1, transform: 'none' }], { duration: 240, delay, easing: CSS.out, fill: 'backwards' });
  function drop(l) { l.el.remove(); lanes.delete(l.id); order = order.filter((o) => o !== l); for (const n of NAMES) delete v[`${l.id} ${n}`]; }

  // What stands on a line: every step in the open lane, only the top of each climb in a low one, some actions when there is no plan.
  function pointsOf(l, aim) {
    const steps = stepsOf(l.agent), out = [], tops = topsOf(l.goal), were = topsOf(l.old), pad = Math.max(22, l.shape.line / 6 + 14), seats = l.open ? seatsFor(l.kids, l.rows, { left, right: W - 8, pad }) : new Map();
    l.climb.order.forEach((i, k) => {
      const s = steps[i], done = s.state === 'done', gone = !l.open && !tops.has(k + 1); if (gone && !(done && were.has(k + 1))) return;
      out.push({ key: `s${i}`, level: k + 1, done, gone, state: s.state, text: String(i + 1), tag: l.open && s.text, lines: stepWords(s, i) });
    });
    if (l.open && !steps.length) {
      const acts = l.agent.acts ?? [], fresh = new Map(acts.map((a) => [a.id, a])), { ground, line } = l.shape;
      l.flags = flagsOf(l.range === range ? l.flags : [], acts, aim, { from: left + 90, to: right - 44, gap: 36, most: Math.min(8, Math.floor((ground - line / 2 - 84) / 26)) }).map((a) => fresh.get(a.id) ?? a); l.range = range;
      l.flags.forEach((a, i) => { const what = `${say(a)}${a.ok === false ? ', failed' : ''}`; out.push({ key: a.id, act: a, up: 26 * i + 22, state: 'act', icon: a.kind, tag: what, lines: [what, timeOf(a.t)] }); });
    }
    for (const r of l.kids) if (l.rows.get(r.id) < l.most) out.push({ key: `k ${r.id}`, id: r.id, k: r.k, pad, seat: seats.get(r.id), state: r.id === agent.id ? 'kid on' : 'kid', look: lookOf(r.k), icon: doing(r.k), tag: seats.has(r.id) && r.k.name, lines: helperWords(r.k, now) });
    return out;
  }

  // how: 'first' (the lines are drawn), 'move' or 'still' (everything is in its place at once)
  function settle(how) {
    if (!agent || !W) return;
    const still = how === 'still' || calm(), first = how === 'first' && !still, moving = !still && !first, other = picked !== agent.id;
    range = wanted ? range || wanted : Math.max(range, firstRange(all, now)); picked = agent.id; // a range nobody chose can grow with the work
    if (other) hush(), range = Math.max(range, rangeFor(agent, all, now));
    if (!moving) root.classList.add('still');
    moved = moving ? performance.now() : 0; // when the last move began
    const narrow = W < 560, mine = rootOf(agent, all), found = lanesOf(all, now, range, agent), view = H ? H - ruler.offsetHeight : 0;
    further = found.wider; left = narrow ? 16 : 24; right = W - (narrow ? 40 : 56);
    const aim = (t) => right - (now - t) / range * (right - left);
    [...choose.children].forEach((b, i) => b.setAttribute('aria-pressed', RANGES[i] === range)); flat.setAttribute('aria-pressed', listed); sheet.hidden = listed; list.hidden = !listed;
    const here = found.lanes.map((f) => { const known = lanes.get(f.agent.id), l = known ?? lane(f.agent.id); return Object.assign(l, f, { fresh: !known, leaving: false, open: f.agent === mine }); });
    for (const l of lanes.values()) if (!here.includes(l)) Object.assign(l, { leaving: true, fresh: false });
    order = [...lanes.values()].sort((a, b) => older(a.agent, b.agent));
    order.forEach((l, i) => { if (sheet.children[i] !== l.el) sheet.insertBefore(l.el, sheet.children[i]); l.el.style.zIndex = i + 1; }); rest.style.zIndex = order.length + 1;
    pen.font = `600 13px ${font}`;
    for (const l of here) {
      l.begun = l.agent.spans?.[0]?.[0] ?? l.agent.started; l.over = l.agent.status === 'closed' || l.agent.status === 'done'; l.climb = climbOf(l.agent);
      l.kids = l.helpers.filter((k) => isLive(k) || aim(k.last) > left).map((k) => ({ id: k.id, k, x0: aim(k.started), x1: isLive(k) ? right : aim(k.last), runs: isLive(k), wide: Math.ceil(pen.measureText(k.name).width) }));
      l.rows = rowsFor(l.kids, 28); l.depth = l.kids.length ? 1 + Math.max(...l.rows.values()) : 0;
    }
    pen.font = `700 24px ${font}`; for (const l of here) l.lines = l.open && pen.measureText(l.agent.name).width > W - (narrow ? 92 : 128) ? 2 : 1;
    rest.hidden = !found.rest; put(rest.firstChild, `${many(found.rest, 'agent')} did nothing in the last ${rangeName(range).replace(/^1 /, '')}`); rest.lastChild.hidden = !further; put(rest.lastChild, further ? `Show ${rangeName(further)}` : '');
    const foot = rest.hidden ? 0 : 26 + rest.firstChild.offsetHeight; // on a narrow screen the words take two lines
    const low = here.map((l) => shapeOf({ levels: l.climb.order.length, tracks: Math.min(2, l.depth) })), free = view - low.reduce((n, s) => n + s.tall, 0) - foot;
    here.forEach((l, i) => { const big = shapeOf({ levels: l.climb.order.length, tracks: Math.min(6, l.depth), open: true, room: free + low[i].tall, lines: l.lines, narrow }); l.shape = l.open ? big : low[i]; l.most = l.open ? 6 : 2; l.gap = Math.max(40, 1.15 * big.line); });
    let y = 0; for (const l of order) { l.top = y; if (!l.leaving) y += l.shape.tall; }
    const full = Math.max(view, y + foot); sheet.style.height = `${moving ? Math.max(full, sheet.offsetHeight) : full}px`;

    const sets = {}, goes = [], move = (name, to, ms = MOVE, then) => { if (moving) goes.push([name, to, ms, { ease: DOOR }, then]); else sets[name] = to; };
    move('range', Math.log(range), 420); move('rest', y, MOVE, () => { sheet.style.height = `${full}px`; });
    for (const [i, l] of [...order].entries()) {
      const name = (n) => `${l.id} ${n}`, { ground, row, line, pitch } = l.shape;
      if (l.leaving) { if (!moving) { drop(l); continue; } move(name('top'), l.top); move(name('out'), 1, MOVE, () => l.leaving && lanes.has(l.id) && drop(l)); continue; }
      sets[name('out')] = 0;
      if (l.fresh) {
        const below = order.slice(i + 1).find((o) => !o.fresh);
        for (const [n, x] of Object.entries({ top: moving ? (below ? at(below, 'top') : v.rest) : l.top, ground, row, line, pitch, in: still ? 1 : 0, mix: 1, tint: 1 })) sets[name(n)] = x;
        if (!still) goes.push([name('in'), 1, first && !quick ? 900 : 600, { ease: HAND, wait: first ? i * 60 + (quick ? 0 : 120) : 240 }]);
      } else if (still) for (const n of ['in', 'mix', 'tint']) sets[name(n)] = 1;
      for (const [n, x] of Object.entries({ top: l.top, ground, row, line, pitch })) if (moving || !l.fresh) move(name(n), x);
      const x0 = aim(l.begun), state = apart(l.climb, aim, x0, l.gap);
      state.before = state.low + state.rises.reduce((n, r) => n + (aim(r.t) < Math.max(x0, left) + 40 ? r.up : 0), 0); state.column = l.open && x0 - left >= 140;
      const key = JSON.stringify(state), done = stepsOf(l.agent).filter((s) => s.state === 'done').length;
      if (l.key !== key) {
        const rose = l.done != null && done > l.done;
        l.old = !moving || !l.goal ? state : at(l, 'mix') < 0.7 ? l.old : l.goal; // where the numbers stand now
        l.had = moving && l.goal ? blend(l.had, l.goal, at(l, 'mix')) : state; l.goal = state; l.key = key;
        if (moving && !l.fresh) { sets[name('mix')] = 0; goes.push([name('mix'), 1, MOVE, { ease: DOOR }, rose ? () => cheer(l) : null]); }
      } else if (at(l, 'mix') === 1) l.old = l.goal;
      l.done = done;
      const look = lookOf(l.agent);
      if (l.look?.wall !== look.wall) {
        l.under = moving && l.look ? l.under ?? l.look : null; l.look = look; dress(l.el, { '--ink': look.ink, '--on': look.wall, ...(!l.under && { '--wall': look.wall }) });
        if (l.under) { sets[name('tint')] = 0; goes.push([name('tint'), 1, 640, {}, () => { l.under = null; dress(l.el, { '--wall': l.look.wall }); time.set({}); }]); }
      } else if (still && l.under) { l.under = null; dress(l.el, { '--wall': look.wall }); }
      put(l.call, l.agent.name); l.el.setAttribute('aria-label', l.agent.name); put(l.words, gist(l, now, l.open && l.climb.order.length > 0));
      l.el.toggleAttribute('data-open', l.open); l.el.dataset.lines = l.lines; l.open ? l.call.setAttribute('aria-current', 'true') : l.call.removeAttribute('aria-current');
      l.mark.face(doing(l.agent), l.agent.status === 'working' && !!l.agent.now, still);
      const next = order[i + 1], seen = moving && !l.fresh ? (next ? at(next, 'top') ?? 0 : v.rest) - at(l, 'top') : 0; // until the next lane has slid over its end
      const size = Math.ceil(Math.max(l.shape.tall, seen)); if (!fits(l.canvas, W, size)) { l.ctx = fit(l.canvas, W, size); l.size = size; }
      for (const r of l.kids) {
        const to = l.rows.get(r.id), track = `${r.id} row`, grow = `${r.id} in`, known = v[grow] != null, was = l.ran?.get(r.id);
        if (!known || still) Object.assign(sets, { [track]: to, [grow]: still ? 1 : 0 }); else move(track, to, 420);
        if (!known && !still) goes.push([grow, 1, 560, { ease: HAND, wait: first ? 500 : 0 }]);
        else if (moving && was != null && (was === 0) !== r.runs) {
          // It comes back to the line, or it is sent back to work and goes on from where its line had ended.
          const up = done * row + line / 2 + pitch * (to + 0.6), from = Math.max(-60, r.x0), run = r.x1 - from;
          sets[grow] = r.runs ? (up + Math.max(0, aim(was) - from)) / (up + run) : (up + run) / (2 * up + run); goes.push([grow, 1, 420, { ease: HAND }]);
        }
      }
      l.ran = new Map(l.kids.map((r) => [r.id, r.runs ? 0 : r.k.last])); // when the line of each helper ended; 0 while it still runs
      if (!l.open && moving && l.tags.firstChild) fade(l, [...l.tags.children]);
      l.points = pointsOf(l, aim); const held = l.posts.contains(document.activeElement);
      sync(l.posts, l.points, (p) => p.key, () => h('button', { type: 'button', class: 'post', tabindex: -1 }, h('b')), (e, p) => {
        p.post = e; e.dataset.state = p.state; if (p.id) e.dataset.agent = p.id; e.setAttribute('aria-label', p.lines.join('. ')); if (p.look) dress(e, { '--ink': p.look.ink, '--on': p.look.wall });
        if (!p.icon) put(e.firstChild, p.text); else if (e.dataset.icon !== p.icon) { e.dataset.icon = p.icon; e.firstChild.replaceChildren(icon(p.icon, 16)); }
      });
      if (held && !l.posts.contains(document.activeElement)) l.call.focus({ preventScroll: true }); // that mark is gone
      let n = 0;
      sync(l.tags, l.points.filter((p) => p.tag), (p) => p.key, () => h('span', { class: 'tag' }, h('span')), (e, p, isNew) => {
        p.label = e; e.dataset.state = p.state; put(e.firstChild, p.tag);
        if (isNew && moving) enter(e, 320 + 40 * n++);
      });
    }
    marks = clockMarks(now, range, right - left, narrow ? 64 : 80); sync(hours, [...marks, 'now'], String, () => h('li', {}, h('span')), (e, t) => put(e.firstChild, t === 'now' ? 'Now' : timeOf(t)));
    if (listed) sync(rows, eventsOf(here, now - range, now), (x) => `${x.t} ${x.id} ${x.text}`, () => h('tr', {}, h('td'), h('td'), h('td'), h('td')), (e, x) => [timeOf(x.t), x.name, x.text, x.long].forEach((s, i) => put(e.children[i], s)));
    time.set(sets);
    if (!moving) { void root.offsetHeight; root.classList.remove('still'); }
    for (const [name, to, ms, o, then] of goes) { const end = time.go(name, to, ms, o); if (then) end.then((done) => done && then()); }
    if (first && !quick) order.forEach((l, i) => [l.call, l.words].forEach((e) => e.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 320, delay: 160 + i * 60, easing: CSS.out, fill: 'backwards' })));
    if (other && !first) reveal(lanes.get(mine.id), moving);
    put(news, agent.status === 'needs' ? `${agent.name}: ${STATUS.needs}` : headline(agent));
  }
  // A step is done: three rings run out from the badge.
  function cheer(l) { const s = h('canvas', { class: 'sparks', 'aria-hidden': 'true' }); l.canvas.after(s); burst(s, fit(s, W, l.size), [], { x: l.tip.x, y: l.tip.y, reach: l.open ? 120 : 56, stripes: l.look.stripes }); }
  // The chosen lane comes into sight when it lies outside the window.
  function reveal(l, smooth) {
    const box = H ? root.getBoundingClientRect() : { top: 0, bottom: innerHeight }, high = box.top + ruler.offsetHeight, from = sheet.getBoundingClientRect().top + l.top, to = from + l.shape.tall;
    const by = from < high ? from - high : to > box.bottom ? Math.min(from - high, to - box.bottom) : 0;
    if (Math.abs(by) > 1) (H ? root : window).scrollBy({ top: by, behavior: smooth ? 'smooth' : 'instant' });
  }

  // ---- Drawing ---------------------------------------------------------------------------------------
  function draw() {
    if (!W || !order.length) return;
    const span = Math.exp(v.range), xOf = (t) => right - (now - t) / span * (right - left), tOf = (x) => now - (right - x) / (right - left) * span;
    for (const e of hours.children) { const t = e.dataset.key, x = t === 'now' ? right : xOf(+t); e.style.transform = `translateX(${Math.round(x)}px)`; e.toggleAttribute('data-off', t !== 'now' && (x > right - 48 || x < left + 14)); }
    for (const l of order) if (l.goal && l.ctx) trail(l, xOf, tOf);
    rest.style.transform = `translateY(${v.rest}px)`;
  }
  // A helper leaves its agent's line, runs on its own track and comes back when it is done. A short one only hangs down.
  // One that rested between two jobs is thin for that time, as the line of its agent is.
  // far: how far the line of its agent is drawn. Nothing hangs on a line that is not there yet.
  function hang(ctx, p, xOf, yAt, far, { ground, line, pitch }) {
    const { k } = p, live = isLive(k), runs = runsOf(k, Infinity), wide = Math.max(9, line / 3), y = ground + line / 2 + pitch * (v[`${k.id} row`] + 0.6), x0 = Math.max(-60, xOf(k.started)), x1 = live ? right : xOf(k.last), r = Math.min(20, (x1 - x0) / 2), grown = x0 > far + 1 ? 0 : v[`${k.id} in`], short = !live && r < 0.6 * wide;
    const corners = short ? [[x0, yAt(x0)], [x0, y]] : live ? [[x0, yAt(x0)], [x0, y, Math.min(20, x1 - x0)], [x1, y]] : [[x0, yAt(x0)], [x0, y, r], [x1, y, r], [x1, yAt(x1)]];
    if (grown && runs.length > 1) { const { points } = stroke(corners, 3), thick = swell(runs.map((run) => run.map(xOf)), wide), seen = points.slice(0, 1 + Math.ceil((points.length - 1) * grown)); brush(ctx, seen, seen.map((q) => thick(q.x)), p.look.stripes, p.look.wall); }
    else if (grown) { const path = trace(corners); way(ctx, path, 0, path.length * grown); ctx.lineWidth = wide + 6; ctx.strokeStyle = p.look.wall; ctx.stroke(); ribbon(ctx, path, { width: wide, stripes: p.look.stripes }, grown); }
    Object.assign(p, { x: live ? x1 : short ? x0 : x1 - r, y, x0, x1, grown });
  }
  // One lane at this moment: its line, its helpers, its marks and its labels.
  function trail(l, xOf, tOf) {
    const [top, ground, row, line, pitch, grown, mix, tint] = NAMES.map((n) => at(l, n)), { ctx, look, under } = l, yOf = (level) => ground - level * row;
    l.el.style.transform = `translateY(${top}px)`;
    const { low, rises } = blend(l.had, l.goal, mix), end = l.over ? xOf(l.agent.last) : right, on = [];
    let level = low; for (const r of rises) { const x = xOf(r.t); if (x > -line) on.push({ x, from: level, to: level + r.up }); level += r.up; }
    const x0 = Math.min(end - 1, Math.max(xOf(l.begun), Math.min(-line, (on[0]?.x ?? 0) - 2.2 * line)));
    const path = [[x0, yOf(on[0]?.from ?? level)], ...roomFor(on, x0, 0.9 * line).flatMap((c) => bends(c.x, yOf(c.from), yOf(c.to), c.r)), [Math.max(end, on.at(-1)?.x ?? x0), yOf(level)]];
    const whole = stroke(path, 3), far = whole.length * grown, nib = l.tip = pointAt(whole, far), count = grown < 1 ? Math.max(1, Math.floor((whole.points.length - 1) * grown)) : whole.points.length, points = grown < 1 ? [...whole.points.slice(0, count), nib] : whole.points;
    const spans = l.agent.spans?.length ? l.agent.spans : [[l.begun, l.agent.last]], wide = swell(spans.map(([a, b], i) => [xOf(a), l.agent.status === 'working' && i === spans.length - 1 ? Infinity : xOf(b)]), line), widths = points.map((p) => Math.min(wide(p.x), 1.5 * far)); // a short line is a narrow one: it grows out of its badge
    const yAt = (x) => (whole.points.findLast((p) => p.x <= x) ?? whole.points[0]).y;
    const paint = ({ ink, stripes }) => {
      ctx.fillStyle = ink; ctx.globalAlpha = 0.1; for (const t of marks) { const x = Math.round(xOf(t)); if (x >= left && x < right - 8) ctx.fillRect(x, 0, 1, l.size); }
      ctx.globalAlpha = 0.6; for (const p of l.points) if (p.act) ctx.fillRect(Math.round(xOf(p.act.t)), ground - line / 2 - p.up, 1, p.up);
      ctx.globalAlpha = 1; for (const p of l.points) if (p.k) hang(ctx, p, xOf, yAt, nib.x, { ground, line, pitch });
      brush(ctx, points, widths, stripes);
    };
    ctx.clearRect(0, 0, W, l.size); paint(under ?? look);
    if (under) { ctx.save(); ctx.beginPath(); ctx.arc(nib.x, nib.y, Math.hypot(W, l.size) * tint, 0, Math.PI * 2); ctx.clip(); ctx.fillStyle = look.wall; ctx.fillRect(0, 0, W, l.size); paint(look); ctx.restore(); }
    l.mark.at(nib);
    // A label ends where the upper edge of the line comes up to its row.
    // A number that changes its place goes away where it was, and comes back where it belongs.
    const shown = mix < 0.7 ? l.old : l.goal, near = l.open ? 40 : 32;
    const edge = (y) => { const i = points.findIndex((p, j) => p.y - p.ny * widths[j] / 2 < y + 9); return Math.min(right - 34, i < 0 ? right : points[i].x - points[i].nx * widths[i] / 2 - 8); };
    for (const p of l.points) {
      let { x, y } = p, off = false, mute = false, stop, high;
      if (p.k) { off = mute = p.grown < 0.6; stop = p.seat === 'after' ? p.x1 + p.pad : p.x0 - p.pad; }
      else if (p.act) { x = xOf(p.act.t); y = ground; stop = x - 8; high = ground - line / 2 - p.up; off = mute = x > nib.x; }
      else if (p.done) {
        // On the line its number stands on the climb that reaches its level, however high that climb is at this moment. Its
        // name stands on its row all the time, so the name of a step that was only just done makes room for the line.
        const spot = spotOf(p.level, shown), rise = riseOf(l.goal, p.level), t = spot === 'line' ? riseOf(shown, p.level) ?? rise : undefined, here = xOf(t);
        high = yOf(p.level); y = t ? Math.max(high, yAt(here + 1)) : high;
        const i = whole.points.findIndex((q) => q.x > here - 2.5 * line && q.y <= y + 1);
        x = spot === 'line' ? whole.points[i]?.x ?? right : spot === 'front' ? x0 - 22 : Math.max(x0 + 2, left) + 13; stop = spot === 'line' ? edge(high) : x - 21;
        mute = p.gone || !spot || spot !== spotOf(p.level, l.goal) || (spot === 'line' && t !== rise); off = mute || (spot === 'line' && (i < 0 || i > count || y > high + row / 2)); mute ||= spot === 'start' || (spot === 'line' && grown < 1 && i > count);
      }
      else { x = right; y = yOf(p.level); off = mute = grown < 1; stop = right - 34; }
      if (!p.k && !p.act && Math.hypot(x - nib.x, y - nib.y) < near) off = true; // the badge stands there
      Object.assign(p, { x, y, off }); p.post.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`; p.post.toggleAttribute('data-off', off);
      if (!p.label) continue;
      const e = p.label, room = p.seat === 'after' ? W - 8 - stop : stop - left, size = Math.floor(room / 8) * 8; if (room < 90) mute = true;
      // A label that loses its place on the time axis fades out there, and comes in where it belongs now.
      if (moved && Math.abs(stop - xOf(ends.get(e))) > 40) { fade(l, [e]); enter(e, Math.max(80, moved + 320 - performance.now())); }
      ends.set(e, mute ? NaN : tOf(stop));
      e.style.transform = `translate(${Math.round(stop)}px, ${Math.round(high ?? y)}px) translate(${p.seat === 'after' ? 0 : -100}%, -50%)`; e.toggleAttribute('data-off', mute);
      if (e.dataset.size !== `${size}`) { e.dataset.size = size; e.style.maxWidth = `${Math.max(0, size)}px`; }
    }
  }

  // ---- Pointing and the keyboard ---------------------------------------------------------------------
  const pointIn = (e) => { const post = e.target.closest?.('.post'), l = order.find((o) => o.el.contains(e.target)); return { l, p: post && l?.points.find((q) => q.post === post) }; };
  function hush() { clearTimeout(timer); timer = null; tip.removeAttribute('data-on'); root.removeAttribute('data-hair'); }
  // Beside the pointer; to its left when there is no room; under it when there is none there either.
  function seat(x, y) {
    const w = tip.offsetWidth, tall = tip.offsetHeight, beside = x + 16 + w <= innerWidth - 8 ? x + 16 : x - 12 - w;
    tip.style.transform = `translate(${Math.round(beside >= 8 ? beside : Math.max(8, Math.min(innerWidth - 8 - w, x - w / 2)))}px, ${Math.round(y + 18 + tall <= innerHeight - 8 ? y + 18 : Math.max(8, y - 12 - tall))}px)`;
  }
  function tell(lines, x, y, atOnce) {
    soon = () => { timer = null; tip.replaceChildren(...lines.map((s, i) => h(i ? 'span' : 'strong', {}, s))); tip.setAttribute('data-on', ''); seat(x, y); };
    if (atOnce || tip.hasAttribute('data-on')) { clearTimeout(timer); soon(); } else timer ??= setTimeout(() => soon(), 240);
  }
  // A mouse points as it moves, a finger with a tap on the open lane. Over a name the tip would cover the words under it.
  function point(e) {
    const { l, p } = pointIn(e); if (!l || e.target.closest('.call')) return hush();
    const x = e.clientX - root.getBoundingClientRect().left, inside = x >= left && x <= right, t = now - (right - x) / (right - left) * range;
    for (const o of order) o.hair.style.transform = `translateX(${Math.round(x)}px)`;
    root.toggleAttribute('data-hair', inside && !p); if (!p && !inside) return hush();
    const { step, did } = p ? {} : whatAt(l.agent, t, now, range / (right - left) * 5);
    tell(p ? p.lines : [timeOf(t), step, did].filter(Boolean), e.clientX, e.clientY, touched);
  }
  sheet.onpointermove = (e) => { if (e.pointerType !== 'touch') point(e); }; sheet.onpointerleave = hush;
  root.onpointerdown = (e) => { touched = e.pointerType === 'touch'; if (touched) hush(); };
  // The mark with the focus tells at its own place, also when the page had to scroll to it.
  function tellMark() { const { p } = pointIn({ target: document.activeElement }); if (!p) return hush(); const b = p.post.getBoundingClientRect(); tell(p.lines, b.right - 8, b.bottom - 8, true); }
  root.addEventListener('focusin', (e) => { if (touched || e.target.matches(':focus-visible')) tellMark(); }); root.addEventListener('focusout', hush);
  const gone = new AbortController(); addEventListener('scroll', () => { tip.hasAttribute('data-on') && document.activeElement.matches('.post:focus-visible') ? tellMark() : hush(); }, { passive: true, capture: true, signal: gone.signal });
  root.onkeydown = (e) => {
    if (e.key === 'Escape') return hush();
    const { l } = pointIn(e), here = e.target.closest('.call, .post'); if (!l || !here || e.altKey || e.ctrlKey || e.metaKey) return;
    const row = [l.call, ...l.points.filter((p) => !p.off).sort((a, b) => a.x - b.x).map((p) => p.post)], i = row.indexOf(here), open = order.filter((o) => !o.leaving), j = open.indexOf(l);
    const to = { ArrowRight: row[i + 1], ArrowLeft: row[i - 1], ArrowDown: open[j + 1]?.call, ArrowUp: open[j - 1]?.call, Home: row[0], End: row.at(-1) }[e.key];
    if (to) { e.preventDefault(); to.focus(); }
  };

  const fitIn = () => { const w = root.clientWidth, tall = innerWidth < 860 ? 0 : root.clientHeight, fresh = !W; if (w === W && tall === H) return; W = w; H = tall; font = getComputedStyle(root).fontFamily; settle(fresh ? begin : 'still'); };
  const size = new ResizeObserver(fitIn); size.observe(root);
  return {
    el: root,
    update(next, agents, at, how = 'move') { agent = next; all = agents; now = at; W ? settle(how) : fitIn(); },
    tick(at) { now = at; settle('move'); },
    close() { clearTimeout(timer); gone.abort(); size.disconnect(); root.remove(); },
  };
}
