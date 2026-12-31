// What the server gives, to whom, and when it reads.
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import http from 'node:http';
import { test } from 'node:test';
import { viewServer } from '../agent-view.mjs';
import { enough } from '../view/parts.js';

async function served(t, read, every = 20) {
  const server = viewServer({ read, every }); await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const { port } = server.address(), open = []; t.after(() => { open.forEach((r) => r.destroy()); server.close(); });
  const get = (at, headers = {}, method = 'GET') => new Promise((ok, no) => { const r = http.request({ port, path: at, method, host: '127.0.0.1', headers: { Host: `127.0.0.1:${port}`, ...headers } }, (res) => { open.push(res); res.setEncoding('utf8'); if (at === '/events' && res.statusCode === 200) return ok(res); let text = ''; res.on('data', (d) => { text += d; }).on('end', () => ok({ status: res.statusCode, headers: res.headers, text })); }); r.on('error', no).end(); });
  const listen = async () => { const res = await get('/events'), got = []; let rest = ''; res.on('data', (d) => { const parts = (rest + d).split('\n\n'); rest = parts.pop(); for (const p of parts) if (p.startsWith('data: ')) got.push(JSON.parse(p.slice(6))); }); return { got, stop: () => res.destroy(), until: async (n) => { for (let i = 0; i < 100 && got.length < n; i++) await wait(10); return got; } }; };
  return { get, listen };
}
const wait = (ms) => new Promise((r) => setTimeout(r, ms)), nobody = async () => ({ at: 1, agents: [] });

test('the server answers this computer only, and only with its own files', { timeout: 5000 }, async (t) => {
  const { get } = await served(t, nobody), page = await get('/');
  assert.deepEqual([page.status, page.headers['cache-control'], page.headers['x-content-type-options']], [200, 'no-store', 'nosniff']);
  assert.match(page.headers['content-security-policy'], /default-src 'none'; script-src 'self'/);
  assert.equal((await get('/app.js')).headers['content-type'], 'text/javascript; charset=utf-8');
  for (const file of readdirSync(new URL('../view/', import.meta.url))) assert.equal((await get(`/${file}`)).status, 200, file);
  const refused = { 'another name': [403, '/', { Host: 'example.com' }], 'another name for the agents': [403, '/events', { Host: 'example.com' }], 'another site': [403, '/events', { 'Sec-Fetch-Site': 'cross-site' }], 'a file outside the page': [404, '/../agent-view.mjs'], 'an encoded one': [404, '/%2e%2e%2fagent-view.mjs'], 'an empty address': [404, '//'], 'an empty address from another name': [403, '//', { Host: 'example.com' }], 'a write': [405, '/', {}, 'POST'] };
  for (const [what, [status, ...ask]] of Object.entries(refused)) assert.equal((await get(...ask)).status, status, what);
});

test('a page gets every agent once, and then only what changed', async (t) => {
  let step = 1; const asked = [], read = async (only) => { asked.push(only); return { at: step, agents: [{ id: 'a', step }, ...(only ? [] : [{ id: 'b' }])] }; };
  const { listen } = await served(t, read), page = await listen(); await page.until(2); step = 2; await page.until(3); await wait(80);
  assert.deepEqual(page.got.map((m) => [m.part, m.ids, m.agents]), [[true, ['a'], [{ id: 'a', step: 1 }]], [false, ['a', 'b'], [{ id: 'b' }]], [false, ['a', 'b'], [{ id: 'a', step: 2 }]]]);
  const late = await listen(); await late.until(1); assert.deepEqual(late.got[0].agents, [{ id: 'a', step: 2 }, { id: 'b' }]);
});

test('a page uses the quick first answer only when the agent it wants is in it', () => {
  assert.ok(enough(['a', 'b'], 'b', false)); assert.ok(enough(['a'], '', false)); // the address names an agent that is open, or none
  assert.ok(!enough(['a'], 'closed', false)); assert.ok(!enough([], '', false)); // that agent may be in the full answer
  assert.ok(!enough(['a'], 'a', true)); // the view was started again: a page that shows agents keeps them until the full answer
});

test('nothing is read while no page is open, and a new page gets fresh agents', async (t) => {
  let n = 0; const { listen } = await served(t, async () => ({ at: ++n, agents: [{ id: 'a', n }] }));
  await wait(60); assert.equal(n, 0);
  const page = await listen(); await page.until(3); page.stop(); await wait(60);
  const still = n; await wait(80); assert.equal(n, still);
  const again = await listen(); await again.until(1); assert.ok(again.got[0].agents[0].n > still);
});

test('a page that closes during a reading ends the readings too', async (t) => {
  let n = 0; const { listen } = await served(t, async () => { n++; await wait(60); return { at: n, agents: [] }; });
  const page = await listen(); await wait(20); page.stop(); await wait(200); assert.equal(n, 1);
});

test('a reading that fails does not stop the view', async (t) => {
  let n = 0; t.mock.method(console, 'error', () => {});
  const { listen } = await served(t, async () => { if (++n < 3) throw new Error('busy'); return { at: n, agents: [{ id: 'a' }] }; });
  assert.deepEqual((await (await listen()).until(1))[0].ids, ['a']);
});

test('a reading that fails is not tried again without a pause, also when the quick first one fails', async (t) => {
  t.mock.method(console, 'error', () => {});
  await Promise.all(['the full one', 'both'].map(async (fails) => {
    let n = 0; const { listen } = await served(t, async (only) => { n++; if (!only || fails === 'both') throw new Error('busy'); return { at: 1, agents: [] }; }, 100);
    await listen(); await wait(350); assert.ok(n > 2 && n < 7, `${fails}: ${n} readings`);
  }));
});
