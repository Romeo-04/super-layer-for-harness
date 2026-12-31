// Small builders, icons and wording that every view shares.
export const h = (tag, props = {}, ...kids) => {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) if (v != null && v !== false) k.startsWith('on') || k === 'textContent' ? e[k] = v : k === 'style' ? Object.assign(e.style, v) : e.setAttribute(k, v === true ? '' : v);
  e.append(...kids.flat(9).filter((x) => x != null && x !== false && x !== '').map((x) => x.nodeType ? x : String(x)));
  return e;
};
export const dress = (e, vars) => { for (const [k, v] of Object.entries(vars)) e.style.setProperty(k, v); return e; };
const PATHS = {
  read: 'M2 3.5h4.5A1.5 1.5 0 0 1 8 5v8a1.5 1.5 0 0 0-1.5-1.5H2zM14 3.5H9.5A1.5 1.5 0 0 0 8 5v8a1.5 1.5 0 0 1 1.5-1.5H14z',
  change: 'M10.5 2.5l3 3L5.5 13.5l-3.5.5.5-3.5zM9 4l3 3', check: 'M6 2h4M7 2v4L3 13a1 1 0 0 0 1 1h8a1 1 0 0 0 1-1L9 6V2M5 10h6',
  run: 'M3 4l4 4-4 4M8.5 12.5H13', delegate: 'M4 2v7a2 2 0 0 0 2 2h7M10 8l3 3-3 3M4 5h5', guide: 'M3 13V4a2 2 0 0 1 2-2h8v9H5a2 2 0 0 0 0 4h8v-4',
  ask: 'M2.5 3h11v8H8l-3 3v-3H2.5z', tick: 'M3.5 8.5l3 3 6-7', think: 'M3.5 8h.01M8 8h.01M12.5 8h.01', stop: 'M8 3.5v5.5M8 12.5h.01', wait: 'M5.5 3.5v9M10.5 3.5v9', back: 'M13 8H3M7 4L3 8l4 4', more: 'M4 6l4 4 4-4', closed: 'M4.5 4.5h7v7h-7z',
  tools: 'M13.4 4.6a3.4 3.4 0 0 1-4.5 4.2L4.6 13.1A1.15 1.15 0 0 1 3 11.5l4.2-4.4a3.4 3.4 0 0 1 4.2-4.5L9.5 4.5l2 2z', files: 'M4 2h5l3 3v9H4zM9 2v3h3',
  servers: 'M6 2v3M10 2v3M4 5h8v2a4 4 0 0 1-8 0zM8 11v3', hooks: 'M10.5 5v5a3.5 3.5 0 0 1-7 0V8l2 2M10.5 5a1.4 1.4 0 1 0-.01 0',
};
const NS = 'http://www.w3.org/2000/svg';
export function icon(name, size = 16) {
  const s = document.createElementNS(NS, 'svg'), p = document.createElementNS(NS, 'path');
  for (const [k, v] of Object.entries({ width: size, height: size, viewBox: '0 0 16 16', fill: 'none', stroke: 'currentColor', 'stroke-width': 1.75, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true' })) s.setAttribute(k, v);
  p.setAttribute('d', PATHS[name] ?? PATHS.think); s.append(p);
  return s;
}

// Keep the nodes that stay, so motion, focus and selection survive an update. Items with the same key, such as two notes
// with the same words, are counted, so each keeps a node of its own.
export function sync(parent, items, keyOf, make, update) {
  const had = new Map([...parent.children].map((e) => [e.dataset.key, e])), count = new Map();
  let at = parent.firstElementChild;
  for (const item of items) {
    const name = String(keyOf(item)), n = count.get(name) ?? 0, key = n ? `${name} (${n})` : name, old = had.get(key), e = old ?? make(item);
    count.set(name, n + 1);
    if (!old) e.dataset.key = key;
    had.delete(key);
    update?.(e, item, !old);
    if (e === at) at = at.nextElementSibling; else if (old && parent.moveBefore) parent.moveBefore(e, at); else parent.insertBefore(e, at); // a node that is only moved keeps the focus
  }
  for (const e of had.values()) e.remove();
}
export const put = (e, text) => { if (e.textContent !== text) e.textContent = text; };

export const base = (p) => p.split(/[\\/]/).filter(Boolean).pop() ?? p;
export const short = (p, cwd) => { const a = p.replaceAll('\\', '/'), c = (cwd ?? '').replaceAll('\\', '/'); return c && a.toLowerCase().startsWith(c.toLowerCase() + '/') ? a.slice(c.length + 1) : a.split('/').slice(-2).join('/'); };
export const many = (n, one, more = `${one}s`) => `${n} ${n === 1 ? one : more}`;
export const span = (ms) => { const n = Math.max(0, Math.round(ms / 1000)); return n < 60 ? `${n} s` : n < 3600 ? `${Math.floor(n / 60)} min` : n < 86400 ? `${Math.floor(n / 3600)} h${n % 3600 < 60 ? '' : ` ${Math.floor(n % 3600 / 60)} min`}` : many(Math.floor(n / 86400), 'day'); };
// How long a step took. Two steps that were ticked off together say nothing about the second one.
export const took = (s) => s.startedAt && s.doneAt - s.startedAt >= 1000 ? span(s.doneAt - s.startedAt) : '';
export const brief = (s, n) => s.length > n ? `${s.slice(0, n).replace(/[\s,.;:]+\S*$/, '')}…` : s;
export const modelName = (m) => (m ?? '').replace(/^.*claude-/, '').replace(/-(\d+)(?:-(\d{1,2})(?!\d))?(?:\W.*)?$/, (_, a, b) => ` ${b ? `${a}.${b}` : a}`).replace(/^./, (c) => c.toUpperCase());

export const STATUS = { working: 'Working', needs: 'Needs your answer', idle: 'Idle', done: 'Finished', closed: 'Closed' };
export const isLive = (a) => a.status === 'working' || a.status === 'needs';
// The stretches in which an agent worked, as [from, to]. The last one goes on while it works.
export const runsOf = (a, now) => (a.spans?.length ? a.spans : [[a.started, a.last]]).map(([from, to], i, all) => [from, a.status === 'working' && i === all.length - 1 ? now : to]);
// The first answer of the server holds only the agents that are open, because that is quick. The full one follows. So the
// first one is enough for a page that shows nobody yet, if the agent that its address names is in it.
export const enough = (ids, chosen, shows) => !shows && ids.includes(chosen || ids[0]);
export const say = (e) => !e ? '' : e.target ? `${e.label} ${base(e.target)}` : e.label;
export const stepsOf = (a) => a.plan?.steps ?? [];
export const allDone = (a) => { const l = stepsOf(a); return l.length > 0 && l.every((s) => s.state === 'done'); };
// Where the agent stands: the step marked now or blocked, else the first one that is not done.
export function standing(a) {
  const l = stepsOf(a), marked = l.findIndex((s) => s.state === 'now' || s.state === 'blocked');
  return marked >= 0 ? marked : l.findIndex((s) => s.state !== 'done');
}
// What the agent wrote down: its log with the newest first, else the first list of a file without steps.
export const notesOf = ({ plan }) => plan?.log?.length ? { title: 'Notes', items: [...plan.log].reverse() } : { title: 'Notes', items: [], ...plan?.notes?.[0] };
export const finished = (n) => (n === 1 ? 'The only step is done' : `All ${n} steps done`);
// The figure the agent's line writes.
export function figure(a) {
  if (a.status === 'needs') return '?';
  if (allDone(a) || (a.status === 'done' && !stepsOf(a).length)) return 'tick';
  const i = standing(a);
  if (i >= 0) return stepsOf(a)[i].state === 'blocked' ? '!' : String(i + 1);
  return a.status === 'working' ? 'loop' : 'coil';
}
export function headline(a) {
  if (a.status === 'needs') return STATUS.needs;
  const n = stepsOf(a).length;
  if (a.status === 'done') return STATUS.done;
  if (n) return allDone(a) ? finished(n) : `Step ${standing(a) + 1} of ${n}`;
  return STATUS[a.status];
}
export const doing = (a) => a.status === 'needs' ? 'ask' : a.status === 'working' ? a.now?.kind ?? 'think' : a.status === 'done' || allDone(a) ? 'tick' : a.status === 'closed' ? 'closed' : 'wait';
