// The Map view: everything the agent works with, and the part it uses right now.
// Each thing it was told sends one stripe. Together they become its line. The line goes round, because an agent works in
// a loop, and its end reaches into the part that is in use.
import { badge, light, tile } from './board.js';
import { TOLD, USES, contents, manner, means, partOf } from './harness.js';
import { fit, fits, pointAt, reach, ribbon, stroke, trace, way } from './line.js';
import { CSS, DOOR, HAND, calm, clock } from './motion.js';
import { doneWall, lookOf, paintOf, softOn, todoInk, todoWall } from './paint.js';
import { STATUS, dress, h, headline, icon, isLive, modelName, put, span, sync } from './parts.js';
import { headOf, telling, wordBlock } from './words.js';

const HOLD = 6e3; // most actions end at once, so a part stays in use a little longer than its action
const SIGN = { checks: 'check', helpers: 'delegate' }; // these two have the sign of their action
const dark = matchMedia('(prefers-color-scheme: dark)');
const within = (low, x, high) => Math.min(high, Math.max(low, x));

// ---- Where the line runs -----------------------------------------------------------------------------
// me: the box of the agent. told: where each stripe begins. The numbers are pixels inside the map.
// Three columns: the stripes come in from the left, the loop lies on the ground, the end goes up on the right.
function across({ me, told, line, q }) {
  const third = line / 3, x = me.left + 16 + line / 2, out = me.right - 16 - line / 2, ground = me.bottom - 28 - line / 2, join = told[2].y + 44;
  const r = Math.min(60, ground - join - 4), c = Math.round((x + out) / 2), end = Math.min(c + q + 30, out - 44), plug = me.right + 32;
  return {
    heart: { x: c, y: ground - q }, end: { x: end, y: ground },
    told: told.map((p, i) => ({ paint: 2 - i, path: [[p.x, p.y], [x + third * (1 - i), p.y, 36], [x + third * (1 - i), join + 1]] })),
    main: [[x, join], [x, ground, r], [c + q, ground, q], [c + q, ground - 2 * q, q], [c - q, ground - 2 * q, q], [c - q, ground, q], [end, ground]],
    // Up on the right and into a part. Close to the ground there is no room for two full bends, so they get flatter.
    tail(y) {
      const far = Math.abs(y - ground), bend = 44;
      if (far < 1) return [[end, ground], [plug, y]];
      if (far >= 2 * bend) return [[end, ground], [out, ground, bend], [out, y, bend], [plug, y]];
      const turn = Math.acos(1 - far / (2 * bend)), half = bend * Math.tan(turn / 2) * Math.cos(turn);
      return [[end, ground], [out - half, ground, bend], [out + half, y, bend], [plug, y]];
    },
  };
}
// One column: the line runs down at the left. It goes round beside the agent, then passes the parts like stations.
function down({ me, told, line, q }) {
  const third = line / 3, x = 16 + line / 2, rest = me.bottom - 40, g = rest - 32;
  return {
    heart: { x: x + q, y: g - q }, end: { x, y: rest },
    told: told.map((p, i) => { const lane = x + third * (i - 1); return { paint: i, path: [[p.x, p.y], [lane, p.y, Math.min(28, (p.x - lane) * 0.8)], [lane, me.top + 1]] }; }),
    main: [[x, me.top], [x, g, q], [x + 2 * q, g, q], [x + 2 * q, g - 2 * q, q], [x, g - 2 * q, q], [x, rest]],
    tail: (y) => [[x, rest], [x, Math.max(y, rest + 1)]],
  };
}

// ---- One part ----------------------------------------------------------------------------------------
function field(key, name, hint) {
  const sum = h('span', { class: 'sum' }), label = h('span', { class: 'label' }, name), spot = hint && h('span', { class: 'spot' }, icon(SIGN[key] ?? key, 16));
  const f = { key, hint, label, sum, note: h('p', { class: 'note' }), steps: h('p', { class: 'steps', 'aria-hidden': 'true' }), top: h('p', { class: 'top' }), bits: h('ul', { class: 'bits' }), text: h('p', { class: 'text' }) };
  f.el = h('section', { class: 'field', 'data-part': key }, h('i', { class: 'fill' }), h('h2', { title: hint }, spot, label, sum), f.note, f.steps, f.top, f.bits, f.text);
  return f;
}

