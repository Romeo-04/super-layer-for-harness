#!/usr/bin/env node
// Agent view: one page that shows every Claude Code agent on this computer, its plan and what it does now.
//   node agent-view.mjs [--open] [--background] [--port 4517] [--home <a Claude Code folder>] [--idle <minutes without a page>]
// It reads the files that Claude Code already writes. It changes nothing and sends nothing out.
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { pathToFileURL } from 'node:url';
import { watcher } from './read/agents.mjs';

const PAGE = ['view.css', 'app.js', 'board.js', 'demo.js', 'harness.js', 'lanes.js', 'line.js', 'map.js', 'motion.js', 'nobody.js', 'paint.js', 'parts.js', 'plan.js', 'side.js', 'time.js', 'words.js'];
const TYPE = { html: 'text/html', css: 'text/css', js: 'text/javascript' };
const HEADERS = {
  'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer', 'X-Agent-View': '1',
  'Content-Security-Policy': "default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; img-src data:; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
};

// read() gives the state of all agents. It is called only while a page is open.
export function viewServer({ read, every = 1000 }) {
  const pages = new Map(); // each open page, with what it was sent last
  let state = null, timer = 0, reading = false;

  // A page gets only the agents that changed, and the order of all of them.
  function send(res, had) {
    const news = state.rows.filter(([id, text]) => had.get(id) !== text), ids = state.rows.map(([id]) => id), order = `${ids} ${state.part}`;
    if (!news.length && had.order === order) return;
    had.clear(); for (const [id, text] of state.rows) had.set(id, text); had.order = order;
    res.write(`data: {"at":${state.at},"part":${state.part},"ids":${JSON.stringify(ids)},"agents":[${news.map(([, text]) => text)}]}\n\n`);
  }
  async function round() {
    timer = 0; if (reading) return;
    reading = true;
    const part = !state; // the first answer holds only the agents that are open now, because that is quick
    try { const { at, agents } = await read(part ? 'live' : undefined); state = { at, part, rows: agents.map((a) => [a.id, JSON.stringify(a)]) }; } catch (e) { console.error(`Could not read the agents: ${e.message}`); }
    reading = false;
    if (!pages.size) { state = null; return; }
    if (state) for (const [res, had] of pages) send(res, had);
    timer = setTimeout(round, part && state ? 0 : every); // the full answer follows at once
  }
  function leave(res) { pages.delete(res); if (pages.size) return; clearTimeout(timer); timer = 0; if (!reading) state = null; }
  const beat = setInterval(() => { for (const [res] of pages) res.write(': still here\n\n'); }, 15e3).unref();

  const server = createServer((req, res) => {
    const reply = (status, text, type = 'text/plain') => res.writeHead(status, { ...HEADERS, 'Content-Type': `${type}; charset=utf-8` }).end(text);
    const { port } = server.address(), [pathname] = req.url.split('?');
    // Another web site could point its own name at this computer. It then still sends that name.
    if (![`127.0.0.1:${port}`, `localhost:${port}`].includes(req.headers.host)) return reply(403, 'This page answers only on this computer.');
    if (req.method !== 'GET') return reply(405, 'This page is read-only.');
    if (pathname === '/events') {
      if (!['same-origin', 'none', undefined].includes(req.headers['sec-fetch-site'])) return reply(403, 'Only this page can read the agents.');
      res.writeHead(200, { ...HEADERS, 'Content-Type': 'text/event-stream; charset=utf-8' }).write('retry: 2000\n\n');
      const had = new Map(); pages.set(res, had); res.on('close', () => leave(res));
      if (state) send(res, had);
      if (!timer) round();
      return;
    }
    const name = pathname === '/' ? 'index.html' : pathname.slice(1);
    if (name !== 'index.html' && !PAGE.includes(name)) return reply(404, 'There is no such page.');
    readFile(new URL(`./view/${name}`, import.meta.url)).then((body) => reply(200, body, TYPE[name.split('.').pop()]), () => reply(404, 'This file is missing from the kit.'));
  });
  server.on('close', () => { clearTimeout(timer); clearInterval(beat); });
  return server;
}

// ---- Started from a terminal -----------------------------------------------------------------------
if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const has = (name) => process.argv.includes(`--${name}`), given = (name) => { const i = process.argv.indexOf(`--${name}`); return i > 0 ? process.argv[i + 1] : undefined; };
  const port = Number(given('port') ?? 4517), home = given('home'), idle = Number(given('idle') ?? 0) * 60e3, url = `http://127.0.0.1:${port}/`;
  const wrong = !(Number.isInteger(port) && port > 0 && port < 65536) ? '--port needs a number from 1 to 65535.' : Number.isNaN(idle) ? '--idle needs a number of minutes.' : home && !existsSync(home) ? `There is no folder ${home}.` : '';
  const show = () => { if (!has('open')) return; const [cmd, ...args] = { win32: ['cmd', '/c', 'start', '', url], darwin: ['open', url] }[process.platform] ?? ['xdg-open', url]; spawn(cmd, args, { stdio: 'ignore', detached: true, windowsHide: true }).on('error', () => {}).unref(); };
  const say = (text, code = 0) => { console.log(text); process.exitCode = code; }, runs = (more) => { say(`Agent view: ${url}  (made-up agents: ${url}?demo)\n${more}`); show(); };
  // Who answers on this port: this view, another program, or nobody.
  const who = () => fetch(url, { signal: AbortSignal.timeout(2000) }).then((r) => (r.headers.has('X-Agent-View') ? 'view' : 'other'), (e) => (e.name === 'TimeoutError' ? 'other' : null));
  const taken = (by) => (by === 'view' ? runs('It already runs.') : say(`Another program uses port ${port}. Try: node agent-view.mjs --port ${port + 1}`, 1));

  if (wrong) say(wrong, 1);
  else if (has('background')) {
    // A chat ends the programs that it started, and a terminal has to stay open. So a second process serves the page.
    const by = await who(), minutes = given('idle') ?? '10'; if (by) taken(by); else {
      const args = process.argv.slice(2).filter((a) => a !== '--background' && a !== '--open'); let ended = false;
      spawn(process.execPath, [process.argv[1], ...args, '--idle', minutes], { detached: true, stdio: 'ignore', windowsHide: true }).on('exit', () => { ended = true; }).unref();
      while (!ended && await who() !== 'view') await new Promise((r) => setTimeout(r, 100));
      if (ended) say('The agent view did not start. Run it without --background to see why.', 1); else runs(`It ends by itself ${minutes} minutes after its last page is closed.`);
    }
  } else {
    const server = viewServer({ read: watcher({ from: home ? [home] : undefined }) }); let last = Date.now();
    server.on('error', async (e) => { if (e.code !== 'EADDRINUSE') throw e; taken(await who()); });
    server.listen(port, '127.0.0.1', () => {
      runs('Stop it with Ctrl+C.');
      if (idle) setInterval(() => server.getConnections((_, n) => { if (n) last = Date.now(); else if (Date.now() - last > idle) process.exit(); }), Math.max(100, idle / 10));
    });
  }
}
