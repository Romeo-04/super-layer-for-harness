// The page: it takes the state of all agents, keeps the choice in the address, and feeds the list, the view and the panel.
import { tile } from './board.js';
import { lineOf, paintOf } from './paint.js';
import { CSS, calm, glide } from './motion.js';
import { STATUS, dress, enough, h, icon, isLive, many, put, say, span, sync } from './parts.js';
import { map } from './map.js';
import { nobody } from './nobody.js';
import { stage } from './plan.js';
import { side } from './side.js';
import { timeline } from './time.js';

const $ = (s) => document.querySelector(s), asked = new URLSearchParams(location.search), fixed = asked.get('at');
// all: one view for every agent. Without it, each agent gets a view of its own. wide: it takes the place of the panel too.
const VIEWS = { plan: { name: 'Plan', make: stage }, map: { name: 'Map', make: map, wide: true }, time: { name: 'Timeline', make: timeline, all: true, wide: true } };
let state = null, chosen = '', view = 'plan', shown = null, offset = 0, lost = false;
const opened = new Set(); // groups of finished agents that stand open in the list

// ---- The address holds the choice, so a reload or a copied link opens the same agent -------------
const readAddress = () => { const q = new URLSearchParams(location.hash.slice(1)); chosen = q.get('agent') ?? chosen; view = Object.hasOwn(VIEWS, q.get('view')) ? q.get('view') : 'plan'; };
const writeAddress = () => history.replaceState(null, '', `#${new URLSearchParams({ ...(view === 'plan' ? {} : { view }), agent: chosen })}`);

// ---- The list ------------------------------------------------------------------------------------
// First the agents that need you, then the working ones. Those keep the order in which they started, so no row jumps
// while two agents work. The rest stands in the order in which it stopped.
const RANK = { needs: 0, working: 1, idle: 2, done: 3, closed: 4 };
const nowIs = () => fixed != null ? state.at : Date.now() - offset;
function order() {
  const mains = state.agents.filter((a) => !a.parent).sort((a, b) => RANK[a.status] - RANK[b.status] || (isLive(a) ? b.started - a.started : b.last - a.last));
  // A closed group is one row. The agent you look at stays in sight.
  const group = (key, list, one, rowsOf) => { const open = opened.has(key); return [{ fold: key, open, text: many(list.length, one) }, ...list.filter((a) => open || a.id === chosen).flatMap(rowsOf)]; };
  const rows = (m) => { const kids = state.agents.filter((k) => k.parent === m.id), past = kids.filter((k) => !isLive(k)), sub = (a) => ({ a, sub: true }); return [{ a: m }, ...kids.filter(isLive).map(sub), ...(past.length ? group(m.id, past, past.every((k) => k.status === 'done') ? 'finished helper' : 'earlier helper', sub) : [])]; };
  const closed = mains.filter((m) => m.status === 'closed'), few = closed.length < 3;
  return [...mains.filter((m) => few || m.status !== 'closed').flatMap(rows), ...(few ? [] : group('closed', closed, 'closed agent', rows))];
}

function stateLine(a, now) {
  if (a.status === 'needs') return STATUS.needs;
  if (a.status === 'working') return a.hold ? 'May need your permission' : say(a.now) || 'Thinking';
  const busy = state.agents.filter((k) => k.parent === a.id && isLive(k)).length;
  if (a.status === 'idle') return busy ? `Waiting for ${many(busy, 'helper')}` : a.waits ? `${many(a.waits, 'command')} running` : now - a.last < 5e3 ? STATUS.idle : `Idle for ${span(now - a.last)}`;
  return `${a.runs ? `${a.runs} runs, last` : STATUS[a.status]} ${span(now - a.last)} ago`;
}

