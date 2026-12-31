// Time. Every curve here is the same as in view.css, so what the canvas does and what the page does move together.
const quiet = matchMedia('(prefers-reduced-motion: reduce)');
export const calm = () => quiet.matches;

const curve = (x1, y1, x2, y2) => (t) => {
  if (t <= 0 || t >= 1) return Math.min(1, Math.max(0, t));
  let lo = 0, hi = 1, u = t;
  for (let i = 0; i < 18; i++) { (3 * u * (1 - u) ** 2 * x1 + 3 * u * u * (1 - u) * x2 + u ** 3 < t) ? lo = u : hi = u; u = (lo + hi) / 2; }
  return 3 * u * (1 - u) ** 2 * y1 + 3 * u * u * (1 - u) * y2 + u ** 3;
};
export const OUT = curve(0.23, 1, 0.32, 1), DOOR = curve(0.77, 0, 0.175, 1), HAND = curve(0.5, 0, 0.12, 1), EVEN = (t) => t;
export const CSS = { out: 'cubic-bezier(0.23, 1, 0.32, 1)', door: 'cubic-bezier(0.77, 0, 0.175, 1)' };

// One clock for one canvas. Each named value moves from wherever it is now, so a new target never jumps.
// Asking again for the place it is already going to changes nothing: the page asks at every update.
export function clock(draw) {
  const values = {}, moves = {};
  let on = false;
  const frame = (t) => {
    let busy = false;
    for (const [name, m] of Object.entries(moves)) {
      m.start ??= t + m.wait;
      const share = Math.min(1, Math.max(0, (t - m.start) / m.ms));
      values[name] = share < 1 ? m.from + (m.to - m.from) * m.ease(share) : m.to; // exactly there at the end
      if (share < 1) busy = true; else { delete moves[name]; m.done(true); }
    }
    draw(values);
    (on = busy || Object.keys(moves).length > 0) && requestAnimationFrame(frame);
  };
  const wake = () => { if (!on) { on = true; requestAnimationFrame(frame); } };
  return {
    values,
    set(now) { for (const [name, v] of Object.entries(now)) { moves[name]?.done(false); delete moves[name]; values[name] = v; } if (!on) draw(values); },
    go(name, to, ms, { ease = OUT, wait = 0 } = {}) {
      if (moves[name]?.to === to) return moves[name].end;
      if (!moves[name] && values[name] === to) return Promise.resolve(true);
      moves[name]?.done(false);
      let done;
      const end = new Promise((ok) => { done = ok; });
      moves[name] = { from: values[name] ?? to, to, ms, ease, wait, done, end };
      wake();
      return end;
    },
  };
}

// Blocks that a change moves slide to their new place, from where they are on the screen now. The slide is added to what
// a block does itself, so one that is still coming in goes on with that.
const slides = new WeakMap();
export function follow(blocks, still, change) {
  const seen = (e) => e.isConnected && e.getClientRects().length > 0, was = still || calm() ? [] : blocks.filter(seen).map((e) => [e, e.getBoundingClientRect()]);
  change();
  for (const [e, before] of was) {
    if (!seen(e)) continue;
    slides.get(e)?.cancel();
    const after = e.getBoundingClientRect(), x = before.left - after.left, y = before.top - after.top;
    if (Math.hypot(x, y) > 0.5) slides.set(e, e.animate([{ transform: `translate(${x}px, ${y}px)` }, { transform: 'none' }], { duration: 280, easing: CSS.out, composite: 'add' }));
  }
}
// The rows of a list do the same. They make room first, then a new row drops in.
export function glide(list, still, change) {
  const had = new Set(list.children);
  follow([...had], still, change);
  if (still || calm() || !had.size) return;
  for (const e of list.children) if (!had.has(e)) e.animate([{ opacity: 0, transform: 'translateY(-12px)' }, { opacity: 1, transform: 'none' }], { duration: 240, delay: 80, easing: CSS.out, fill: 'backwards' });
}

// A finished figure breaks into its own pieces. They fly out from its middle, turn, fall and are gone in about a second.
// Three rings, one per stripe, run ahead of them and are gone in half that time.
export function burst(canvas, ctx, pieces, { x, y, reach, stripes, ms = 900 }) {
  const parts = pieces.map((p) => {
    const away = p.dir ?? Math.atan2(p.y - y, p.x - x) + (Math.random() - 0.5) * 0.7, push = 0.55 + Math.random() * 0.95;
    return { ...p, vx: Math.cos(away) * reach * push, vy: Math.sin(away) * reach * push - reach * 0.45, spin: (Math.random() - 0.5) * 10, fall: 0.9 + Math.random() * 0.6 };
  });
  let begun;
  const frame = (t) => {
    begun ??= t;
    const s = Math.min(1, (t - begun) / ms), out = OUT(Math.min(1, s * 1.15));
    ctx.clearRect(0, 0, canvas.clientWidth, canvas.clientHeight);
    stripes.forEach((c, i) => {
      const k = Math.min(1, Math.max(0, (t - begun - i * 45) / 480)), wide = reach * 0.17 * (1 - k) ** 1.4;
      if (k <= 0 || wide < 0.7) return;
      ctx.beginPath(); ctx.arc(x, y, reach * (0.18 + 1.3 * OUT(k)), 0, Math.PI * 2);
      ctx.lineWidth = wide; ctx.strokeStyle = c; ctx.stroke();
    });
    for (const p of parts) {
      const fade = Math.min(1, (1 - s) / 0.3), size = 1 - 0.35 * s;
      ctx.save(); ctx.globalAlpha = fade;
      ctx.translate(p.x + p.vx * out, p.y + p.vy * out + reach * p.fall * s * s); ctx.rotate(p.angle + p.spin * out); ctx.scale(size, size);
      stripes.forEach((c, i) => { ctx.fillStyle = c; ctx.fillRect(-p.long / 2, p.wide / 6 - (p.flip ? 2 - i : i) * p.wide / 3, p.long, p.wide / 3 + 0.5); });
      ctx.restore();
    }
    s < 1 && canvas.isConnected ? requestAnimationFrame(frame) : canvas.remove();
  };
  requestAnimationFrame(frame);
}
