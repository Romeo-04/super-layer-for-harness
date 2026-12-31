// The painted line. Every number is one ribbon of three stripes, written the way a sign painter would.

// A stroke is a list of corners [x, y, radius] in a box 80 wide and 119 tall. The ribbon is 21 wide,
// so a radius under 11 would fold it over itself. The line arrives along the ground (y 119) from the left.
export const RIBBON = 21, TALL = 119, WIDE = 80;
const L = [-40, 119];
// strokes: drawn in order. flip: the stripes change sides. head: the stroke whose end carries the badge.
export const GLYPHS = {
  0: { strokes: [[L, [78, 119, 39], [78, 0, 39], [0, 0, 39], [0, 119, 39], [39.1, 119]]] },
  1: { strokes: [[L, [50, 119, 24], [50, -27, 12], [10, 31]]] },
  2: { strokes: [[L, [80, 119]], [[-16, 119], [8, 119, 26], [76, 48, 28], [76, 0, 35], [4, 0, 35], [4, 37]]] },
  3: { strokes: [[L, [77, 119, 30], [77, 59, 29], [28, 59]], [[28, 59], [72, 59, 29], [72, 0, 29], [2, 0]]] },
  4: { strokes: [[L, [60, 119, 24], [60, -28, 12], [-10, 82, 12], [90, 82]]] },
  5: { strokes: [[L, [77, 119, 36], [77, 47, 36], [6, 47, 12], [6, 0, 12], [74, 0]]] },
  6: { strokes: [[L, [76, 119, 36], [76, 47, 36], [3, 47, 36], [3, 119, 36], [39.6, 119]], { flip: true, path: [[3, 84], [3, 0, 60], [66, 0]] }] },
  7: { strokes: [[L, [26, 119, 30], [88, 0, 12], [0, 0]]] },
  8: { strokes: [[L, [73, 119, 34], [73, 70, 20], [11, 42, 20], [11, 0, 28], [67, 0, 28], [67, 42, 20], [5, 70, 20], [5, 119, 34], [39.1, 119]]] },
  9: { strokes: [[L, [75, 119, 50], [75, 0, 36], [3, 0, 36], [3, 73, 36], [75, 73, 36], [75, 36]]] },
  '?': { head: 0, strokes: [[L, [39, 119]], [[39, 88], [39, 61, 20], [75, 42, 14], [75, 0, 33], [5, 0, 33], [5, 37]]] },
  '!': { head: 0, strokes: [[L, [39, 119]], [[39, 84], [39, 0]]] },
  tick: { strokes: [[[-8, 70], [26, 128, 13], [92, 6]]] },
  coil: { strokes: [[L, [84, 119, 45], [84, 29, 45], [6, 29, 33], [6, 95, 33], [60, 95, 21], [60, 53, 19.5], [29.5, 53, 11], [29.5, 68]]] },
  loop: { strokes: [[L, [71, 119, 32], [71, 55, 32], [7, 55, 32], [7, 119, 32], [100, 119]]] },
};

// Corners become runs: straight parts and arcs, one after the other. A run knows how far along the line it begins.
export function trace(corners) {
  const runs = [];
  let length = 0;
  const add = (run) => { if (run.len > 1e-6) { runs.push({ ...run, from: length }); length += run.len; } };
  const line = (x, y, x1, y1) => { const len = Math.hypot(x1 - x, y1 - y); add({ len, x, y, tx: (x1 - x) / len, ty: (y1 - y) / len }); };
  let [px, py] = corners[0];
  for (let i = 1; i < corners.length; i++) {
    const [cx, cy, r] = corners[i], next = corners[i + 1];
    if (!next || !r) { line(px, py, cx, cy); [px, py] = [cx, cy]; continue; }
    const la = Math.hypot(cx - px, cy - py) || 1, lb = Math.hypot(next[0] - cx, next[1] - cy) || 1;
    const ax = (cx - px) / la, ay = (cy - py) / la, bx = (next[0] - cx) / lb, by = (next[1] - cy) / lb;
    const turn = Math.atan2(ax * by - ay * bx, ax * bx + ay * by), cut = r * Math.tan(Math.abs(turn) / 2), side = Math.sign(turn);
    const sx = cx - ax * cut, sy = cy - ay * cut;
    line(px, py, sx, sy);
    add({ len: r * Math.abs(turn), r, side, x: sx - ay * r * side, y: sy + ax * r * side, start: Math.atan2(ay, ax) }); // x, y: the middle of the arc
    [px, py] = [cx + bx * cut, cy + by * cut];
  }
  return { runs, length };
}