function drawList(now, still) {
  const rows = order(), keyOf = (r) => r.a?.id ?? `fold-${r.fold}`, list = $('#list');
  glide(list, still, () => sync(list, rows, keyOf, (r) => r.a
    ? h('li', { class: r.sub ? 'agent sub' : 'agent' }, h('button', { type: 'button', onclick: (e) => pick(r.a.id, e) }, h('canvas', { class: 'tile', 'aria-hidden': 'true' }), h('span', { class: 'who' }, h('span', { class: 'name' }), h('span', { class: 'state' }), !r.sub && h('span', { class: 'project' }))))
    : h('li', { class: r.fold === 'closed' ? 'group all' : 'group' }, h('button', { type: 'button', onclick: (e) => { opened.has(r.fold) ? opened.delete(r.fold) : opened.add(r.fold); e.detail ? drawList(nowIs()) : draw(null, 'still'); } }, icon('more', 16), h('span'))), (e, r) => {
    const b = e.firstChild;
    if (!r.a) { put(b.lastChild, r.text); b.setAttribute('aria-expanded', r.open); return; }
    const p = paintOf(r.a), on = r.a.id === chosen, over = r.a.status === 'closed' || r.a.status === 'done';
    tile(b.querySelector('.tile'), r.a, r.sub ? 32 : 44, r.sub ? 40 : 56, still);
    put(b.querySelector('.name'), r.a.name); put(b.querySelector('.state'), stateLine(r.a, now)); if (!r.sub) put(b.querySelector('.project'), r.a.project);
    e.dataset.status = r.a.status; on ? b.setAttribute('aria-current', 'true') : b.removeAttribute('aria-current');
    b.style.setProperty('--hot', r.a.status === 'needs' ? p.ask.wall : over ? p.deep : p.hot); b.style.setProperty('--on-hot', r.a.status === 'needs' ? p.ask.ink : over ? '#FFFFFF' : p.ink);
  }));
}

// ---- Choosing an agent or a view -----------------------------------------------------------------
// A key press has no detail: then the page changes at once, without motion.
function pick(id, event) {
  if (id === chosen && shown) return;
  chosen = id; writeAddress();
  if (!event?.detail) return draw(null, 'still');
  const row = event.currentTarget.getBoundingClientRect(), box = $('#main').getBoundingClientRect();
  draw(innerWidth < 860 ? 'top' : `inset(${Math.max(0, row.top - box.top)}px 100% ${Math.max(0, box.bottom - row.bottom)}px 0)`);
}
function turn(next, event) {
  if (next === view) return;
  const names = Object.keys(VIEWS), right = names.indexOf(next) > names.indexOf(view);
  view = next; writeAddress(); if (!state) return drawViews(); // no agents yet: the first ones open in this view
  event.detail ? draw(right ? 'inset(0 0 0 100%)' : 'inset(0 100% 0 0)') : draw(null, 'still');
}
const panel = side($('#side')), tabs = Object.entries(VIEWS).map(([v, { name }]) => h('button', { type: 'button', onclick: (e) => turn(v, e) }, name));
$('.tabs').append(...tabs);

// One view makes room for the next one, which opens over it. Only a wide view that leaves is pulled away itself: the plan
// and the panel already stand under it, so one edge uncovers both. The old view keeps its size and its place on the screen.
let wipes = 0;
function pin({ style }, { left, top, width, height }) { Object.assign(style, { position: 'absolute', inset: '0 auto auto 0', width: `${width}px`, height: `${height}px` }); return { left, top }; }
function wipe(old, next, was, from, away) {
  const main = $('#main'), to = main.getBoundingClientRect(), mine = ++wipes, tall = next.el.offsetHeight;
  const frames = away ? [getComputedStyle(old.el).clipPath.replace('none', 'inset(0 0 0 0)'), 'inset(0 0 0 100%)']
    : from === 'top' ? [`inset(0 0 ${tall}px 0)`, `inset(0 0 ${Math.max(0, tall - innerHeight + to.top)}px 0)`] : [from, 'inset(0 0 0 0)']; // a small screen shows only the top part
  Object.assign(old.el.style, { left: `${was.left - to.left}px`, top: `${was.top - to.top}px`, zIndex: away ? 2 : '' });
  main.dataset.wipe = away ? 'away' : 'open';
  const over = () => { old.close(); if (mine === wipes) delete main.dataset.wipe; };
  (away ? old : next).el.animate(frames.map((clipPath) => ({ clipPath })), { duration: 380, easing: CSS.out }).finished.then(over, over);
}

