#!/usr/bin/env node
// Screenshots pages at several widths, runs ui-probe.js on each, and compares the results across pages.
// Needs Node 22+ and an installed Chrome, Edge or Chromium. Installs nothing.
//
//   node ui-check.mjs <url or .html file>... [--widths 1400,390] [--out <dir>] [--json]
//
// Exit 0: no defects. Exit 1: defects found. Exit 2: the check itself could not run.
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const fail = (msg) => { console.error(`ui-check: ${msg}`); process.exit(2); };
const args = process.argv.slice(2);
const targets = [];
const opt = { widths: '1400,390', out: 'ui-check', json: false };
while (args.length) {
  const a = args.shift();
  if (a === '--json') opt.json = true;
  else if (a === '--widths' || a === '--out') opt[a.slice(2)] = args.shift() ?? fail(`${a} needs a value`);
  else if (a.startsWith('--')) fail(`unknown option ${a}`);
  else targets.push(/^(https?|file):/.test(a) ? a : existsSync(a) ? pathToFileURL(resolve(a)).href : fail(`not a URL or a file: ${a}`));
}
if (!targets.length) fail('give at least one URL or .html file');
const widths = opt.widths.split(',').map(Number);
if (!widths.every((w) => w >= 200)) fail(`bad --widths ${opt.widths}`);
if (typeof WebSocket === 'undefined') fail('needs Node 22 or later');

const browserPath = [
  process.env.CHROME_PATH,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser',
].find((p) => p && existsSync(p)) ?? fail('no Chrome, Edge or Chromium found; set CHROME_PATH');