// The point a distance along the line. nx, ny point to the right-hand side of the direction of travel.
export function pointAt({ runs, length }, along) {
  const d = Math.min(length, Math.max(0, along)), run = runs.findLast((r) => d >= r.from), e = d - run.from;
  if (!run.r) return { x: run.x + run.tx * e, y: run.y + run.ty * e, nx: -run.ty, ny: run.tx };
  const a = run.start + run.side * e / run.r, tx = Math.cos(a), ty = Math.sin(a);
  return { x: run.x + ty * run.r * run.side, y: run.y - tx * run.r * run.side, nx: -ty, ny: tx };
}

const ADVANCE = 86, AFTER_ONE = 62; // from one figure of a number to the next, in glyph units
const parts = (figure) => { let dx = 0; return (GLYPHS[figure] ? [figure] : [...figure]).map((name) => { const at = dx; dx += name === '1' ? AFTER_ONE : ADVANCE; return { name, dx: at }; }); };
const REACH = { 4: 90, tick: 92 }; // two figures end outside the box
export const widthOf = (figure) => { const last = parts(figure).at(-1); return last.dx + (REACH[last.name] ?? WIDE); };

// Put a mark or a whole number on the wall: scale it, move it, and let its line come from somewhere else if asked.
// Each stroke gets a start: the moment the stroke before it passes closest to where it begins.
export function place(figure, { x = 0, y = 0, scale = 1, from, step = 4 }) {
  let head;
  const strokes = parts(figure).map(({ name, dx }) => {
    const g = GLYPHS[name], own = [];
    g.strokes.forEach((s, i) => {
      const at = (s.path ?? s).map(([cx, cy, r]) => [x + (cx + dx) * scale, y + cy * scale, (r ?? 0) * scale]);
      own.push(stroke(i === 0 && from ? [...from, ...at.slice(1)] : at, step, own.at(-1), !!s.flip));
    });
    head = own[g.head ?? own.length - 1];
    return own;
  }).reverse().flat(); // the first figure of a number goes over the line of the next one
  return { strokes, head, width: RIBBON * scale };
}

export function stroke(corners, step = 4, before, flip = false) {
  const line = trace(corners), count = Math.max(1, Math.round(line.length / step));
  const points = Array.from({ length: count + 1 }, (_, i) => pointAt(line, line.length * i / count)), first = points[0];
  let start = 0;
  if (before) {
    const near = before.points.reduce((best, p, i) => { const d = Math.hypot(p.x - first.x, p.y - first.y); return d < best.d ? { d, i } : best; }, { d: Infinity, i: 0 }).i;
    start = before.start + before.length * near / (before.points.length - 1);
  }
  return { ...line, points, step: line.length / count, start, flip };
}

// How wide a line is at each of its points: full in its runs, [from, to] in x, and thin between them. In a climb the change
// takes longer. An edge that moves out faster than the line goes on would run backwards there, and leave a notch.
const THIN = 0.28; // as a share of the full width
export function swell(points, runs, width) {
  const soft = 8 + 0.3 * width, way = []; // way: the x of each point, with less room for the steep parts
  points.forEach((p, i) => way.push(i ? way[i - 1] + (p.x - points[i - 1].x) * (1 - 0.75 * Math.abs(p.nx)) : p.x));
  const at = (x) => { const i = points.findIndex((p) => p.x >= x), a = points[i - 1], b = points[i]; return i < 0 ? way.at(-1) + x - points.at(-1).x : i ? way[i - 1] + (way[i] - way[i - 1]) * (x - a.x) / (b.x - a.x) : way[0] + x - b.x; };
  const parts = runs.map(([from, to]) => [at(from), at(to)]);
  return way.map((x) => {
    const near = Math.max(0, 1 - parts.reduce((least, [a, b]) => Math.min(least, Math.max(a - x, x - b, 0)), Infinity) / soft);
    return width * (THIN + (1 - THIN) * near * near * (3 - 2 * near));
  });
}

// How much of each stroke is on the wall when `share` of the whole writing is done.
export function reach(strokes, share) {
  if (share >= 1) return strokes.map(() => 1);
  const whole = Math.max(...strokes.map((s) => s.start + s.length));
  return strokes.map((s) => Math.min(1, Math.max(0, (share * whole - s.start) / s.length)));
}
export const tip = (s, share) => pointAt(s, s.length * share);