// begin: how it first appears, 'first' (its line is written) or 'still'. quick: the line writes faster.
export function map({ pick, begin = 'first', quick = false }) {
  const head = headOf(pick), words = wordBlock(), canvas = h('canvas', { class: 'line', 'aria-hidden': 'true' }), mark = badge(), news = h('p', { class: 'unseen', role: 'status' });
  const model = h('strong'), load = h('b'), heart = h('p', { class: 'heart' }, model, h('span', {}, load, h('span', {}, ' in context'))), ways = h('ul', { class: 'ways' });
  const told = TOLD.map(([key, name]) => field(key, name)), uses = USES.map(([key, name, hint]) => field(key, name, hint)), fields = [...told, ...uses];
  const self = h('section', { class: 'self', 'aria-label': 'What it does now' }, words.el, ways, heart);
  const parts = h('div', { class: 'parts' }, h('div', { class: 'told' }, told.map((f) => f.el)), self, h('div', { class: 'uses' }, uses.map((f) => f.el)), canvas, mark.el);
  const root = h('section', { class: 'stage map', 'aria-label': 'Map' }, h('div', { class: 'sheet' }, h('div', { class: 'headline' }, head.el), parts), news);
  let W = 0, H = 0, agent, helpers = [], now = 0, stacked, line = 0, q = 0, ctx, geo, shift, made = '', look, under, from, using = '', seen;
  const time = clock(draw), v = time.values;
  Object.assign(v, { share: 1, out: 0, part: 0, pulse: 1, told: 1, tint: 1, shift: 1 });

  // ---- The words -------------------------------------------------------------------------------------
  function fill(f, c, still) {
    const rows = c.items ?? [], steps = c.steps ?? [], sum = c.sum ?? '';
    if (f.sum.textContent !== sum) { const grew = f.sum.textContent && !still; put(f.sum, sum); if (grew) f.sum.animate([{ transform: 'translateY(-5px)', opacity: 0.4 }, { transform: 'none', opacity: 1 }], { duration: 240, easing: CSS.out }); }
    put(f.note, c.note ?? f.hint); put(f.top, c.head ?? ''); put(f.text, c.text || (rows.length ? '' : c.none));
    sync(f.steps, steps.map((s, i) => ({ i, state: s.state })), (s) => s.i, () => h('i'), (e, s) => { e.dataset.state = s.state; });
    const list = [...rows, ...(c.more ? [{ key: 'more', name: `and ${c.more} more` }] : [])];
    sync(f.bits, list, (x) => x.key ?? x.id, (x) => x.id
      ? h('li', { class: 'kid' }, h('button', { type: 'button', onclick: (e) => pick(x.id, e) }, h('canvas', { 'aria-hidden': 'true' }), h('span', { class: 'name' })))
      : h('li', {}, h('span', { class: 'name' }), h('span', { class: 'detail' })), (e, x) => {
      if (x.id) { tile(e.querySelector('canvas'), x, 24, 30, still); return put(e.querySelector('.name'), x.name); }
      put(e.firstChild, x.name); put(e.lastChild, x.detail ?? '');
    });
    [f.note, f.steps, f.top, f.bits, f.text].forEach((e) => { e.hidden = !e.firstChild; });
  }
  // The middle says the action itself. The step stands in the part "Plan".
  function centre(act) {
    const t = telling(agent, helpers.filter(isLive).length, now), since = span(now - agent.last);
    if (t.title) return t;
    const [line, time] = agent.status === 'working' ? [means(act, act && act !== agent.now), t.time] : agent.status === 'idle' ? ['Idle for', since] : ['Last action', `${since} ago`];
    return { ...t, title: t.now, now: line, time };
  }

  // ---- Putting it together --------------------------------------------------------------------------
  // how: 'first' (it was not here before), 'move' or 'still' (everything is in its place at once)
  function settle(how) {
    if (!agent || !W) return;
    const still = how === 'still' || calm(), first = how === 'first' && !still, paint = paintOf(agent), night = dark.matches, needs = agent.status === 'needs', next = lookOf(agent);
    const act = agent.now ?? (agent.status === 'working' && now - (agent.latest?.end ?? 0) < HOLD ? agent.latest : null), t = centre(act), said = words.title.textContent;
    const part = needs ? 'you' : partOf(act), all = contents(agent, helpers);
    const had = still || first ? null : heights(); // before anything changes
    if (shift) setRoom(null);
    stacked = W < 900; root.toggleAttribute('data-stacked', stacked); root.toggleAttribute('data-narrow', W < 560);
    if (still || first) root.classList.add('still');
    head.fill(agent, now);
    const room = H - head.el.parentNode.offsetHeight, tall = Math.max(520, room);
    line = (stacked ? (W >= 560 ? 48 : 36) : W >= 1300 ? 60 : W >= 1100 ? 48 : 36) - (!stacked && room < 640 ? 12 : 0);
    root.toggleAttribute('data-low', !stacked && room < 730);
    q = stacked ? (W >= 560 ? 80 : 62) : Math.round(within(62, (tall - line - 382) / 2, W >= 1300 ? 150 : 130));
    dress(root, { '--deep': paint.deep, '--soft-ink': softOn(paint.deep, '#FFFFFF'), '--line': `${line}px`, '--loop': `${2 * q + line}px`, '--s0': paint.stripes[0], '--s1': paint.stripes[1], '--s2': paint.stripes[2], '--hot': paint.hot, '--on-hot': paint.ink });
    told.forEach((f, i) => dress(f.el, { '--wall': doneWall(paint, i, told.length), '--ink': '#FFFFFF' }));
    uses.forEach((f, i) => dress(f.el, { '--wall': todoWall(paint, i, uses.length, night), '--ink': todoInk(paint, night) }));
    dress(told[0].el, needs ? { '--hot': paint.ask.wall, '--on-hot': paint.ask.ink } : { '--hot': paint.hot, '--on-hot': paint.ink });
    for (const f of fields) fill(f, all[f.key], still || first);
    dress(self, { '--ink': next.ink, '--on': next.wall }); dress(mark.el, { '--ink': next.ink, '--on': next.wall });
    if (look && look.wall !== next.wall) words.forget();
    words.fill(t, stacked, still, ...(stacked ? [] : [ways])); // in one column they stand on the ground of the middle
    if (said && said !== t.title && !still && !first) words.title.animate([{ opacity: 0, transform: 'translateY(10px)' }, { opacity: 1, transform: 'none' }], { duration: 200, easing: CSS.out });
    sync(ways, manner(agent), (x) => x, (x) => h('li', {}, x));
    put(model, modelName(agent.model)); put(load, agent.context ? `${Math.round(agent.context / 1e3)}k tokens` : ''); load.parentNode.hidden = !agent.context; heart.dataset.size = q * 2 - line > 150 ? 'big' : 'small';
    mark.face(t.face, agent.status === 'working' && !!agent.now, still);
    makeRoom(had);
    if (measure()) time.set({});
    tint(next, still || first);
    if (still || first) { void root.offsetHeight; root.classList.remove('still'); }

    if (first) { time.set({ share: 0, out: 0 }); time.go('share', 1, quick ? 560 : 1100, { ease: HAND, wait: quick ? 0 : 120 }).then((done) => done && aim(part, false)); if (!quick) { words.enter(160); [ways, heart].forEach((e, i) => e.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 320, delay: 360 + i * 240, easing: CSS.out, fill: 'backwards' })); } }
    else if (still) { time.set({ share: 1, pulse: 1, told: 1 }); aim(part, true); }
    else if (v.share === 1) aim(part, false, seen !== act?.id);
    seen = act?.id;
    put(news, needs ? `${agent.name}: ${STATUS.needs}` : headline(agent));
  }

  // Which part is in use: its field fills with the agent's colour, and the line reaches into it.
  function aim(part, still, fresh) {
    const f = fields.find((x) => x.key === part), to = uses.indexOf(f), changed = using !== part;
    if (still) root.classList.add('still');
    using = part;
    for (const x of fields) { x.el.toggleAttribute('data-on', x === f); x === f ? x.el.setAttribute('aria-current', 'true') : x.el.removeAttribute('aria-current'); }
    if (still) { void root.offsetHeight; root.classList.remove('still'); return time.set(to < 0 ? { out: 0 } : { out: 1, part: to }); }
    if (to >= 0) {
      if (v.out < 0.02) time.set({ part: to }); else time.go('part', to, 420, { ease: DOOR });
      if (v.out !== 1) time.go('out', 1, 460, { ease: HAND });
      else if (fresh && !changed) { v.pulse = 0; time.go('pulse', 1, 620); }
    } else {
      if (v.out) time.go('out', 0, 240);
      if (f && (changed || fresh)) { v.told = 0; time.go('told', 1, 760); }
    }
  }

  // The boxes of a column share its height. When one has more to say, the others make room: every box goes from the height
  // it has now to its new one, and the line goes along with them.
  const boxes = [...fields.map((f) => f.el), self], heights = () => boxes.map((e) => e.getBoundingClientRect().height);
  function setRoom(tall) {
    const px = tall?.map((n) => `${n}px`) ?? [];
    told[0].el.parentNode.style.gridTemplateRows = px.slice(0, 3).join(' '); uses[0].el.parentNode.style.gridTemplateRows = px.slice(3, 9).join(' '); self.style.height = px[9] ?? '';
  }
  function makeRoom(had) {
    const to = had && heights(), same = (a) => a.every((n, i) => Math.abs(n - to[i]) < 0.5);
    if (!had || same(had)) { shift = null; return; }
    if (!shift || !same(shift.to)) { shift = { had, to }; time.set({ shift: 0 }); }
    setRoom(roomNow());
    time.go('shift', 1, 280).then((done) => { if (done) { shift = null; setRoom(null); } });
  }
  const roomNow = () => shift.had.map((n, i) => n + (shift.to[i] - n) * v.shift);

  // Where everything stands. The line is laid out again only when something moved.
  function measure() {
    const box = parts.getBoundingClientRect(), at = (e) => { const r = e.getBoundingClientRect(); return { left: Math.round(r.left - box.left), right: Math.round(r.right - box.left), top: Math.round(r.top - box.top), bottom: Math.round(r.bottom - box.top) }; };
    for (const f of fields) { f.box = at(f.el); const l = at(f.label); f.at = { x: told.includes(f) ? (stacked ? l.left - 12 : l.right + 14) : stacked ? 16 + line / 2 : f.box.left + 32, y: Math.round((l.top + l.bottom) / 2) }; }
    const me = at(self), size = { w: Math.round(box.width), tall: Math.round(box.height) }, key = JSON.stringify([size, me, line, q, stacked, fields.map((f) => [f.at, f.box])]);
    if (key === made && fits(canvas, size.w, size.tall)) return false; made = key;
    for (const f of fields) dress(f.el, { '--px': `${f.at.x - f.box.left}px`, '--py': `${f.at.y - f.box.top}px` });
    const g = (stacked ? down : across)({ me, told: told.map((f) => f.at), line, q });
    geo = { ...g, me, line, told: g.told.map((s) => ({ ...s, ...trace(s.path) })), body: stroke(g.main) };
    geo.longest = Math.max(...geo.told.map((s) => s.length));
    for (const s of geo.told) s.start = geo.longest - s.length; // all strands arrive at the same time, and then the line goes on
    geo.body.start = geo.longest;
    dress(heart, { left: `${g.heart.x - me.left}px`, top: `${g.heart.y - me.top}px` });
    if (!fits(canvas, size.w, size.tall)) ctx = fit(canvas, size.w, size.tall);
    return true;
  }

  // The middle gets another wall: it spreads from the badge, and the line changes its colours with it.
  function tint(next, still) {
    if (look?.wall === next.wall && !(still && under)) return;
    const old = look; look = next;
    if (!old || still || !geo) { under = null; self.style.setProperty('--wall', next.wall); return time.set({ tint: 1 }); }
    self.style.setProperty('--wall', old.wall); under = old; from = tipNow(); v.tint = 0;
    time.go('tint', 1, 640).then((done) => { if (!done) return; self.style.setProperty('--wall', look.wall); under = null; draw(); });
  }

  // ---- Drawing ---------------------------------------------------------------------------------------
  // The end of the line belongs to a part, or is on its way from one to another.
  const tailNow = () => { const i = Math.floor(v.part), y = uses[i].at.y; return trace(geo.tail(y + (uses[Math.ceil(v.part)].at.y - y) * (v.part - i))); };
  function lengths() { const all = reach([...geo.told, geo.body], v.share); return { strands: all.slice(0, -1), body: all.at(-1) }; }
  function tipNow() {
    const { strands, body } = lengths(), i = geo.told.findIndex((s) => s.length === geo.longest);
    if (!body) return pointAt(geo.told[i], geo.told[i].length * strands[i]);
    if (body < 1 || !v.out) return pointAt(geo.body, geo.body.length * body);
    const t = tailNow(); return pointAt(t, t.length * v.out);
  }
  function lines(stripes, wall) {
    const { strands, body } = lengths(), { line } = geo, third = line / 3;
    [1, 0, 2].forEach((i) => { const s = geo.told[i]; if (!strands[i]) return; way(ctx, s, 0, s.length * strands[i]); ctx.lineWidth = i === 1 ? third + 1 : third; ctx.strokeStyle = stripes[s.paint]; ctx.stroke(); });
    if (body) ribbon(ctx, geo.body, { width: line, stripes, wall }, body);
    if (body === 1 && v.out) { const t = tailNow(); ribbon(ctx, t, { width: line, stripes }, v.out); if (v.pulse < 1) light(ctx, t, line, within(0, v.pulse * 2 - 1, 1)); }
    if (v.pulse < 1) light(ctx, geo.body, line, within(0, v.pulse * 2, 1));
    if (v.told < 1) { const s = geo.told[told.findIndex((f) => f.key === using)]; if (s) { light(ctx, s, third, within(0, v.told * 2, 1)); light(ctx, geo.body, line, within(0, v.told * 2 - 1, 1)); } }
  }
  // Every wall has its own colours for the line, so the line is drawn once for each box with other colours.
  const inside = (b, paintIt) => { ctx.save(); ctx.beginPath(); ctx.rect(b.left, b.top, b.right - b.left, b.bottom - b.top); ctx.clip(); paintIt(); ctx.restore(); };
  function draw() {
    if (!ctx || !geo || !look) return;
    if (shift) { setRoom(roomNow()); measure(); }
    const { stripes, ask } = paintOf(agent), base = under ?? look;
    ctx.clearRect(0, 0, canvas.clientWidth, canvas.clientHeight);
    const walls = [...told.map((f) => [f.box, f.key === 'you' && using === 'you' ? look.stripes : stripes]), ...uses.map((f) => [f.box, !stacked || f.key === using || dark.matches ? stripes : ask.stripes])];
    if (stacked || base.stripes !== stripes || look.stripes !== stripes) { walls.forEach(([b, s]) => inside(b, () => lines(s, null))); inside(geo.me, () => lines(base.stripes, base.wall)); }
    else lines(stripes, look.wall);
    if (under) inside(geo.me, () => {
      const b = geo.me, far = Math.hypot(Math.max(from.x - b.left, b.right - from.x), Math.max(from.y - b.top, b.bottom - from.y));
      ctx.beginPath(); ctx.arc(from.x, from.y, far * v.tint, 0, Math.PI * 2); ctx.clip(); ctx.fillStyle = look.wall; ctx.fillRect(b.left, b.top, b.right - b.left, b.bottom - b.top); lines(look.stripes, look.wall);
    });
    mark.at(tipNow());
  }

  const again = () => settle('still');
  dark.addEventListener('change', again);
  const fitIn = () => { const w = root.clientWidth, tall = innerWidth < 860 ? 0 : root.clientHeight, fresh = !W; if (w === W && tall === H) return; W = w; H = tall; settle(fresh ? begin : 'still'); };
  const size = new ResizeObserver(fitIn);
  size.observe(root);
  return {
    el: root,
    update(next, agents, at, how = 'move') { agent = next; helpers = agents.filter((k) => k.parent === next.id); now = at; W ? settle(how) : fitIn(); },
    tick(at) { now = at; settle('move'); },
    close() { size.disconnect(); dark.removeEventListener('change', again); root.remove(); },
  };
}
