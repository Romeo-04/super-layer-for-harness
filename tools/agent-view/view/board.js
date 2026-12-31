// The writer. It owns the canvas in an open band: the line comes down from the steps above, runs along the ground and
// writes one figure. A round badge rides on its tip and shows what the agent is doing.
import { RIBBON, fit, fits, place, pointAt, reach, ribbon, stroke, tip, way, widthOf, write } from './line.js';
import { CSS, DOOR, HAND, EVEN, OUT, calm, clock } from './motion.js';
import { paintOf } from './paint.js';
import { figure as figureOf, h, icon } from './parts.js';

export const EDGE = 16; // the line's left edge, in every band
const FOOT = 28;        // space under the figure and to its right

// Where the badge rides: on the stroke that carries the head, or on the newest stroke until that one begins.
function nib({ strokes, head }, shares) {
  let i = strokes.indexOf(head);
  if (!shares[i]) i = strokes.reduce((best, s, j) => shares[j] > 0 && (best < 0 || s.start > strokes[best].start) ? j : best, -1);
  return i < 0 ? [strokes[0], 0] : [strokes[i], shares[i]];
}

// How big the figure can be. Its line is a whole number of thirds, so the stripes stay sharp in every row.
// beside: the words stand next to the figure. Otherwise they stand above it, and it may take most of the width.
export function scaleFor(figure, W, tall, beside) {
  const most = W < 560 ? 45 : W >= 1000 ? 102 : 72, two = widthOf(figure) > 120;
  const share = beside ? (two ? 0.5 : 0.4) : two ? 0.82 : 0.7;
  const line = RIBBON * Math.min((tall - 2 * FOOT) / 140, share * W / (widthOf(figure) + RIBBON));
  return Math.max(18, Math.min(most, Math.floor(line / 3) * 3)) / RIBBON;
}
export const leftOf = (figure, W, scale) => W - FOOT - (widthOf(figure) + RIBBON) * scale; // the figure's left side

// top: how low the words reach that stand above the figure.
function draught(figure, W, H, scale, top) {
  const line = RIBBON * scale, x = EDGE + line / 2, ground = H - FOOT - line / 2, r = 28 * scale;
  const down = [[x, -line], [x, ground, r]];
  if (figure === 'tick') {
    const end = [W - FOOT - line * 0.75, Math.max(H * 0.2, top + 12)], low = [Math.min(W * 0.62, end[0] - 60 * scale), ground + line * 0.12];
    const s = stroke([[x, -line], [x, Math.max(line, H * 0.62), 20 * scale], [...low, 13 * scale], end]);
    return { strokes: [s], head: s, width: line };
  }
  if (figure === 'loop') {
    // Loops, each smaller than the last: it is on its way, and nobody wrote down how far it has to go.
    // They keep clear of the line that comes down on the left, or a sliver of it would show inside the first loop.
    const corners = [...down], right = W - FOOT - 26, room = right - 14 * scale - (x + r), fits = (list) => room / list.reduce((n, q) => n + 2 * q * scale, 0);
    const sizes = [[44, 31, 20], [38, 22], [28]].find((list) => fits(list) > 0.76) ?? [20], size = Math.min(1, fits(sizes)) * scale;
    const gap = Math.max(0, room - sizes.reduce((n, q) => n + 2 * q * size, 0)) / sizes.length * 0.55;
    let at = right - 14 * scale;
    const loops = sizes.map((q) => q * size).reverse().map((q) => { const c = { q, right: at }; at -= 2 * q + gap; return c; }).reverse();
    for (const { q, right: to } of loops) corners.push([to, ground, q], [to, ground - 2 * q, q], [to - 2 * q, ground - 2 * q, q], [to - 2 * q, ground, q]);
    const s = stroke([...corners, [right, ground]]);
    return { strokes: [s], head: s, width: line };
  }
  return place(figure, { x: leftOf(figure, W, scale) + line / 2, y: ground - 119 * scale, scale, from: down });
}

// How long a figure's whole way is, with the pen lifted in between.
const whole = ({ strokes }) => Math.max(...strokes.map((s) => s.start + s.length));

// The round badge that rides on the tip of a line. Its icon shows what the agent does; its ring turns while an action runs.
export function badge() {
  const face = h('span', { class: 'face' }), el = h('span', { class: 'badge', 'aria-hidden': 'true' }, h('span', { class: 'ring' }), face);
  return {
    el,
    at(p) { el.style.transform = `translate(${p.x}px, ${p.y}px)`; },
    face(name, busy, still) {
      el.toggleAttribute('data-busy', !!busy);
      if (face.dataset.icon === name) return;
      face.dataset.icon = name;
      const old = [...face.children], fresh = icon(name, 24);
      face.append(fresh);
      if (!old.length || still || calm()) return old.forEach((e) => e.remove());
      fresh.animate([{ opacity: 0, transform: 'scale(.7)' }, { opacity: 1, transform: 'none' }], { duration: 160, easing: CSS.out });
      old.forEach((e) => { e.animate([{ opacity: 1 }, { opacity: 0, transform: 'scale(.8)' }], { duration: 110, fill: 'forwards' }).finished.then(() => e.remove(), () => e.remove()); });
    },
  };
}

