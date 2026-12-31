// The panel beside the plan: the code it changed last, the files, what it did (as stops on its own line) and its notes.
import { lineOf, paintOf } from './paint.js';
import { CSS, calm, follow, glide } from './motion.js';
import { base, dress, h, icon, many, notesOf, put, short, span, sync } from './parts.js';

const FILES = 7, STOPS = 12, NOTES = 6, LINES = 9;
const part = (name, kind) => { const el = h('section', { class: kind }, h('h2', {}, name)); return { el, add: (e) => (el.append(e), e) }; };
const folder = (path, cwd) => short(path, cwd).split('/').slice(0, -1).join('/');
const times = (n) => n === 1 ? 'once' : n === 2 ? 'twice' : `${n} times`;

export function side(host) {
  const change = part('Last change', 'change'), files = part('Files', 'files'), acts = part('What it did', 'acts'), notes = part('Notes', 'notes');
  const file = change.add(h('p', { class: 'file' }, h('strong'), h('span'))), code = change.add(h('div', { class: 'code' })), rest = change.add(h('p', { class: 'rest' }));
  const fileList = files.add(h('ul')), feed = acts.add(h('ol', { class: 'feed' })), noteList = notes.add(h('ul'));
  const nothing = h('section', { class: 'nothing' }, h('p', {}, 'No files and no actions so far.'));
  host.replaceChildren(nothing, change.el, files.el, acts.el, notes.el);
  host.hidden = true; // until an agent is there
  let agent, drawn = '';

  function showChange(a, still) {
    const t = a.touch; change.el.hidden = !t;
    const key = t ? `${a.id}${t.path}${t.t}` : ''; if (key === drawn) return; drawn = key;
    if (!t) return;
    const shown = t.lines.slice(0, LINES), more = t.more + t.lines.length - shown.length;
    // The indent that all lines of one place share takes room and says nothing.
    const placeOf = (i) => { const end = shown.indexOf('', i); return shown.slice(shown.lastIndexOf('', i) + 1, end < 0 ? undefined : end); };
    const dent = (i) => Math.min(99, ...placeOf(i).filter((x) => x.slice(1).trim()).map((x) => x.slice(1).match(/^\s*/)[0].length));
    put(file.firstChild, base(t.path)); put(file.lastChild, folder(t.path, a.cwd));
    // Each line begins with its sign. An empty one stands between two places in the file.
    code.replaceChildren(...shown.map((x, i) => !x ? h('div', { class: 'gap' }) : h('div', { class: x[0] === '-' ? 'out' : 'in' }, h('span', { class: 'sign', role: 'img', 'aria-label': x[0] === '-' ? 'removed' : 'added' }, x[0] === '-' ? '−' : '+'), h('code', {}, x.slice(1 + dent(i)) || ' '))));
    put(rest, t.hidden ? 'This file can hold secrets, so its text is not shown.' : more > 0 ? many(more, 'more line') : ''); rest.hidden = !rest.textContent;
    if (still || calm()) return;
    file.animate([{ opacity: 0, transform: 'translateY(6px)' }, { opacity: 1, transform: 'none' }], { duration: 200, easing: CSS.out });
    // The new code is painted on, line by line.
    [...code.children].forEach((e, i) => e.animate([{ clipPath: 'inset(0 100% 0 0)' }, { clipPath: 'inset(0 0 0 0)' }], { duration: 300, delay: Math.min(i, 6) * 45, easing: CSS.out, fill: 'backwards' }));
  }

  // The code can get longer or shorter. The lists below it slide along.
  const draw = (a, now, still) => follow([files.el, acts.el, notes.el], still, () => fill(a, now, still));
  function fill(a, now, still) {
    const p = paintOf(a); dress(host, { '--deep': p.deep, '--hot': p.hot, '--on-hot': p.ink, ...lineOf(p) });
    showChange(a, still);

    const list = a.files.slice(0, FILES), inUse = a.status === 'working' ? a.now?.target : null; files.el.hidden = !list.length;
    glide(fileList, still, () => sync(fileList, list, (f) => f.path, () => h('li', {}, h('span', { class: 'name' }), h('span', { class: 'size' }), h('span', { class: 'where' })), (e, f) => {
      const [name, size, where] = e.children;
      put(name, base(f.path)); put(where, [folder(f.path, a.cwd), f.edits ? `changed ${times(f.edits)}` : 'read'].filter(Boolean).join(', '));
      put(size, f.isNew ? 'new' : f.added == null && f.removed == null ? '' : `+${f.added ?? 0} −${f.removed ?? 0}`);
      e.toggleAttribute('data-changed', !!f.edits); e.toggleAttribute('data-now', f.path === inUse);
    }));

    const did = [...a.acts].reverse().slice(0, STOPS); acts.el.hidden = !did.length;
    glide(feed, still, () => sync(feed, did, (x) => x.id, () => h('li', {}, h('span', { class: 'stop' }), h('span', { class: 'did' }), h('span', { class: 'when' })), (e, x) => {
      const [stop, words, when] = e.children, state = x.ok === false ? 'failed' : !x.end ? 'running' : 'ok';
      if (e.dataset.state !== state) { e.dataset.state = state; stop.replaceChildren(icon(x.kind, 14)); }
      put(words, `${x.label}${x.target ? ` ${base(x.target)}` : ''}${state === 'failed' ? ', failed' : ''}`);
      put(when, x.end ? span(now - x.t) : 'now');
    }));

    const { title, items } = notesOf(a), said = items.slice(0, NOTES); notes.el.hidden = !said.length; put(notes.el.firstChild, title);
    glide(noteList, still, () => sync(noteList, said, (x) => x, (x) => h('li', {}, x)));
    nothing.hidden = [change, files, acts, notes].some((x) => !x.el.hidden);
  }
  return {
    get shows() { return agent?.id; },
    update(a, now, still) { host.hidden = false; still ||= a.id !== agent?.id; agent = a; draw(a, now, still); },
    tick(now) { if (agent) draw(agent, now, true); },
    close() { agent = null; drawn = ''; host.hidden = true; },
  };
}
