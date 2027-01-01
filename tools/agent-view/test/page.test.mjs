// The page before the server has answered. No browser is open: a stand-in takes what the page gives it and draws nothing.
import assert from 'node:assert/strict';
import { test } from 'node:test';

test('a view chosen before the first agents arrive is marked, and the address keeps it', async () => {
  const made = []; let address = '';
  const element = () => { const e = { style: { setProperty() {} }, setAttribute(name, value) { e[name] = value; }, append(...kids) { e.words = kids.join(''); }, replaceChildren() {} }; made.push(e); return e; };
  Object.assign(globalThis, {
    document: { createElement: element, querySelector: element, body: { classList: { toggle() {} } } }, location: { search: '', hash: '' }, history: { replaceState: (state, title, to) => { address = to; } },
    matchMedia: () => ({ matches: false }), devicePixelRatio: 1, addEventListener() {}, setInterval() {}, EventSource: class {},
  });
  await import('../view/app.js');
  const views = ['Plan', 'Map', 'Timeline'], tab = (name) => made.find((e) => e.words === name);
  for (const name of ['Map', 'Timeline', 'Plan', 'Map']) { tab(name).onclick({ detail: 1 }); assert.deepEqual(views.filter((v) => tab(v)['aria-pressed']), [name]); }
  assert.match(address, /view=map/);
});
