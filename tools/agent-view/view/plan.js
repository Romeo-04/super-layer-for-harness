// The Plan view. The plan is a stack of sliding doors, one per step. The step the agent is on stands open.
// Every band is as tall as the whole stage and only ever moves up or down; a later band covers an earlier one.
import { RIBBON, fit, fits, ribbon, stroke } from './line.js';
import { EDGE, board, leftOf, scaleFor } from './board.js';
import { doneWall, lookOf, paintOf, softOn, todoInk, todoWall } from './paint.js';
import { CSS, HAND, burst, calm, clock } from './motion.js';
import { STATUS, allDone, brief, doing, dress, finished, h, headline, icon, isLive, many, put, say, short, standing, stepsOf, took } from './parts.js';
import { headOf, telling, wordBlock } from './words.js';

// How tall the rows are. A narrow stage gives a name two lines. A helper's row holds one line more.
const WIDE = { step: 44, helper: 60 }, NARROW = { step: 56, helper: 76 }, MOST_HELPERS = 4;
const dark = matchMedia('(prefers-color-scheme: dark)');

// begin: how it first appears, 'first' (its line writes the figure) or 'still'. quick: the line writes faster.
export function stage({ pick, begin = 'first', quick = false }) {
  const bands = new Map(), gone = new Map(), list = h('ol', { class: 'bands' }), sheet = h('div', { class: 'sheet' }, list), root = h('section', { class: 'stage', 'aria-label': 'Plan' }, sheet), news = h('p', { class: 'unseen', role: 'status' });
  root.append(news);
  let W = 0, H = 0, rows = WIDE, agent, helpers = [], now = 0, model, looking = null, openUp = false, openDown = false, seen;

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
    const extra = m.helpers.length * rows.helper + (m.extra ? rows.step : 0);
    const room = Math.max(2, (H ? Math.floor((H - head - least - extra) / rows.step) : 6) - between);
    const most = H ? above : Math.min(above, 1); // on a phone the finished steps share one row, so that the step it is on comes first
    let up = most, down = below;
    if (up + down > room) { up = Math.min(most, Math.max(Math.ceil(room / 2), room - below)); down = Math.min(below, Math.max(1, room - up)); }
    const packUp = up < above ? above - up + 1 : 0, packDown = down < below ? below - down + 1 : 0;
    const spots = [];
    let y = head;
    const row = (key, z, tall = rows.step) => { spots.push({ key, y, z, tall }); y += tall; };
    const tucked = (key, z) => spots.push({ key, y, z, tall: 0 }); // folded: it lies under the sheet that comes next
    // finished steps, the first ones folded into one row
    if (packUp) {
      row('before', 5), spots.at(-1).count = packUp;
      for (let i = 0; i < packUp; i++) (openUp ? row : tucked)(`s${i}`, 10 * i + 10);
    }
    for (let i = packUp; i < above; i++) row(`s${i}`, 10 * i + 10);
    const openSpot = { key: openAt < 0 ? 'solo' : openAt === n ? 'end' : `s${openAt}`, y, z: openAt < 0 ? 10 : 10 * openAt + 10, open: true };
    spots.push(openSpot);
    const others = (between + (packDown && !openDown ? down : packDown ? below + 1 : down)) * rows.step + extra;
    openSpot.tall = Math.max(least, H - y - others); y += openSpot.tall;
    m.helpers.forEach((k, j) => row(`k-${k.id}`, openSpot.z + 1 + j, rows.helper));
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
    const back = gone.get(key); // it is still on its way out: it turns round
    if (back) { clearTimeout(back.gone); gone.delete(key); bands.set(key, back); return back; }
    const el = h('li', { class: 'band' }), b = { key, el, y: null, row: h('div', { class: 'slot' }), flood: h('i', { class: 'flood' }) };
    el.append(b.flood, b.row); list.append(el); bands.set(key, b);
    return b;
  }
  // Tab and a screen reader meet the bands in the order of the screen: a new one goes in front of the one that follows
  // it. One that is there already is moved only by a browser that lets its slide run on (a helper follows the open step).
  function inOrder(spots) {
    let next = null;
    for (const { key } of spots.toReversed()) {
      const { el, y } = bands.get(key) ?? band(key);
      if (y == null) list.insertBefore(el, next);
      else if (next && el.compareDocumentPosition(next) & Node.DOCUMENT_POSITION_PRECEDING) list.moveBefore?.(el, next);
      next = el;
    }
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
    if (!b.row.firstChild) b.row.append(h('button', { class: `row fold ${up ? 'done' : 'todo'}`, type: 'button', onclick: press((key) => { up ? openUp = !openUp : openDown = !openDown; settle(key ? 'still' : 'move', !up && openDown); }) }, up ? track() : h('i', { class: 'guide' }), h('span', { class: 'mark' }, icon('more', 16)), h('span', { class: 'text' })));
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
  function lookAt(m) {
    const p = paintOf(agent);
    return typeof m.open === 'number' && m.open !== m.live ? { stripes: p.stripes, wall: doneWall(p, m.open, m.steps.length), ink: '#FFFFFF' } : lookOf(agent);
  }

  function words(m) {
    const n = m.steps.length, past = typeof m.open === 'number' && m.open !== m.live ? m.steps[m.open] : null;
    if (past) return { figure: String(m.open + 1), face: 'tick', title: past.text, of: `Step ${m.open + 1} of ${n}`,
      now: [took(past) ? `Took ${took(past)}` : 'Done', past.acts ? many(past.acts, 'action') : '', past.failed ? many(past.failed, 'failed check') : ''].filter(Boolean).join(', '), items: (past.files ?? []).map((f) => short(f, agent.cwd)) };
    const title = m.open === 'solo' ? brief(agent.request || agent.name, 200) : m.open === 'end' ? finished(n) : m.steps[m.open].text, t = telling(agent, helpers.length, now);
    return t.title ? t : { ...t, title, of: typeof m.open === 'number' ? `Step ${m.open + 1} of ${n}` : '' };
  }

  // Opens a band and says whether it is a new one. A band that is still closing gets its words and its figure back.
  function openUpBand(b, stay) {
    if (b.open) return false;
    const { closing } = b; b.closing = null; clearTimeout(closing?.timer);
    if (closing && !closing.shattered) {
      // New fades from what is on the screen now: a running one that is turned round shows its end for a moment.
      const words = closing.fades.map(({ effect: { target } }) => { const { opacity, transform } = getComputedStyle(target); return [target, { opacity, transform }]; });
      closing.fades.forEach((a) => a.cancel());
      if (!stay) words.forEach(([e, from]) => e.animate([from, { opacity: 1, transform: 'none' }], { duration: 200, easing: CSS.out }));
      closing.el.querySelector('.badge').style.visibility = '';
      b.open = closing; return false;
    }
    closing?.el.remove();
    const words = wordBlock(), brush = board();
    b.open = { el: h('div', { class: 'open' }, ...brush.nodes, words.el), words, brush };
    b.el.append(b.open.el);
    return true;
  }
  // An open band becomes a row again. Its title folds into the row. Its line stays and slides away under the next band,
  // unless the figure just flew apart. The words go from where they are: they may still be coming in.
  function closeBand(b, quickly, shattered) {
    if (!b.open) return;
    const o = b.open, { el, words } = o; b.open = null;
    if (quickly || calm()) return el.remove();
    el.querySelectorAll(shattered ? 'canvas, .badge' : '.badge').forEach((e) => { e.style.visibility = 'hidden'; });
    const fades = [...words.el.children].map((e) => e === words.title ? e.animate({ opacity: 0, transform: 'translateY(-18px) scale(.42)' }, { duration: 200, easing: CSS.out, fill: 'forwards' }) : e.animate({ opacity: 0 }, { duration: 90, fill: 'forwards' }));
    b.closing = Object.assign(o, { shattered, fades, timer: setTimeout(() => { el.remove(); b.closing = null; }, shattered ? 210 : 540) });
  }

  // ---- Putting it together --------------------------------------------------------------------------
  // how: 'first' (it was not here before), 'move' (slide to the new place) or 'still' (be there at once)
  // more: the steps to come were just folded out, so the stage shows them
  function settle(how, more) {
    if (!agent || !W) return;
    const was = model, narrow = W < 560, paint = paintOf(agent), night = dark.matches, held = root.contains(document.activeElement) && document.activeElement;
    model = read();
    const m = model, look = lookAt(m), n = m.steps.length, t = words(m), stay = how === 'still' || calm();
    const left = narrow ? 68 : W >= 1000 ? 136 : 104; rows = narrow ? NARROW : WIDE;
    root.toggleAttribute('data-narrow', narrow);
    dress(root, { '--text': `${left}px`, '--step': `${rows.step}px`, '--helper': `${rows.helper}px`, '--deep': paint.deep, '--hot': paint.hot, '--on-hot': paint.ink, '--s0': paint.stripes[0], '--s1': paint.stripes[1], '--s2': paint.stripes[2] });
    const head = bands.get('head') ?? headBand();
    fillHead(head);

    // The words stand beside the figure, or above it when the open band is taller than it is wide.
    const openKey = m.open === 'solo' || m.open === 'end' ? m.open : `s${m.open}`, b = bands.get(openKey) ?? band(openKey), opening = openUpBand(b, stay);
    const o = b.open, { words: w } = o, spare = H - head.tall - m.helpers.length * rows.helper - Math.min(6, n) * rows.step, beside = !narrow && H > 0 && spare < W * 0.95;
    w.el.style.width = `${Math.round(W * (beside ? widthRoom(t.figure, W) : 1) - left - (narrow ? 20 : 24))}px`;
    const key = `${t.figure} ${W}`, fresh = opening || o.key !== key; o.key = key;
    const turned = o.wall && o.wall !== look.wall; // the same step, on another wall: it asks something, or goes on
    if (turned) w.forget();
    o.wall = look.wall;
    w.fill(t, o.small = narrow || (beside && H < 700), stay);
    // "Step 4 of 7" stands on the ground, left of the figure. Without room there, it follows the words.
    w.of.hidden = !t.of; w.of.className = 'of ground'; w.of.style.maxWidth = '';
    if (!beside && t.of) {
      const free = leftOf(t.figure, W, scaleFor(t.figure, W, narrow ? 306 : 900, false)) - left - 12;
      w.of.style.maxWidth = `${Math.max(0, free)}px`;
      if (w.of.scrollWidth > free) { w.of.className = 'of'; w.of.style.maxWidth = ''; }
    }
    // The words set how low the ground can be, and "Step 4 of 7" needs its own room above it.
    const wordsTall = w.el.offsetHeight + 28, guess = scaleFor(t.figure, W, 440, beside) * RIBBON, count = w.of.classList.contains('ground') ? w.of.offsetHeight + 32 : 0;
    // On a small screen the page goes on below. So a door that stands open never gets shorter: the next action has a shorter
    // name, and all of that would move.
    const least = o.least = Math.max(H || fresh || turned ? 0 : o.least, !beside ? Math.max(narrow ? 480 : 640, wordsTall + (narrow ? 300 : 420)) : Math.max(H < 760 ? 360 : 420, wordsTall + 54 + guess + count));
    const place = arrange(m, head.tall, least), scale = scaleFor(t.figure, W, beside ? place.open.tall : Math.min(narrow ? 306 : 900, place.open.tall - wordsTall), beside), line = Math.round(scale * RIBBON);
    const shift = roll(place, more, stay);
    dress(root, { '--line': `${line}px`, '--mid': `${EDGE + line / 2}px` });
    dress(b.el, { '--ink': look.ink, '--on': look.wall });
    if (w.of.classList.contains('ground')) rest(o, Math.round(place.open.tall - 28 - line - 46 - w.of.offsetHeight), !stay);

    const wanted = new Set(['head', ...place.spots.map((s) => s.key)]), forward = was && rank(m.live, n) > rank(was.live, was.steps.length) && looking == null && how === 'move';
    const oldKey = was && (was.open === 'solo' || was.open === 'end' ? was.open : `s${was.open}`), old = oldKey && oldKey !== openKey ? bands.get(oldKey) : null;
    // The step it just finished flies apart, before its band closes.
    if (forward && old?.open && !stay) explode(old, was, shift);

    if (stay || how === 'first') root.classList.add('still');
    inOrder(place.spots);
    for (const s of place.spots) {
      const x = bands.get(s.key), isNew = x.y == null, i = s.key[0] === 's' && s.key !== 'solo' ? Number(s.key.slice(1)) : null;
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
        x.el.style.transition = 'none'; x.el.style.transform = `translateY(${(s.key === 'end' ? place.total : next ? bands.get(next.key)?.y ?? s.y + s.tall : place.total) + shift}px)`; void x.el.offsetHeight; x.el.style.transition = '';
      }
      x.y = s.y; x.el.style.zIndex = s.z; x.el.style.transform = `translateY(${s.y}px)`;
      x.row.inert = !!s.open; x.el.inert = !s.tall;
      if (s.key.startsWith('k-')) drawFork(x, isNew && !stay && how !== 'first');
    }
    for (const [key, x] of bands) if (!wanted.has(key)) leave(x, place, stay);

    // Open the door.
    b.el.setAttribute('data-open', ''); b.el.toggleAttribute('aria-current', false);
    if (openKey === (m.live === 'solo' || m.live === 'end' ? m.live : `s${m.live}`)) b.el.setAttribute('aria-current', 'step');
    if (b.wallNow !== look.wall) {
      const first = b.wallNow == null || opening; b.wallNow = look.wall;
      flood(b, look.wall, !stay && how !== 'first', first ? `${rows.step / 2}px` : `${place.open.tall - 60}px`);
    }
    if ((opening || turned) && !stay && how !== 'first') w.enter(forward ? 240 : 90);
    o.brush.size(W, Math.max(H, place.open.tall, 720));
    o.brush.face(t.face, agent.status === 'working' && !!agent.now && m.open === m.live, stay);
    const forks = m.helpers.map((k, j) => ({ x: forkX(j, m.helpers.length, line), width: forkWide(line), stripes: paintOf(k).stripes }));
    o.brush.show({ figure: t.figure, look, H: place.open.tall, scale, forks, top: beside ? 0 : wordsTall }, stay ? 'jump' : opening ? 'write' : 'change', how === 'first' ? 120 : forward ? 380 : 0, quick && how === 'first' ? 560 : 780)
      .then((written) => { if (written && forward && m.live === 'end' && bands.get('end')?.open === o) finale(b, look); });
    if (seen !== agent.now?.id && was && !fresh && !stay && agent.now && m.open === m.live) o.brush.pulse();
    seen = agent.now?.id;
    if (stay || how === 'first') { void root.offsetHeight; root.classList.remove('still'); }
    // The row that had the focus is folded away, or its step stands open now: then the open step gets it.
    if (held && held !== w.title && (!held.isConnected || held.closest('[inert], .open'))) w.title.focus({ preventScroll: !stay });
    put(news, agent.status === 'needs' ? `${agent.name}: ${STATUS.needs}` : typeof m.live === 'number' ? `${headline(agent)}: ${m.steps[m.live].text}` : headline(agent));
  }
  // A stage that is too tall for the window can be scrolled. When a change scrolls it, every band starts from where it
  // stands on the screen, so the button that was pressed stays under the pointer. A sheet that gets shorter is cut off
  // after the slide.
  let total = 0, trim = 0;
  const cut = () => { clearTimeout(trim); trim = 0; sheet.style.height = `${total}px`; };
  function roll(place, more, stay) {
    const from = root.scrollTop, end = H ? place.total - H : 0, first = more && place.spots.at(-1 - place.spots.at(-1).count);
    const shift = Math.min(end, first ? first.y - rows.step : from) - from;
    total = place.total;
    if (shift < 0 && !stay) { clearTimeout(trim); trim = setTimeout(cut, 540); } else if (!trim || stay || total > sheet.offsetHeight) cut();
    if (!shift) return 0;
    root.scrollTop = from + shift;
    if (stay) return shift;
    const all = [...bands.values(), ...gone.values()].filter((x) => x.y != null), at = all.map((x) => new DOMMatrixReadOnly(getComputedStyle(x.el).transform).m42 + shift);
    all.forEach((x, i) => { x.el.style.transition = 'none'; x.el.style.transform = `translateY(${at[i]}px)`; });
    void sheet.offsetHeight;
    all.forEach((x) => { x.el.style.transition = ''; x.el.style.transform = `translateY(${x.y}px)`; });
    gone.forEach(drop);
    return shift;
  }
  const rank = (live, n) => live === 'solo' ? -1 : live === 'end' ? n : live;
  const widthRoom = (f, w) => { const s = scaleFor(f, w, 4000, true); return f === 'tick' ? 0.6 : f === 'loop' ? 0.94 : leftOf(f, w, s) / w; };

  // "Step 4 of 7" stands on the line, so it moves with the line, from wherever it is now.
  function rest(o, top, move) {
    if (o.top === top) return;
    const { of } = o.words, off = o.top == null || !move ? 0 : o.top - top + new DOMMatrixReadOnly(getComputedStyle(of).transform).m42;
    o.top = top; of.style.top = `${top}px`;
    if (off) of.animate([{ transform: `translateY(${off}px)` }, { transform: 'none' }], { duration: 520, easing: CSS.door });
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
  function explode(b, was, shift) {
    const p = b.open.brush.pieces(), top = b.y + shift;
    if (!p) return;
    sparks(p.list.map((q) => ({ ...q, y: q.y + top })), { x: p.x, y: p.y + top }, { reach: Math.min(W, 900) * 0.36, stripes: lookAt(was).stripes });
    queueMicrotask(() => b.row.querySelector('.mark')?.animate([{ transform: 'translate(-50%, -50%) scale(.6)', opacity: 0 }, { transform: 'translate(-50%, -50%) scale(1.18)', opacity: 1, offset: 0.55 }, { transform: 'translate(-50%, -50%) scale(1)', opacity: 1 }], { duration: 340, delay: 90, easing: CSS.out, fill: 'backwards' }));
  }
  // Everything is done: the tick fires from its tip, and a wave runs up through the finished steps.
  function finale(b, look) {
    const p = b.open.brush.tip(), at = { x: p.x, y: p.y + b.y }, paint = paintOf(agent), colours = [look.stripes, [paint.deep, look.stripes[0], paint.deep]];
    const pieces = Array.from({ length: 34 }, (_, i) => ({ ...at, dir: -Math.PI * (0.02 + 1.06 * i / 33), angle: i, long: p.wide * 0.8, wide: p.wide * 0.8 }));
    sparks(pieces, at, { reach: Math.min(W, 900) * 0.62, stripes: colours[0], ms: 1500 });
    [...bands.values()].filter((x) => x.key[0] === 's' && x.y != null && !x.row.inert && !x.el.inert).sort((x, y) => y.y - x.y).forEach((x, i) => {
      const at = 'translate(-50%, -50%)', row = x.row.firstChild;
      row?.querySelector('.mark')?.animate([{ transform: `${at} scale(1)` }, { transform: `${at} scale(1.5)`, offset: 0.35 }, { transform: `${at} scale(1)` }], { duration: 420, delay: 60 + i * 45, easing: CSS.out });
      row?.querySelector('.text')?.animate([{ transform: 'none' }, { transform: 'translateX(10px)', offset: 0.35 }, { transform: 'none' }], { duration: 420, delay: 60 + i * 45, easing: CSS.out });
    });
  }
  function leave(x, place, stay) {
    bands.delete(x.key);
    if (stay) return x.el.remove();
    const next = place.spots.filter((q) => q.z > Number(x.el.style.zIndex)).sort((p, q) => p.z - q.z)[0];
    x.el.inert = true; x.y = next ? next.y : place.total; x.el.style.transform = `translateY(${x.y}px)`;
    drop(x);
  }
  // It is taken away when its slide is over.
  const drop = (x) => { clearTimeout(x.gone); gone.set(x.key, x); x.gone = setTimeout(() => { gone.delete(x.key); x.el.remove(); }, 540); };

  // ---- The head, and small rows ---------------------------------------------------------------------
  function headBand() {
    const b = band('head'); b.el.classList.add('head'); b.flood.remove(); b.y = 0;
    b.el.style.zIndex = 1; b.words = headOf(pick);
    b.row.className = 'headline'; b.row.append(track(), b.words.el);
    return b;
  }
  function fillHead(b) {
    dress(b.el, { '--wall': paintOf(agent).deep, '--ink': '#FFFFFF', '--soft-ink': softOn(paintOf(agent).deep, '#FFFFFF') });
    b.words.fill(agent, now);
    b.tall = Math.ceil(b.words.el.offsetHeight) + 36;
  }
  function endRow(b) {
    if (!b.row.firstChild) b.row.append(h('button', { class: 'row live', type: 'button', onclick: press((key) => visit(null, key)) }, track(), h('span', { class: 'mark' }, icon('tick', 16)), h('span', { class: 'text' }), h('span', { class: 'facts' }, 'Back to now')));
    put(b.row.querySelector('.text'), finished(model.steps.length));
  }
  function moreHelpers(b, count) {
    if (!b.row.firstChild) b.row.append(h('div', { class: 'row' }, h('span', { class: 'mark' }, icon('delegate', 16)), h('span', { class: 'text' })));
    put(b.row.querySelector('.text'), `${count} more helpers, all in the list of agents`);
  }

  // Each helper's line keeps its own lane under the parent's line. The first helper turns off first.
  const forkWide = (line) => Math.max(9, Math.floor(line / 15) * 3), forkX = (j, n, line) => EDGE + line - forkWide(line) / 2 - j * (forkWide(line) + 3) - Math.max(0, (line - n * (forkWide(line) + 3)) / 2);
  function drawFork(b, grow) {
    const line = parseFloat(root.style.getPropertyValue('--line')), tall = rows.helper, canvas = b.row.querySelector('.fork'), key = `${line} ${b.fork.j} ${b.fork.of} ${b.fork.stripes}`;
    if (b.drawn === key && fits(canvas, 104, tall)) return; b.drawn = key;
    const ctx = fit(canvas, 104, tall), { j, of } = b.fork, lines = [];
    for (let q = of - 1; q >= j; q--) {
      const x = forkX(q, of, line), k = model.helpers[q];
      if (k) lines.push([stroke(q === j ? [[x, -2], [x, tall / 2, 14], [90, tall / 2]] : [[x, -2], [x, tall + 2]]), { width: forkWide(line), stripes: paintOf(k).stripes }, q === j]);
    }
    const draw = ({ share }) => { if (b.drawn !== key) return; ctx.clearRect(0, 0, 104, tall); lines.forEach(([s, look, own]) => ribbon(ctx, s, look, own ? share : 1)); };
    if (!grow) return draw({ share: 1 });
    // A new helper: its line grows out of the line above, and the badge lands on its end.
    const time = clock(draw), at = 'translate(-50%, -50%)';
    time.set({ share: 0 }); time.go('share', 1, 420, { ease: HAND, wait: 220 });
    b.row.querySelector('.mark').animate([{ opacity: 0, transform: `${at} scale(.6)` }, { opacity: 1, transform: `${at} scale(1.18)`, offset: 0.55 }, { opacity: 1, transform: at }], { duration: 320, delay: 540, easing: CSS.out, fill: 'backwards' });
  }

  const visit = (i, key) => { looking = i; settle(key ? 'still' : 'move'); };
  const again = () => settle('still');
  dark.addEventListener('change', again);
  const fitIn = () => { const w = root.clientWidth, tall = innerWidth < 860 ? 0 : root.clientHeight, first = !W; if (w === W && tall === H) return; W = w; H = tall; settle(first ? begin : 'still'); };
  const size = new ResizeObserver(fitIn);
  size.observe(root);

  return {
    el: root,
    update(next, agents, at, how = 'move') { agent = next; helpers = agents.filter((k) => k.parent === next.id && isLive(k)); now = at; W ? settle(how) : fitIn(); },
    tick(at) { now = at; const b = model && bands.get(model.open === 'solo' || model.open === 'end' ? model.open : `s${model.open}`); if (b?.open) { fillHead(bands.get('head')); b.open.words.fill(words(model), b.open.small); } },
    close() { size.disconnect(); dark.removeEventListener('change', again); root.remove(); },
  };
}
