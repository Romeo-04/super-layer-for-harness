// How the view is started: in the background it answers, is found again, and ends by itself.
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import http from 'node:http';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { madeUpHome } from './made-up.mjs';

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const start = (...args) => new Promise((done) => { execFile(process.execPath, [fileURLToPath(new URL('../agent-view.mjs', import.meta.url)), ...args], { timeout: 15e3 }, (e, out) => done({ code: e?.code ?? 0, out })); });
const free = () => new Promise((done) => { const s = http.createServer().listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => done(port)); }); });
// Each question is a connection of its own, so none is left open.
const ask = (port, path = '/') => new Promise((done) => { http.get({ port, path, host: '127.0.0.1', agent: false }, (res) => { done(res); if (path === '/') res.resume(); }).on('error', () => done(null)); });

test('in the background it answers, is found again, and ends when no page is open any more', async (t) => {
  const made = madeUpHome([]), port = await free(), args = ['--background', '--port', port, '--home', made.home, '--idle', '0.01']; t.after(made.remove);
  const first = await start(...args); assert.equal(first.code, 0, first.out); assert.ok(first.out.includes(`http://127.0.0.1:${port}/`), first.out);
  const page = await ask(port, '/events'); assert.equal(page?.statusCode, 200);
  assert.match((await start(...args)).out, /already runs/);
  await wait(1200); assert.ok(await ask(port), 'a page is open, so it goes on');
  page.destroy(); await wait(1200); assert.equal(await ask(port), null);
});

test('a wrong option gets a sentence', async () => {
  const wrong = { '--port needs a number from 1 to 65535.': ['--port', 'abc'], '--idle needs a number of minutes.': ['--idle', 'soon'], 'There is no folder no/such/folder.': ['--home', 'no/such/folder', '--background'] };
  await Promise.all(Object.entries(wrong).map(async ([answer, args]) => assert.deepEqual(await start(...args), { code: 1, out: `${answer}\n` }, args[0])));
});

test('a port that another program uses is not taken for the view', async (t) => {
  const other = http.createServer((_, res) => res.end('hello')); await new Promise((r) => other.listen(0, '127.0.0.1', r)); t.after(() => other.close());
  const { code, out } = await start('--background', '--port', other.address().port);
  assert.deepEqual([code, /Another program uses port/.test(out)], [1, true], out);
});
