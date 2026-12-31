// The Plan view. The plan is a stack of sliding doors, one per step. The step the agent is on stands open.
// Every band is as tall as the whole stage and only ever moves up or down; a later band covers an earlier one.
import { RIBBON, fit, ribbon, stroke } from './line.js';
import { EDGE, board, leftOf, scaleFor } from './board.js';
import { doneWall, paintOf, softOn, todoInk, todoWall } from './paint.js';
import { CSS, HAND, burst, calm, clock } from './motion.js';
import { STATUS, allDone, brief, doing, figure, h, headline, icon, isLive, many, modelName, put, say, short, span, standing, stepsOf, took } from './parts.js';

const ROW = 44, HELPER = 60, MOST_HELPERS = 4;
const dark = matchMedia('(prefers-color-scheme: dark)');
const dress = (e, vars) => { for (const [k, v] of Object.entries(vars)) e.style.setProperty(k, v); return e; };

// begin: how it first appears, 'first' (its line writes the figure) or 'still'. quick: the line writes faster.
export function stage({ pick, begin = 'first', quick = false }) {
  const bands = new Map(), list = h('ol', { class: 'bands' }), sheet = h('div', { class: 'sheet' }, list), root = h('section', { class: 'stage', 'aria-label': 'Plan' }, sheet), news = h('p', { class: 'unseen', role: 'status' });
  root.append(news);
  let W = 0, H = 0, agent, helpers = [], now = 0, model, looking = null, openUp = false, openDown = false, seen;

  // ---- What stands where ---------------------------------------------------------------------------
  // The live door: a step, the end band when all steps are done, or a single band when there is no plan.
  function read() {
    const steps = stepsOf(agent), at = standing(agent), live = !steps.length ? 'solo' : allDone(agent) ? 'end' : at;
    if (looking != null && (looking >= steps.length || looking === live || steps[looking].state !== 'done')) looking = null;
    return { steps, live, open: looking ?? live, helpers: looking == null ? helpers.slice(0, MOST_HELPERS) : [], extra: looking == null ? Math.max(0, helpers.length - MOST_HELPERS) : 0 };
  }

  function arrange(m, head, least) {
    const n = m.steps.length, openAt = m.open === 'end' ? n : m.open === 'solo' ? -1 : m.open, liveAt = m.live === 'end' ? n : m.live === 'solo' ? -1 : m.live;
    const above = Math.max(0, openAt), between = Math.max(0, liveAt - openAt), below = Math.max(0, n - 1 - Math.max(openAt, liveAt));
    const extra = m.helpers.length * HELPER + (m.extra ? ROW : 0);
    const room = Math.max(2, (H ? Math.floor((H - head - least - extra) / ROW) : 6) - between);
    let up = above, down = below;
    if (up + down > room) { up = Math.min(above, Math.max(Math.ceil(room / 2), room - below)); down = Math.min(below, Math.max(1, room - up)); }
    const packUp = up < above ? above - up + 1 : 0, packDown = down < below ? below - down + 1 : 0;
    const spots = [];
    let y = head;
    const row = (key, z, tall = ROW) => { spots.push({ key, y, z, tall }); y += tall; };
    const tucked = (key, z) => spots.push({ key, y, z, tall: 0 });
    // finished steps, the first ones folded into one row
    if (packUp) {
      const foldY = y; y += ROW;
      for (let i = 0; i < packUp; i++) openUp ? row(`s${i}`, 10 * i + 10) : spots.push({ key: `s${i}`, y: foldY, z: 10 * i + 10, tall: 0 });
      spots.push({ key: 'before', y: foldY, z: openUp ? 5 : 10 * packUp + 5, tall: ROW, count: packUp });
    }
    for (let i = packUp; i < above; i++) row(`s${i}`, 10 * i + 10);
    const openSpot = { key: openAt < 0 ? 'solo' : openAt === n ? 'end' : `s${openAt}`, y, z: openAt < 0 ? 10 : 10 * openAt + 10, open: true };
    spots.push(openSpot);
    const others = (between + (packDown && !openDown ? down : packDown ? below + 1 : down)) * ROW + extra;
    openSpot.tall = Math.max(least, H - y - others); y += openSpot.tall;
    m.helpers.forEach((k, j) => row(`k-${k.id}`, openSpot.z + 1 + j, HELPER));
    if (m.extra) row('helpers', openSpot.z + 8);
    for (let i = openAt + 1; i <= liveAt && liveAt > openAt; i++) row(i === n ? 'end' : `s${i}`, 10 * i + 10);
    const first = Math.max(openAt, liveAt) + 1;
    if (first >= 0 && openAt >= 0) {
      for (let i = first; i < n - (packDown && !openDown ? packDown : 0); i++) row(`s${i}`, 10 * i + 10);
      if (packDown && !openDown) { for (let i = n - packDown; i < n; i++) tucked(`s${i}`, 10 * i + 10); }
      if (packDown) row('after', 10 * n + 15), spots.at(-1).count = packDown;
    }
    return { spots, total: Math.max(H, y), open: openSpot };
  }

  // ---- Bands ----------------------------------------------------------------------------------------
  function band(key) {
    const el = h('li', { class: 'band' }), b = { key, el, y: null, row: h('div', { class: 'slot' }), flood: h('i', { class: 'flood' }) };
    el.append(b.flood, b.row); list.append(el); bands.set(key, b);
    return b;
  }
  const track = () => h('i', { class: 'track' });
  const press = (fn) => (e) => fn(e.detail === 0); // a click made by a key has no detail: then nothing should move

  function stepRow(b, i) {
    const s = model.steps[i], state = i === model.live ? 'live' : s.state === 'done' ? 'done' : 'todo';
    if (b.kind !== state) {
      b.kind = state;
      const text = h('span', { class: 'text' }), facts = h('span', { class: 'facts' });
      b.row.replaceChildren(state === 'todo'
        ? h('div', { class: 'row todo' }, h('i', { class: 'guide' }), h('span', { class: 'number' }), text, facts)
        : h('button', { class: `row ${state}`, type: 'button', onclick: press((key) => visit(state === 'live' ? null : i, key)) }, track(), h('span', { class: 'mark' }, icon(state === 'live' ? doing(agent) : 'tick', 16)), text, facts));
    }
    const row = b.row.firstChild;
    put(row.querySelector('.text'), s.text);
    if (state === 'todo') put(row.querySelector('.number'), String(i + 1));
    put(row.querySelector('.facts'), state === 'live' ? 'Back to now' : state === 'done' ? took(s) : s.state === 'blocked' ? 'Blocked' : '');
  }

  function foldRow(b, up, count) {
    const opened = up ? openUp : openDown;
    if (!b.row.firstChild) b.row.append(h('button', { class: `row fold ${up ? 'done' : 'todo'}`, type: 'button', onclick: press((key) => { up ? openUp = !openUp : openDown = !openDown; settle(key ? 'still' : 'move'); }) }, up ? track() : h('i', { class: 'guide' }), h('span', { class: 'mark' }, icon('more', 16)), h('span', { class: 'text' })));
    const row = b.row.firstChild;
    row.setAttribute('aria-expanded', opened);
    put(row.querySelector('.text'), up ? (opened ? 'Fold the finished steps' : `${many(count, 'step')} done`) : opened ? 'Fold the steps to come' : `${count} more steps`);
  }

  function helperRow(b, k, j, of) {
    const paint = paintOf(k);
    if (!b.row.firstChild) b.row.append(h('button', { class: 'row helper', type: 'button', onclick: (e) => pick(k.id, e) }, h('canvas', { class: 'fork', 'aria-hidden': 'true' }), h('span', { class: 'mark' }), h('span', { class: 'two' }, h('span', { class: 'text' }), h('span', { class: 'sub' })), h('span', { class: 'facts' })));
    const row = b.row.firstChild, mark = row.querySelector('.mark'), face = doing(k);
    if (mark.dataset.icon !== face) { mark.dataset.icon = face; mark.replaceChildren(icon(face, 16)); }
    put(row.querySelector('.text'), k.name);
    put(row.querySelector('.sub'), k.status === 'done' ? 'Finished' : say(k.now ?? k.latest) || 'Starting');
    put(row.querySelector('.facts'), stepsOf(k).length ? headline(k) : k.type ?? '');
    dress(b.el, { '--wall': paint.hot, '--ink': paint.ink });
    b.fork = { stripes: paint.stripes, j, of };
  }

  // ---- The open band --------------------------------------------------------------------------------
  function lookOf(m) {
    const p = paintOf(agent);
    if (typeof m.open === 'number' && m.open !== m.live) return { stripes: p.stripes, wall: doneWall(p, m.open, m.steps.length), ink: '#FFFFFF' };
    if (agent.status === 'needs') return p.ask;
    if (agent.status === 'closed') return { stripes: p.stripes, wall: p.deep, ink: '#FFFFFF' };
    return { stripes: p.stripes, wall: p.hot, ink: p.ink };
  }

  function words(m) {
    const n = m.steps.length, past = typeof m.open === 'number' && m.open !== m.live ? m.steps[m.open] : null, q = agent.ask?.questions?.[0];
    if (past) return { figure: String(m.open + 1), face: 'tick', title: past.text, of: `Step ${m.open + 1} of ${n}`,
      now: [took(past) ? `Took ${took(past)}` : 'Done', past.acts ? many(past.acts, 'action') : '', past.failed ? many(past.failed, 'failed check') : ''].filter(Boolean).join(', '),
      items: (past.files ?? []).map((f) => short(f, agent.cwd)), itemsName: 'Changed' };
    const f = figure(agent), face = doing(agent);
    if (agent.status === 'needs' && q) return { figure: f, face, title: q.question, now: `Asked ${span(now - (agent.ask.t ?? now))} ago`, options: q.options, says: `Answer it in the agent’s chat${agent.ask.questions.length > 1 ? `. ${many(agent.ask.questions.length - 1, 'more question')} there` : ''}.` };
    const act = agent.now, waited = span(now - (agent.last ?? now));
    const line = agent.status === 'working' ? { icon: act?.kind ?? 'think', now: `${say(act) || 'Thinking'}${agent.hold ? '. It may need your permission' : ''}`, time: span(now - (act?.t ?? agent.last ?? now)) }
      : agent.status === 'idle' ? { icon: 'wait', now: helpers.length ? `Waiting for ${many(helpers.length, 'helper')}` : `Waiting for your next message${agent.waits ? `, with ${many(agent.waits, 'command')} still running` : ''}`, time: now - agent.last < 5e3 ? '' : waited }
      : { icon: agent.status === 'closed' ? 'closed' : 'tick', now: STATUS[agent.status], time: `${waited} ago` };
    const title = m.open === 'solo' ? brief(agent.request || agent.name, 200) : m.open === 'end' ? `All ${n} steps done` : m.steps[m.open].text;
    return { figure: f, face, ...line, title, says: agent.says?.text, of: typeof m.open === 'number' ? `Step ${m.open + 1} of ${n}` : '' };
  }

  function openUpBand(b) {
    if (b.open) return;
    b.closing?.remove();
    const title = h('h2', { class: 'title' }), now = h('p', { class: 'now' }), items = h('ul', { class: 'items' }), says = h('p', { class: 'says' }), of = h('span', { class: 'of' });
    const w = h('div', { class: 'words' }, title, now, items, says, of), brush = board();
    b.open = { el: h('div', { class: 'open' }, ...brush.nodes, w), w, title, now, items, says, of, brush };
    b.el.append(b.open.el);
  }
  // An open band becomes a row again. Its title folds into the row. Its line stays and slides away under the next band,
  // unless the figure just flew apart.
  function closeBand(b, quickly, shattered) {
    if (!b.open) return;
    const { el, w, title } = b.open; b.open = null;
    if (quickly || calm()) return el.remove();
    b.closing = el;
    el.querySelectorAll(shattered ? 'canvas, .badge' : '.badge').forEach((e) => { e.style.visibility = 'hidden'; });
    setTimeout(() => el.remove(), shattered ? 210 : 540);
    [...w.children].forEach((e) => e !== title && e.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 90, fill: 'forwards' }));
    title.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateY(-18px) scale(.42)' }], { duration: 200, easing: CSS.out, fill: 'forwards' });
    b.row.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 160, delay: 110, fill: 'backwards' });
  }

  function fill(o, t, narrow) {
    put(o.title, t.title); put(o.of, t.of ?? '');
    if (o.nowText !== t.now || o.nowIcon !== t.icon) {
      const fresh = o.nowText != null && !calm();
      o.nowText = t.now; o.nowIcon = t.icon;
      o.now.replaceChildren(...[t.icon && icon(t.icon, 20), h('span', { class: 'what' }, t.now), (o.time = h('span', { class: 'time' }, t.time ?? ''))].filter(Boolean));
      if (fresh) o.now.animate([{ opacity: 0, transform: 'translateY(6px)' }, { opacity: 1, transform: 'none' }], { duration: 180, easing: CSS.out });
    } else if (o.time) put(o.time, t.time ?? '');
    const items = t.options ?? t.items ?? [], had = items.join('|');
    if (o.had !== had) { o.had = had; o.items.replaceChildren(...items.slice(0, 5).map((x) => h('li', {}, x))); }
    o.items.hidden = !items.length; o.items.classList.toggle('options', !!t.options);
    if (o.saysText !== (t.says ?? '')) { const fresh = o.saysText != null && !calm(); o.saysText = t.says ?? ''; o.says.textContent = t.says ?? ''; if (fresh) o.says.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 240, easing: CSS.out }); }
    // The biggest size that keeps the title to a few lines.
    const key = `${t.title} ${o.w.clientWidth}`;
    if (o.sized !== key) { o.sized = key; for (const [size, lines] of narrow ? [['big', 3], ['mid', 5], ['low', 99]] : [['huge', 3], ['big', 4], ['mid', 5], ['low', 99]]) { o.title.dataset.size = size; if (Math.round(o.title.offsetHeight / parseFloat(getComputedStyle(o.title).lineHeight)) <= lines && o.title.scrollWidth <= o.title.clientWidth + 1) break; } }
  }

  // ---- Putting it together --------------------------------------------------------------------------
  // how: 'first' (it was not here before), 'move' (slide to the new place) or 'still' (be there at once)
  function settle(how) {
    if (!agent || !W) return;
    const was = model, narrow = W < 560, paint = paintOf(agent), night = dark.matches;
    model = read();
    const m = model, look = lookOf(m), n = m.steps.length, t = words(m), stay = how === 'still' || calm();
    const left = narrow ? 68 : W >= 1000 ? 136 : 104;
    root.toggleAttribute('data-narrow', narrow);
    dress(root, { '--text': `${left}px`, '--deep': paint.deep, '--hot': paint.hot, '--on-hot': paint.ink, '--s0': paint.stripes[0], '--s1': paint.stripes[1], '--s2': paint.stripes[2] });
    const head = bands.get('head') ?? headBand();
    fillHead(head);

    // The words stand beside the figure, or above it when the open band is taller than it is wide.
    const openKey = m.open === 'solo' || m.open === 'end' ? m.open : `s${m.open}`, b = bands.get(openKey) ?? band(openKey), opening = !b.open;
    openUpBand(b);
    const o = b.open, spare = H - head.tall - m.helpers.length * HELPER - Math.min(6, n) * ROW, beside = !narrow && H > 0 && spare < W * 0.95;
    o.w.style.width = `${Math.round(W * (beside ? widthRoom(t.figure, W) : 1) - left - (narrow ? 20 : 24))}px`;
    const fresh = opening || o.key !== `${t.figure}`; o.key = `${t.figure}`;
    const turned = o.wall && o.wall !== look.wall; // the same step, on another wall: it asks something, or goes on
    if (turned) o.nowText = o.saysText = null;
    o.wall = look.wall;
    fill(o, t, narrow);
    // "Step 4 of 7" stands on the ground, left of the figure. Without room there, it follows the words.
    o.of.hidden = !t.of; o.of.className = 'of ground'; o.of.style.maxWidth = '';
    if (!beside && t.of) {
      const free = leftOf(t.figure, W, scaleFor(t.figure, W, narrow ? 306 : 900, false)) - left - 12;
      o.of.style.maxWidth = `${Math.max(0, free)}px`;
      if (o.of.scrollWidth > free) { o.of.className = 'of'; o.of.style.maxWidth = ''; }
    }
    // The words set how low the ground can be.
    const wordsTall = o.w.offsetHeight + 28, guess = scaleFor(t.figure, W, 440, beside) * RIBBON;
    const least = !beside ? Math.max(narrow ? 480 : 640, wordsTall + (narrow ? 300 : 420)) : Math.max(H < 760 ? 360 : 420, wordsTall + 28 + guess + 26);
    const place = arrange(m, head.tall, least), scale = scaleFor(t.figure, W, beside ? place.open.tall : Math.min(narrow ? 306 : 900, place.open.tall - wordsTall), beside), line = Math.round(scale * RIBBON);
    sheet.style.height = `${place.total}px`;
    dress(root, { '--line': `${line}px`, '--mid': `${EDGE + line / 2}px` });
    dress(b.el, { '--ink': look.ink, '--on': look.wall });
    if (o.of.classList.contains('ground')) rest(o, Math.round(place.open.tall - 28 - line - 46 - o.of.offsetHeight), !stay);

    const wanted = new Set(['head', ...place.spots.map((s) => s.key)]), forward = was && rank(m.live, n) > rank(was.live, was.steps.length) && looking == null && how === 'move';
    const oldKey = was && (was.open === 'solo' || was.open === 'end' ? was.open : `s${was.open}`), old = oldKey && oldKey !== openKey ? bands.get(oldKey) : null;
    // The step it just finished flies apart, before its band closes.
    if (forward && old?.open && !stay) explode(old, was);

    if (stay || how === 'first') root.classList.add('still');
    for (const s of place.spots) {
      const x = bands.get(s.key) ?? band(s.key), isNew = x.y == null, i = s.key[0] === 's' && s.key !== 'solo' ? Number(s.key.slice(1)) : null;
      if (i != null) { if (!s.open) stepRow(x, i); }
      else if (s.key === 'end' && !s.open) endRow(x);
      else if (s.key === 'before' || s.key === 'after') foldRow(x, s.key === 'before', s.count);
      else if (s.key === 'helpers') moreHelpers(x, m.extra);
      else if (s.key.startsWith('k-')) helperRow(x, m.helpers.find((k) => `k-${k.id}` === s.key), m.helpers.findIndex((k) => `k-${k.id}` === s.key), m.helpers.length);
      if (!s.open) { closeBand(x, stay || !x.el.hasAttribute('data-open'), x === old && forward); x.el.removeAttribute('data-open'); }
      const wall = i != null ? (m.steps[i].state === 'done' ? doneWall(paint, i, n) : todoWall(paint, i, n, night)) : s.key === 'before' ? doneWall(paint, s.count - 1, n) : s.key === 'after' ? todoWall(paint, n - 1, n, night) : s.key === 'helpers' ? paint.deep : null;
      if (wall && !s.open) dress(x.el, { '--wall': i === m.live ? paint.hot : wall, '--ink': i === m.live ? paint.ink : i != null ? (m.steps[i].state === 'done' ? '#FFFFFF' : todoInk(paint, night)) : s.key === 'after' ? todoInk(paint, night) : '#FFFFFF' });
      if (s.key === 'end' && !s.open) dress(x.el, { '--wall': paint.hot, '--ink': paint.ink });
      if (isNew && how !== 'first' && !stay) { // it comes out from under the band that follows it
        const next = place.spots.filter((q) => q.z > s.z).sort((p, q) => p.z - q.z)[0];
        x.el.style.transition = 'none'; x.el.style.transform = `translateY(${s.key === 'end' ? place.total : next ? bands.get(next.key)?.y ?? s.y + s.tall : place.total}px)`; void x.el.offsetHeight; x.el.style.transition = '';
      }
      x.y = s.y; x.el.style.zIndex = s.z; x.el.style.transform = `translateY(${s.y}px)`;
      x.row.inert = !!s.open || !s.tall;
      x.el.toggleAttribute('data-tucked', !s.tall);
      if (s.key.startsWith('k-')) drawFork(x, isNew && !stay && how !== 'first');
    }
    for (const [key, x] of bands) if (!wanted.has(key)) leave(x, place, stay);

    // Open the door.
    b.el.setAttribute('data-open', ''); b.el.toggleAttribute('aria-current', false);
    if (openKey === (m.live === 'solo' || m.live === 'end' ? m.live : `s${m.live}`)) b.el.setAttribute('aria-current', 'step');
    if (b.wallNow !== look.wall) {
      const first = b.wallNow == null || opening; b.wallNow = look.wall;
      flood(b, look.wall, !stay && how !== 'first', first ? '22px' : `${place.open.tall - 60}px`);
    }
    if ((opening || turned) && !stay && how !== 'first') enter(o, forward ? 240 : 90);
    o.brush.size(W, Math.max(H, place.open.tall, 720));
    o.brush.face(t.face, agent.status === 'working' && !!agent.now && m.open === m.live);
    const forks = m.helpers.map((k, j) => ({ x: forkX(j, m.helpers.length, line), width: forkWide(line), stripes: paintOf(k).stripes }));
    o.brush.show({ figure: t.figure, look, H: place.open.tall, scale, forks, top: beside ? 0 : wordsTall }, stay ? 'jump' : opening ? 'write' : 'change', how === 'first' ? 120 : forward ? 380 : 0, quick && how === 'first' ? 560 : 780)
      .then((written) => { if (written && forward && m.live === 'end' && bands.get('end')?.open === o) finale(b, look); });
    if (seen !== agent.now?.id && was && !fresh && agent.now && m.open === m.live) o.brush.pulse();
    seen = agent.now?.id;
    if (stay || how === 'first') { void root.offsetHeight; root.classList.remove('still'); }
    put(news, agent.status === 'needs' ? `${agent.name}: ${STATUS.needs}` : typeof m.live === 'number' ? `${headline(agent)}: ${m.steps[m.live].text}` : headline(agent));
  }
  const rank = (live, n) => live === 'solo' ? -1 : live === 'end' ? n : live;
  const widthRoom = (f, w) => { const s = scaleFor(f, w, 4000, true); return f === 'tick' ? 0.6 : f === 'loop' ? 0.94 : leftOf(f, w, s) / w; };

  // "Step 4 of 7" stands on the line, so it moves with the line, from wherever it is now.
  function rest(o, top, move) {
    if (o.top === top) return;
    const off = o.top == null || !move ? 0 : o.top - top + new DOMMatrixReadOnly(getComputedStyle(o.of).transform).m42;
    o.top = top; o.of.style.top = `${top}px`;
    if (off) o.of.animate([{ transform: `translateY(${off}px)` }, { transform: 'none' }], { duration: 520, easing: CSS.door });
  }
  function enter(o, wait) {
    [o.title, o.now, o.items, o.says, o.of].forEach((e, i) => e.animate([{ opacity: 0, transform: 'translateY(14px)' }, { opacity: 1, transform: 'none' }], { duration: 320, delay: wait + i * 50, easing: CSS.out, fill: 'backwards' }));
  }
  function flood(b, colour, move, from) {
    if (!move) { b.flood.style.background = colour; return; }
    const over = h('i', { class: 'flood' }); over.style.background = colour; b.flood.after(over);
    const under = b.flood; b.flood = over;
    over.animate([{ clipPath: `circle(0px at var(--mid) ${from})` }, { clipPath: `circle(145% at var(--mid) ${from})` }], { duration: 640, easing: CSS.out }).finished.then(() => under.remove(), () => under.remove());
  }
  // The finished number flies apart. Its canvas covers the part of the stage that is on the screen.
  function sparks(pieces, at, options) {
    const top = H ? root.scrollTop : 0, canvas = h('canvas', { class: 'sparks', 'aria-hidden': 'true' });
    canvas.style.top = `${top}px`; root.append(canvas);
    burst(canvas, fit(canvas, W, H || root.offsetHeight), pieces.map((q) => ({ ...q, y: q.y - top })), { x: at.x, y: at.y - top, ...options });
  }
  function explode(b, was) {
    const p = b.open.brush.pieces();
    if (!p) return;
    sparks(p.list.map((q) => ({ ...q, y: q.y + b.y })), { x: p.x, y: p.y + b.y }, { reach: Math.min(W, 900) * 0.36, stripes: lookOf(was).stripes });
    queueMicrotask(() => b.row.querySelector('.mark')?.animate([{ transform: 'translate(-50%, -50%) scale(.6)', opacity: 0 }, { transform: 'translate(-50%, -50%) scale(1.18)', opacity: 1, offset: 0.55 }, { transform: 'translate(-50%, -50%) scale(1)', opacity: 1 }], { duration: 340, delay: 90, easing: CSS.out, fill: 'backwards' }));
  }
  // Everything is done: the tick fires from its tip, and a wave runs up through the finished steps.
  function finale(b, look) {
    const p = b.open.brush.tip(), at = { x: p.x, y: p.y + b.y }, paint = paintOf(agent), colours = [look.stripes, [paint.deep, look.stripes[0], paint.deep]];
    const pieces = Array.from({ length: 34 }, (_, i) => ({ ...at, dir: -Math.PI * (0.02 + 1.06 * i / 33), angle: i, long: p.wide * 0.8, wide: p.wide * 0.8 }));
    sparks(pieces, at, { reach: Math.min(W, 900) * 0.62, stripes: colours[0], ms: 1500 });
    [...bands.values()].filter((x) => x.key[0] === 's' && x.y != null && !x.el.hasAttribute('data-tucked')).sort((x, y) => y.y - x.y).forEach((x, i) => {
      const at = 'translate(-50%, -50%)', row = x.row.firstChild;
      row?.querySelector('.mark')?.animate([{ transform: `${at} scale(1)` }, { transform: `${at} scale(1.5)`, offset: 0.35 }, { transform: `${at} scale(1)` }], { duration: 420, delay: 60 + i * 45, easing: CSS.out });
      row?.querySelector('.text')?.animate([{ transform: 'none' }, { transform: 'translateX(10px)', offset: 0.35 }, { transform: 'none' }], { duration: 420, delay: 60 + i * 45, easing: CSS.out });
    });
  }
  function leave(x, place, stay) {
    bands.delete(x.key);
    if (stay) return x.el.remove();
    const next = place.spots.filter((q) => q.z > Number(x.el.style.zIndex)).sort((p, q) => p.z - q.z)[0];
    x.row.inert = true; x.el.style.transform = `translateY(${next ? next.y : place.total}px)`;
    setTimeout(() => x.el.remove(), 540);
  }

  // ---- The head, and small rows ---------------------------------------------------------------------
  function headBand() {
    const b = band('head'); b.el.classList.add('head'); b.flood.remove(); b.y = 0;
    b.el.style.zIndex = 1;
    b.name = h('h1', {}); b.goal = h('p', { class: 'goal' }); b.facts = h('ul', { class: 'about' }); b.issue = h('p', { class: 'issue' }); b.up = h('button', { class: 'parent', type: 'button', onclick: (e) => pick(agent.parent, e) }, icon('back', 16), h('span', {}, 'The agent that sent it'));
    b.row.className = 'headline'; b.row.append(track(), b.in = h('div', { class: 'in' }, b.up, b.name, b.goal, b.issue, b.facts));
    return b;
  }
  function fillHead(b) {
    dress(b.el, { '--wall': paintOf(agent).deep, '--ink': '#FFFFFF', '--soft-ink': softOn(paintOf(agent).deep, '#FFFFFF') });
    put(b.name, agent.name);
    const goal = agent.plan?.goal ?? (stepsOf(agent).length ? agent.request : '') ?? ''; put(b.goal, goal); b.goal.hidden = !goal;
    b.up.hidden = !agent.parent;
    b.issue.hidden = !agent.issue; if (agent.issue) put(b.issue, `Issue ${agent.issue.number}${agent.issue.title ? `: ${agent.issue.title}` : ''}`);
    const facts = [`${agent.status === 'working' ? 'Working for' : 'Started'} ${span(now - agent.started)}${agent.status === 'working' ? '' : ' ago'}`, agent.kind === 'sub' ? agent.type : agent.project, agent.branch, modelName(agent.model)].filter(Boolean), had = facts.join('|');
    if (b.had !== had) { b.had = had; b.facts.replaceChildren(...facts.map((f) => h('li', {}, f))); }
    b.tall = Math.ceil(b.in.offsetHeight) + 36;
  }
  function endRow(b) {
    if (!b.row.firstChild) b.row.append(h('button', { class: 'row live', type: 'button', onclick: press((key) => visit(null, key)) }, track(), h('span', { class: 'mark' }, icon('tick', 16)), h('span', { class: 'text' }), h('span', { class: 'facts' }, 'Back to now')));
    put(b.row.querySelector('.text'), `All ${model.steps.length} steps done`);
  }
  function moreHelpers(b, count) {
    if (!b.row.firstChild) b.row.append(h('div', { class: 'row' }, h('span', { class: 'mark' }, icon('delegate', 16)), h('span', { class: 'text' })));
    put(b.row.querySelector('.text'), `${count} more helpers, all in the list of agents`);
  }

  // Each helper's line keeps its own lane under the parent's line. The first helper turns off first.
  const forkWide = (line) => Math.max(9, Math.floor(line / 15) * 3), forkX = (j, n, line) => EDGE + line - forkWide(line) / 2 - j * (forkWide(line) + 3) - Math.max(0, (line - n * (forkWide(line) + 3)) / 2);
  function drawFork(b, grow) {
    const line = parseFloat(root.style.getPropertyValue('--line')), canvas = b.row.querySelector('.fork'), key = `${line} ${b.fork.j} ${b.fork.of} ${b.fork.stripes}`;
    if (b.drawn === key) return; b.drawn = key;
    const ctx = fit(canvas, 104, HELPER), { j, of } = b.fork, lines = [];
    for (let q = of - 1; q >= j; q--) {
      const x = forkX(q, of, line), k = model.helpers[q];
      if (k) lines.push([stroke(q === j ? [[x, -2], [x, HELPER / 2, 14], [90, HELPER / 2]] : [[x, -2], [x, HELPER + 2]]), { width: forkWide(line), stripes: paintOf(k).stripes }, q === j]);
    }
    const draw = ({ share }) => { if (b.drawn !== key) return; ctx.clearRect(0, 0, 104, HELPER); lines.forEach(([s, look, own]) => ribbon(ctx, s, look, own ? share : 1)); };
    if (!grow) return draw({ share: 1 });
    // A new helper: its line grows out of the line above, and the badge lands on its end.
    const time = clock(draw), at = 'translate(-50%, -50%)';
    time.set({ share: 0 }); time.go('share', 1, 420, { ease: HAND, wait: 220 });
    b.row.querySelector('.mark').animate([{ opacity: 0, transform: `${at} scale(.6)` }, { opacity: 1, transform: `${at} scale(1.18)`, offset: 0.55 }, { opacity: 1, transform: at }], { duration: 320, delay: 540, easing: CSS.out, fill: 'backwards' });
  }

  const visit = (i, key) => { looking = i; settle(key ? 'still' : 'move'); root.focus?.({ preventScroll: true }); };
  const again = () => settle('still');
  dark.addEventListener('change', again);
  const size = new ResizeObserver(([e]) => {
    const w = Math.round(e.contentRect.width), tall = innerWidth < 860 ? 0 : Math.round(e.contentRect.height), first = !W;
    if (w === W && tall === H) return;
    W = w; H = tall; settle(first ? begin : 'still');
  });
  size.observe(root);

  return {
    el: root,
    update(next, agents, at, how = 'move') { const first = !agent; agent = next; helpers = agents.filter((k) => k.parent === next.id && isLive(k)); now = at; if (W) settle(first ? begin : how); },
    tick(at) { now = at; const b = model && bands.get(model.open === 'solo' || model.open === 'end' ? model.open : `s${model.open}`); if (b?.open) { fillHead(bands.get('head')); fill(b.open, words(model), W < 560); } },
    close() { size.disconnect(); dark.removeEventListener('change', again); root.remove(); },
  };
}