const probe = readFileSync(join(dirname(fileURLToPath(import.meta.url)), 'ui-probe.js'), 'utf8');
// Windows can hold a closed browser's files for a while, so clear what earlier runs could not.
for (const d of readdirSync(tmpdir()).filter((n) => /^ui-check-\w{6}$/.test(n)).map((n) => join(tmpdir(), n))) {
  try { if (Date.now() - statSync(d).mtimeMs > 10 * 60e3) rmSync(d, { recursive: true, force: true }); } catch { /* still held: a later run gets it */ }
}
const profile = mkdtempSync(join(tmpdir(), 'ui-check-'));
const browser = spawn(browserPath, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`, '--no-first-run', '--hide-scrollbars', 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });

const withTimeout = (promise, ms, what) => {
  let timer;
  return Promise.race([promise, new Promise((_, no) => { timer = setTimeout(() => no(new Error(`${what} took over ${ms / 1000}s`)), ms); })])
    .finally(() => clearTimeout(timer));
};

async function connect() {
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

async function measure({ send, once, on }, url, width, index) {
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
  await page('Emulation.setDeviceMetricsOverride', { width, height: width <= 480 ? 844 : 900, deviceScaleFactor: 1, mobile: width <= 480 });
  // Entrance animations would otherwise be captured halfway through.
  await page('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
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
  const landed = await evaluate('location.href');
  if (new URL(landed).pathname !== new URL(url).pathname) throw new Error(`${url} redirected to ${landed}. Give the final address, or use ui-probe.js in a signed-in browser`);
  const settle = async () => {
    for (const end = Date.now() + 15000; Date.now() < end;) {
      if (!open.size && Date.now() - quietSince > 600) return true;
      await new Promise((ok) => setTimeout(ok, 100));
    }
    return false;
  };
  await settle();
  // Scroll through once so lazy images and reveal-on-scroll content exist before measuring.
  await evaluate(`(async () => {
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    await Promise.race([document.fonts.ready, wait(5000)]);
    for (let y = 0; y < Math.min(document.documentElement.scrollHeight, 20000); y += innerHeight) { scrollTo(0, y); await wait(60); }
    scrollTo(0, 0); await wait(400);
  })()`);
  const settled = await settle();
  const result = await evaluate(`(${probe.slice(probe.indexOf('() =>')).trim()})()`);
  if (errors.length) result.defects = { 'script-error': { count: errors.length, samples: errors.slice(0, 6) }, ...result.defects };
  const slug = `${index + 1}-${new URL(url).pathname.split('/').filter(Boolean).pop()?.replace(/\W+/g, '-') || 'home'}`;
  const save = async (name, params) => {
    const { data } = await page('Page.captureScreenshot', { format: 'png', ...params });
    const file = join(opt.out, name);
    writeFileSync(file, Buffer.from(data, 'base64'));
    return file;
  };
  const { cssContentSize } = await page('Page.getLayoutMetrics');
  const shots = [
    await save(`${slug}-${width}-first-view.png`, {}),
    await save(`${slug}-${width}-full.png`, { captureBeyondViewport: true, clip: { x: 0, y: 0, width, height: Math.min(cssContentSize.height, 12000), scale: 1 } }),
  ];
  await send('Target.closeTarget', { targetId });
  return { ...result, settled, requested: url, viewport: width, shots };
}

// Values that are almost equal are usually one token typed two ways.
function drift(pages) {
  const merged = {};
  for (const p of pages) for (const [group, values] of Object.entries(p.inventory)) {
    for (const [value, n] of Object.entries(values)) {
      const v = ((merged[group] ??= {})[value] ??= { count: 0, pages: new Set() });
      v.count += n;
      v.pages.add(p.requested);
    }
  }
  const findings = [];
  const near = (group, distance, limit, label) => {
    const v = Object.keys(merged[group] ?? {}).filter((k) => k !== 'full');
    for (let i = 0; i < v.length; i++) for (let j = i + 1; j < v.length; j++) {
      if (distance(v[i], v[j]) <= limit) findings.push(`near-duplicate ${label}: ${v[i]} (${merged[group][v[i]].count}x) and ${v[j]} (${merged[group][v[j]].count}x)`);
    }
  };
  const px = (a, b) => Math.abs(parseFloat(a) - parseFloat(b));
  const bytes = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const colour = (a, b) => Math.hypot(...bytes(a).map((v, i) => v - bytes(b)[i]));
  near('fontSizes', px, 1, 'text size');
  near('radii', px, 2, 'radius');
  near('textColors', colour, 12, 'text colour');
  near('surfaceColors', colour, 6, 'surface colour');
  const shapes = {};
  for (const [key, { count }] of Object.entries(merged.controls ?? {})) {
    const [kind, fill, shape] = key.split(' | ');
    (shapes[`${kind} (${fill})`] ??= []).push(`${shape} (${count}x)`);
  }
  for (const [name, list] of Object.entries(shapes)) if (list.length > 1) findings.push(`${name} has ${list.length} shapes: ${list.join(' / ')}`);
  const families = Object.keys(merged.fontFamilies ?? {});
  if (families.length > 3) findings.push(`${families.length} font families: ${families.join(', ')}`);
  return { findings, merged };
}

let code = 2;
let cdp;
try {
  mkdirSync(opt.out, { recursive: true });
  cdp = await connect();
  const jobs = targets.flatMap((url, i) => widths.map((w) => [url, w, i]));
  const pages = [];
  for (let i = 0; i < jobs.length; i += 3) pages.push(...await Promise.all(jobs.slice(i, i + 3).map((j) => measure(cdp, ...j))));
  // Compare pages at one width at a time: sizes that change by breakpoint are not drift.
  const consistency = Object.fromEntries(widths.map((w) => [w, drift(pages.filter((p) => p.viewport === w))]));
  const pageDefects = pages.reduce((n, p) => n + Object.values(p.defects).reduce((m, d) => m + d.count, 0), 0);
  const driftCount = Object.values(consistency).reduce((n, c) => n + c.findings.length, 0);
  const report = {
    total: pageDefects + driftCount, pageDefects, driftCount, pages,
    consistency: Object.fromEntries(Object.entries(consistency).map(([w, c]) => [w, c.findings])),
  };
  writeFileSync(join(opt.out, 'report.json'), JSON.stringify(report, null, 2));
  if (opt.json) console.log(JSON.stringify(report));
  else {
    for (const p of pages) {
      console.log(`\n${p.requested} at ${p.viewport}px (${p.elements} elements)`);
      for (const [kind, d] of Object.entries(p.defects)) console.log(`  ${kind} x${d.count}\n${d.samples.map((s) => `    ${s}`).join('\n')}`);
      if (!Object.keys(p.defects).length) console.log('  no defects');
      if (p.elements < 5) console.log('  WARNING: almost empty page. Did it render, or is it behind a login?');
      if (!p.settled) console.log('  WARNING: still loading after 15 s, so this may not be the finished page');
      if (p.contrastUnknown) console.log(`  check by eye: contrast of ${p.contrastUnknown} text element(s) over an image, gradient or opacity`);
      console.log(`  screenshots: ${p.shots.join(', ')}`);
    }
    for (const [w, c] of Object.entries(consistency)) {
      console.log(`\nconsistency across ${targets.length} page(s) at ${w}px`);
      console.log(c.findings.length ? c.findings.map((f) => `  ${f}`).join('\n') : '  no drift');
      const list = (g) => Object.entries(c.merged[g] ?? {}).sort((a, b) => b[1].count - a[1].count).map(([k, v]) => `${k} ${v.count}x`).join(', ') || 'none';
      console.log(`  in use: sizes ${list('fontSizes')}\n          weights ${list('fontWeights')}\n          radii ${list('radii')}\n          fonts ${list('fontFamilies')}\n          shadows ${Object.keys(c.merged.shadows ?? {}).length}`);
    }
    console.log(`\nTOTAL ${report.total} (page defects ${pageDefects}, drift ${driftCount}). Details: ${join(opt.out, 'report.json')}`);
  }
  code = report.total ? 1 : 0;
} catch (e) {
  console.error(`ui-check: ${e.message}`);
} finally {
  const gone = new Promise((r) => browser.once('exit', r));
  // Closing through the protocol also stops the helper processes that lock the profile folder.
  if (cdp) await cdp.send('Browser.close').catch(() => browser.kill());
  else browser.kill();
  await Promise.race([gone, new Promise((r) => setTimeout(r, 5000))]);
  // Windows keeps the profile's files locked for a moment after the browser exits.
  for (let tries = 20; ; tries--) {
    try { rmSync(profile, { recursive: true, force: true }); break; } catch (e) {
      if (!tries) { console.error(`ui-check: Windows still holds ${profile}. A later run will delete it.`); break; }
      await new Promise((r) => setTimeout(r, 250));
    }
  }
}
process.exitCode = code;
setTimeout(() => process.exit(code), 500).unref();
