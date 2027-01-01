// Runs an installed Chrome, Edge or Chromium without a window, for the tools in this folder.
// Needs Node 22+. Installs nothing.
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

// The address of a page, or null when `a` is not a URL and not a file.
export const address = (a) => /^(https?|file):/.test(a) ? a : existsSync(a) ? pathToFileURL(resolve(a)).href : null;

export const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms));

// A new folder in the temporary folder. It also deletes the old ones of the same tool: Windows can hold the files of
// a closed browser for a while, so an earlier run could not always do that itself.
export function scratch(name) {
  const old = readdirSync(tmpdir()).filter((n) => n.startsWith(`${name}-`) && /^\w{6}$/.test(n.slice(name.length + 1)));
  for (const d of old.map((n) => join(tmpdir(), n))) {
    try { if (Date.now() - statSync(d).mtimeMs > 10 * 60e3) rmSync(d, { recursive: true, force: true }); } catch { /* still held: a later run gets it */ }
  }
  return mkdtempSync(join(tmpdir(), `${name}-`));
}

const withTimeout = (promise, ms, what) => {
  let timer;
  return Promise.race([promise, new Promise((_, no) => { timer = setTimeout(() => no(new Error(`${what} took over ${ms / 1000}s`)), ms); })])
    .finally(() => clearTimeout(timer));
};

// Starts the browser, gives `work` a function that opens a page, and stops the browser when `work` ends or fails.
export async function withBrowser(name, work) {
  if (typeof WebSocket === 'undefined') throw new Error('needs Node 22 or later');
  const program = [
    process.env.CHROME_PATH,
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser',
  ].find((p) => p && existsSync(p));
  if (!program) throw new Error('no Chrome, Edge or Chromium found; set CHROME_PATH');
  const profile = scratch(name);
  const browser = spawn(program, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`, '--no-first-run', '--hide-scrollbars', 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
  let cdp;
  try {
    cdp = await connect(browser);
    return await work((url, look) => openPage(cdp, url, look));
  } finally {
    const gone = new Promise((r) => browser.once('exit', r));
    // Closing through the protocol also stops the helper processes that lock the profile folder.
    if (cdp) await cdp.send('Browser.close').catch(() => browser.kill());
    else browser.kill();
    await Promise.race([gone, sleep(5000)]);
    // Windows keeps the profile's files locked for a moment after the browser exits.
    for (let tries = 20; ; tries--) {
      try { rmSync(profile, { recursive: true, force: true }); break; } catch {
        if (!tries) { console.error(`${name}: Windows still holds ${profile}. A later run will delete it.`); break; }
        await sleep(250);
      }
    }
  }
}

async function connect(browser) {
  const endpoint = await withTimeout(new Promise((ok, no) => {
    let log = '';
    browser.stderr.on('data', (d) => {
      log += d;
      const m = log.match(/DevTools listening on (ws:\S+)/);
      if (m) ok(m[1]);
    });
    browser.on('error', no);
    browser.on('exit', (code) => no(new Error(`the browser exited early (${code})`)));
  }), 20000, 'starting the browser');
  const ws = new WebSocket(endpoint);
  await new Promise((ok, no) => { ws.onopen = ok; ws.onerror = () => no(new Error('could not connect to the browser')); });
  let id = 0;
  const pending = new Map();
  const listeners = new Set();
  ws.onmessage = ({ data }) => {
    const m = JSON.parse(data);
    if (!m.id) return listeners.forEach((l) => l(m));
    const { ok, no } = pending.get(m.id);
    pending.delete(m.id);
    m.error ? no(new Error(m.error.message)) : ok(m.result);
  };
  const send = (method, params = {}, sessionId) => withTimeout(new Promise((ok, no) => {
    pending.set(++id, { ok, no });
    ws.send(JSON.stringify({ id, method, params, sessionId }));
  }), 30000, method);
  const once = (method, sessionId) => new Promise((ok) => {
    const l = (m) => { if (m.method === method && m.sessionId === sessionId) { listeners.delete(l); ok(m.params); } };
    listeners.add(l);
  });
  const on = (sessionId, fn) => listeners.add((m) => { if (m.sessionId === sessionId) fn(m); });
  return { send, once, on };
}

// Opens a page and waits until it is loaded. `motion` lets its animations run. `first` can prepare the page before it loads.
async function openPage({ send, once, on }, url, { width, height, motion = false, first }) {
  const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
  const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
  const page = (method, params) => send(method, params, sessionId);
  await page('Page.enable');
  // A page that fetches its data must be measured after the data arrives, not while it says "Loading".
  const open = new Set();
  let quietSince = Date.now();
  on(sessionId, ({ method, params }) => {
    if (method === 'Network.requestWillBeSent' && !['EventSource', 'WebSocket', 'Ping'].includes(params.type)) open.add(params.requestId);
    else if (method === 'Network.loadingFinished' || method === 'Network.loadingFailed') open.delete(params.requestId);
    else return;
    quietSince = Date.now();
  });
  await page('Network.enable');
  // A page whose script failed can look tidy because it is empty.
  const errors = [];
  on(sessionId, ({ method, params }) => { if (method === 'Runtime.exceptionThrown') errors.push((params.exceptionDetails.exception?.description ?? params.exceptionDetails.text).split('\n')[0].slice(0, 200)); });
  await page('Runtime.enable');
  await page('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: width <= 480 });
  // Entrance animations would otherwise be captured halfway through.
  await page('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: motion ? 'no-preference' : 'reduce' }] });
  await first?.(page);
  const loaded = once('Page.loadEventFired', sessionId);
  const nav = await page('Page.navigate', { url });
  if (nav.errorText) throw new Error(`${url}: ${nav.errorText}`);
  await withTimeout(loaded, 30000, `loading ${url}`);
  const evaluate = async (expression) => {
    const r = await page('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) throw new Error(`${url}: ${r.exceptionDetails.exception?.description ?? r.exceptionDetails.text}`);
    return r.result.value;
  };
  const status = await evaluate(`performance.getEntriesByType('navigation')[0]?.responseStatus ?? 0`);
  if (status >= 400) throw new Error(`${url} answered HTTP ${status}`);
  const loading = () => open.size > 0;
  const settle = async () => {
    for (const end = Date.now() + 15000; Date.now() < end;) {
      if (!loading() && Date.now() - quietSince > 600) return true;
      await sleep(100);
    }
    return false;
  };
  return { page, evaluate, settle, loading, errors, on: (fn) => on(sessionId, fn), close: () => send('Target.closeTarget', { targetId }) };
}