// A short light that runs along a line: something new began. share: how far it came.
export function light(ctx, line, width, share) {
  const from = line.length * Math.max(0, share * 1.12 - 0.12), to = line.length * Math.min(1, share * 1.12);
  if (to - from < 2) return;
  way(ctx, line, from, to); ctx.lineWidth = width; ctx.strokeStyle = 'rgba(255,255,255,.55)'; ctx.stroke();
}

export function board() {
  const canvas = h('canvas', { class: 'line', 'aria-hidden': 'true' }), mark = badge();
  let ctx, W = 0, tall = 0, figure, look, forks = [], top = 0, picture, made = '', turn = 0;
  const time = clock(draw), v = time.values;
  Object.assign(v, { share: 0, H: 0, scale: 1, pulse: 1 });

  function draw() {
    if (!ctx || !figure) return;
    const key = `${figure} ${W} ${v.H.toFixed(1)} ${v.scale.toFixed(3)} ${top}`;
    if (key !== made) { picture = draught(figure, W, v.H, v.scale, top); made = key; }
    ctx.clearRect(0, 0, W, tall);
    // A helper's line leaves from behind this one.
    for (const f of forks) ribbon(ctx, stroke([[f.x, v.H - FOOT - picture.width], [f.x, v.H + 2]]), { width: f.width, stripes: f.stripes });
    const shares = reach(picture.strokes, v.share);
    write(ctx, picture, look, shares);
    if (v.pulse < 1) light(ctx, picture.head, picture.width, v.pulse);
    mark.at(tip(...nib(picture, shares)));
  }

  return {
    nodes: [canvas, mark.el],
    face: mark.face,
    size(w, max) { if (fits(canvas, w, max)) return; W = w; tall = max; ctx = fit(canvas, w, max); time.set({}); },
    // Show a figure. how: 'jump' puts it there, 'write' writes it after a wait, 'change' takes the old one back first.
    // The promise says whether a new figure was written to its end.
    async show(next, how = 'jump', wait = 0, ms = 780) {
      forks = next.forks ?? []; top = next.top ?? 0;
      const mine = ++turn, same = next.figure === figure && next.look.wall === look?.wall, move = (ms, ease) => { time.go('H', next.H, 520, { ease: DOOR }); time.go('scale', next.scale, ms, { ease }); };
      if (how === 'jump' || calm()) { ({ figure, look } = next); time.set({ share: 1, H: next.H, scale: next.scale, pulse: 1 }); return false; }
      if (same) { if (v.H !== next.H || v.scale !== next.scale) move(520, DOOR); else time.set({}); if (v.share < 1) time.go('share', 1, 700, { ease: HAND }); return false; }
      let begin = { share: 0, H: next.H, scale: next.scale };
      if (figure && how !== 'write') {
        move(200, EVEN);
        await time.go('share', 0.12, 200, { ease: EVEN }); if (mine !== turn) return false;
        begin = { share: v.share * whole(picture) / whole(draught(next.figure, W, v.H, v.scale, top)) }; // every figure begins with the same way down, so the badge stays where it is
      }
      ({ figure, look } = next);
      time.set({ ...begin, pulse: 1 });
      return time.go('share', 1, ms, { ease: HAND, wait });
    },
    pulse() { if (!calm() && v.share === 1) { v.pulse = 0; time.go('pulse', 1, 620, { ease: OUT }); } },
    // The figure as loose pieces, for the burst.
    pieces() {
      if (!picture) return null;
      const wide = picture.width, out = [], shares = reach(picture.strokes, v.share);
      picture.strokes.forEach((s, i) => { for (let d = 0; d < s.length * shares[i]; d += wide * 0.95) { const p = pointAt(s, d); out.push({ x: p.x, y: p.y, angle: Math.atan2(-p.nx, p.ny), long: wide * 0.9, wide, flip: s.flip }); } });
      const h0 = tip(picture.head, 0.75);
      return { list: out, x: h0.x, y: h0.y };
    },
    // Where the badge is, and how wide the line is.
    tip() { return picture && { ...tip(...nib(picture, reach(picture.strokes, v.share))), wide: picture.width }; },
  };
}

// An agent's figure on a small tile. When the figure changes, its line writes the new one, so the eye catches it in a list too.
export function tile(canvas, a, w, tall, still) {
  const fig = figureOf(a), paint = paintOf(a), look = a.status === 'needs' ? paint.ask : { stripes: paint.stripes, wall: a.status === 'closed' || a.status === 'done' ? paint.deep : paint.hot }, key = `${fig} ${look.wall}`;
  const same = canvas.dataset.drawn === key; if (same && fits(canvas, w, tall)) return;
  const first = same || !canvas.dataset.drawn; canvas.dataset.drawn = key; canvas.style.background = look.wall;
  const ctx = fit(canvas, w, tall), room = widthOf(fig) + 21, scale = Math.min((tall - 8) / 140, (w - 6) / room), x = (w - room * scale) / 2 + 10.5 * scale, y = (tall - 140 * scale) / 2 + 10.5 * scale;
  const picture = place(fig, { x, y, scale, step: 0.6 });
  if (first || still || calm()) return write(ctx, picture, look);
  const time = clock((v) => { if (canvas.dataset.drawn !== key) return; ctx.clearRect(0, 0, w, tall); write(ctx, picture, look, reach(picture.strokes, v.share)); });
  time.set({ share: 0 }); time.go('share', 1, 620, { ease: HAND });
}