// from: the shape that a new view opens from, or 'top'. how: 'still' puts everything in its place at once, and so does the first picture.
// A control that leaves the page takes the focus with it. Then the agent you look at gets it.
function draw(from, how) {
  const page = document.body, held = document.activeElement, still = how === 'still' || !shown;
  page.classList.toggle('still', still);
  change(from, how);
  if (still) { void page.offsetHeight; page.classList.remove('still'); }
  if (held?.isConnected === false) $('#list [aria-current]')?.focus({ preventScroll: true });
}
function change(from, how) {
  const now = nowIs(), a = state.agents.find((x) => x.id === chosen) ?? order().find((r) => r.a)?.a;
  if (a && a.id !== chosen) { chosen = a.id; writeAddress(); }
  const { make, all, wide = false } = a ? VIEWS[view] : { make: nobody, wide: true }, key = !a ? 'nobody' : all ? view : `${view} ${a.id}`, first = shown?.key === 'nobody' && a && how !== 'still', old = shown?.key !== key && shown?.s, was = old && pin(old.el, old.el.getBoundingClientRect()), page = document.body, wasWide = page.hasAttribute('data-wide');
  page.dataset.view = view; page.toggleAttribute('data-wide', wide); $('#side').inert = wide;
  drawTally(); drawViews(a); drawList(now, how === 'still');
  if (first) from = 'top'; // the first agent comes down over the page without agents. A wide Plan already stands under that page
  const other = panel.shows !== a?.id;
  if (shown?.key !== key) {
    const main = $('#main'), next = make({ pick, lost: () => lost, begin: fixed != null || (old && !from) ? 'still' : 'first', quick: !!old });
    shown = { key, s: next };
    if (!old) main.replaceChildren();
    main.append(next.el);
    if (old && main.getBoundingClientRect().top < 0) main.scrollIntoView(); // a new view begins at its top
    next.update(a, state.agents, now, how);
    if (old && from && !calm()) wipe(old, next, was, from, wasWide && !wide && innerWidth >= 1200); else old && old.close();
  } else shown.s.update(a, state.agents, now, how);
  if (!a) return panel.close();
  panel.update(a, now, other || how === 'still');
  const list = $('#list'), row = other && innerWidth < 860 && $('#list [aria-current]')?.closest('li');
  if (row) list.scrollTo({ left: row.offsetLeft - (list.clientWidth - row.offsetWidth) / 2, behavior: from && !calm() ? 'smooth' : 'instant' });
}

function drawTally() {
  const n = (s) => state.agents.filter((a) => a.status === s && !a.parent).length, working = n('working'), needs = n('needs');
  put($('#tally'), lost ? 'Not connected' : [working ? `${working} working` : '', needs ? `${needs} ${needs === 1 ? 'needs' : 'need'} you` : ''].filter(Boolean).join(', ') || 'Nothing is running');
  document.title = needs ? `(${needs}) Agent view` : 'Agent view';
}
// The stripes of the chosen agent stand under the chosen view, and slide to another one.
function drawViews(a) {
  const on = tabs[Object.keys(VIEWS).indexOf(view)], line = $('.under'), side = 8; // the space beside the word
  tabs.forEach((e) => e.setAttribute('aria-pressed', e === on));
  dress(line, { ...lineOf(paintOf(a)), transform: `translateX(${on.offsetLeft + side}px) scaleX(${(on.offsetWidth - 2 * side) / 100})` });
}

// ---- Where the state comes from ------------------------------------------------------------------
// Nobody sees a hidden page, so only its title changes. When it is back, everything stands in its place at once.
function take(next) { offset = Date.now() - next.at; state = next; document.hidden ? drawTally() : draw(); }
addEventListener('visibilitychange', () => { if (!document.hidden && state) draw(null, 'still'); });

// The server sends the order of all agents, and the full text of only those that changed.
function live() {
  const known = new Map(), events = new EventSource('events'), note = $('#lost');
  const mark = (gone) => { if (gone === lost) return; lost = gone; note.toggleAttribute('data-on', gone); put(note, gone ? 'The agent view has stopped. Start it again, and this page goes on by itself.' : ''); if (state) { drawTally(); shown?.s.tick(nowIs()); } };
  events.onmessage = ({ data }) => {
    const { at, part, ids, agents } = JSON.parse(data); mark(false);
    agents.forEach((a) => known.set(a.id, a));
    [...known.keys()].filter((id) => !ids.includes(id)).forEach((id) => known.delete(id));
    if (!part || enough(ids, chosen, shown && shown.key !== 'nobody')) take({ at, agents: ids.map((id) => known.get(id)) });
  };
  events.onerror = () => mark(true);
}
async function madeUp() {
  const { demo } = await import('./demo.js'), from = Number(asked.get('from') ?? 0), begun = Date.now();
  take(demo(fixed == null ? from : Number(fixed)));
  if (fixed == null) setInterval(() => take(demo(from + (Date.now() - begun) / 1e3)), 250);
  Object.assign(window, { play: (t) => take(demo(t)) });
}
readAddress(); addEventListener('hashchange', () => { readAddress(); if (state) draw(null, 'still'); });
asked.has('demo') ? madeUp() : live();
// Times go on between two messages, but not when nobody knows whether the agents still work.
let pixels = devicePixelRatio;
setInterval(() => {
  if (document.hidden || lost || !state || fixed != null) return;
  if (pixels !== devicePixelRatio) { pixels = devicePixelRatio; return draw(null, 'still'); } // after a zoom, or on another screen, every line is drawn again
  const now = nowIs(); shown?.s.tick(now); panel.tick(now); drawList(now);
}, 1000);