// The way from one distance to another, moved sideways. Arcs stay true arcs, so an edge is smooth at any size.
export function way(ctx, { runs }, from, to, off = 0) {
  ctx.beginPath();
  let first = true;
  for (const r of runs) {
    const a = Math.max(from, r.from) - r.from, b = Math.min(to, r.from + r.len) - r.from;
    if (b <= a) continue;
    if (r.r) {
      const turn = (e) => r.start + r.side * (e / r.r - Math.PI / 2);
      ctx.arc(r.x, r.y, Math.max(0.01, r.r - off * r.side), turn(a), turn(b), r.side < 0);
    } else {
      const x = r.x - r.ty * off, y = r.y + r.tx * off;
      if (first) ctx.moveTo(x + r.tx * a, y + r.ty * a);
      ctx.lineTo(x + r.tx * b, y + r.ty * b);
    }
    first = false;
  }
}

// A piece begins on the end of the piece before it. The lap is long enough for the inside of a tight bend, where the line
// is much shorter than in its middle. Without it the wall shines through the joint.
const LAP = 0.2;

// One piece of the ribbon. At a crossing the wall colour goes down first, a little wider, so it looks like a bridge.
function piece(ctx, line, from, to, { width, stripes }, wall, last) {
  const third = width / 3, side = line.flip ? -third : third;
  const lay = (off, wide, colour, a = from, b = to) => { way(ctx, line, a, b, off); ctx.lineWidth = wide; ctx.strokeStyle = colour; ctx.stroke(); };
  if (wall) lay(0, width + Math.max(2, width * 0.13), wall, from ? from + width * LAP : 1, last ? to - 1 : to); // at the ends of the line it would show as a thin seam
  lay(0, third + 1.5, stripes[1]);
  lay(side, third, stripes[0]);
  lay(-side, third, stripes[2]);
}

// Does this piece run over something that is already on the wall: an earlier stroke, or an earlier part of its own?
function crosses(line, from, to, width, under) {
  const { points, step } = line, near = (width * 0.98) ** 2, a = Math.floor(from / step), b = Math.min(points.length - 1, Math.ceil(to / step)), jump = Math.max(1, Math.round(width * 0.25 / step));
  const hits = (list, end) => { for (let j = 0; j < end; j += jump) for (let i = a; i <= b; i += jump) if ((list[j].x - points[i].x) ** 2 + (list[j].y - points[i].y) ** 2 < near) return true; return false; };
  return hits(points, a - Math.round(width * 2 / step)) || under.some((s) => hits(s.points, s.points.length));
}

// Draws the ribbon from its start to a share of its length (0 to 1). It goes down in pieces shorter than any
// loop, so a later part always crosses over an earlier one.
const known = new WeakMap(); // which pieces of a line are crossings; that stays the same while it is written
export function ribbon(ctx, line, look, share = 1, under = []) {
  const end = line.length * share, size = look.width * 2.2;
  if (!known.has(line)) known.set(line, []);
  const over = known.get(line);
  for (let i = 0; i * size < end; i++) {
    if (look.wall) over[i] ??= crosses(line, i * size, Math.min(line.length, (i + 1) * size), look.width, under);
    piece(ctx, line, Math.max(0, i * size - look.width * LAP), Math.min(end, (i + 1) * size), look, over[i] && look.wall, (i + 1) * size >= end);
  }
}

// A whole figure: every stroke in order, each with its own share.
export function write(ctx, { strokes, width }, { stripes, wall }, shares = strokes.map(() => 1)) {
  strokes.forEach((s, i) => shares[i] > 0 && ribbon(ctx, s, { width, stripes, wall }, shares[i], strokes.slice(0, i)));
}

const pixels = () => Math.min(3, globalThis.devicePixelRatio || 1);
// A canvas sized for sharp lines on this screen.
export function fit(canvas, w, h) {
  const d = pixels();
  canvas.width = Math.round(w * d); canvas.height = Math.round(h * d);
  canvas.style.width = `${w}px`; canvas.style.height = `${h}px`;
  const ctx = canvas.getContext('2d');
  ctx.setTransform(d, 0, 0, d, 0, 0); ctx.lineCap = 'butt'; ctx.lineJoin = 'round';
  return ctx;
}
// Does it still have that size and the pixels of this screen? A zoom changes them, and so does another screen.
export const fits = (canvas, w, h) => canvas.style.width === `${w}px` && canvas.style.height === `${h}px` && canvas.width === Math.round(w * pixels());
