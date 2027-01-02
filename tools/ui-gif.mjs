#!/usr/bin/env node
// Films what a page does and saves a GIF of it for a pull request. WORKFLOW.md says when a change needs one.
// Needs Node 22+, ffmpeg and an installed Chrome, Edge or Chromium. Installs nothing.
import { spawnSync } from 'node:child_process';
import { copyFileSync, mkdirSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { address, scratch, sleep, withBrowser } from './browser.mjs';

const HELP = `node ui-gif.mjs <url or .html file> <out.gif> [options] "<step>" "<step>"...
For example: node ui-gif.mjs http://localhost:3000/board docs/screenshots/move-card.gif "drag text=Bread to .done"

Steps. Each one is filmed until the page stands still, then the next one starts.
  click <what>             hover <what>                type <text>      press <key>
  drag <what> to <what>    drag <what> by <x>,<y>      scroll <pixels>  wait <ms>
  js <code>                for example "js location.reload()", to film how the page opens
  start                    the GIF starts here, without the steps before it, such as a sign-in
<what> is a CSS selector, or text=<the words on it>.

Options
  --size 1280x800   the window; a width up to 480 is a phone, and a click is then a tap
  --clip <what>     film only this part of the page
  --real-time       for data that a server pushes, native smooth scrolling and video: they cannot be slowed down for the film

Exit 0: saved. Exit 1: no GIF, because nothing moved or the file would be too large. Exit 2: it could not run.`;

const SLOW = 5; // the page runs this many times slower while it is filmed, so that a busy computer does not skip pictures
const REST = 500; // ms without a change, after which the page stands still
const LONGEST = 10e3; // ms in one GIF
const LARGEST = 2 * 1024 ** 2; // bytes
const SIZES = [[30, 960], [50, 960], [50, 720], [70, 560]]; // ms for each picture and the largest width; the next one is for a file that is too large
const KEYS = { Enter: 13, Escape: 27, Tab: 9, Space: 32, Backspace: 8, Delete: 46, Home: 36, End: 35, PageUp: 33, PageDown: 34, ArrowLeft: 37, ArrowUp: 38, ArrowRight: 39, ArrowDown: 40 };
const STEPS = {
  click: /^(.+)$/, hover: /^(.+)$/, type: /^(.+)$/, press: new RegExp(`^(${Object.keys(KEYS).join('|')}|[a-z0-9])$`, 'i'),
  drag: /^(.+?) (?:to (.+)|by (-?\d+), ?(-?\d+))$/, scroll: /^(-?\d+)$/, wait: /^(\d+)$/, js: /^(.+)$/s, start: /^$/,
};

const fail = (msg) => { console.error(`ui-gif: ${msg}`); process.exit(2); };
const args = process.argv.slice(2);
if (!args.length || args.includes('--help')) { console.log(HELP); process.exit(args.length ? 0 : 2); }
const opt = { size: '1280x800', clip: null, 'real-time': false };
const given = [];
while (args.length) {
  const a = args.shift();
  if (a === '--real-time') opt['real-time'] = true;
  else if (a === '--size' || a === '--clip') opt[a.slice(2)] = args.shift() ?? fail(`${a} needs a value`);
  else if (a.startsWith('--')) fail(`unknown option ${a}. See --help`);
  else given.push(a);
}
const [target, out, ...rest] = given;
const url = address(target) ?? fail(`not a URL or a file: ${target}`);
if (!out?.endsWith('.gif')) fail('the second argument is the file to save, and it ends in .gif');
const [, width, height] = /^(\d{3,4})x(\d{3,4})$/.exec(opt.size)?.map(Number) ?? fail(`bad --size ${opt.size}`);
const steps = rest.map((text) => {
  const [, verb, what] = /^(\w+) ?(.*)$/s.exec(text) ?? [];
  const values = Object.hasOwn(STEPS, verb) && STEPS[verb].exec(what);
  return values ? { text, verb, values: values.slice(1) } : fail(`this is not a step: "${text}". See --help`);
});
if (!steps.length) fail('give at least one step, for example "wait 2000"');
if (spawnSync('ffmpeg', ['-version']).error) fail('ffmpeg is not installed. Use screenshots, and say so in the pull request.');

const phone = width <= 480;
const slow = opt['real-time'] ? 1 : SLOW;

// Runs in the page before its own scripts.
function prepare(slow) {
  // A text cursor that blinks would count as a movement, and the page would never stand still.
  const style = new CSSStyleSheet();
  style.replaceSync('* { caret-animation: manual !important }');
  document.adoptedStyleSheets.push(style);
  if (slow === 1) return;
  // Every clock that a script can read goes `slow` times slower. Animation.setPlaybackRate does the same for CSS
  // animations and for the time that a frame gets.
  const now = performance.now.bind(performance), Real = Date, now0 = now(), date0 = Real.now();
  const since = (t) => now0 + (t - now0) / slow, date = () => Math.round(date0 + (Real.now() - date0) / slow);
  performance.now = () => since(now());
  window.Date = new Proxy(Real, {
    construct: (_, a, as) => Reflect.construct(Real, a.length ? a : [date()], as),
    apply: () => String(new Real(date())),
    get: (_, key) => key === 'now' ? date : Real[key],
  });
  const stamp = Object.getOwnPropertyDescriptor(Event.prototype, 'timeStamp').get;
  Object.defineProperty(Event.prototype, 'timeStamp', { configurable: true, get() { return since(stamp.call(this)); } });
  for (const name of ['setTimeout', 'setInterval']) {
    const real = window[name];
    window[name] = (job, ms = 0, ...a) => real(job, ms * slow, ...a);
  }
  // Some animations move a fixed step for each frame. They get 60 frames a second of the page's own time, not more.
  const frame = requestAnimationFrame, jobs = new Map();
  let id = 0, last = -99;
  const turn = (t) => {
    if (t - last < 16) return void frame(turn);
    last = t;
    const due = [...jobs.values()];
    jobs.clear();
    for (const job of due) try { job(t); } catch (e) { reportError(e); }
  };
  window.requestAnimationFrame = (job) => { if (!jobs.size) frame(turn); jobs.set(++id, job); return id; };
  window.cancelAnimationFrame = (n) => { jobs.delete(n); };
}

// Runs in the page: the box of an element, or a sentence that says why a person could not use it.
function locate(what, toUse) {
  const words = /^text=(.+)$/s.exec(what)?.[1];
  const found = words
    ? [...document.querySelectorAll('body *')].filter((e) => e.textContent.replace(/\s+/g, ' ').trim() === words).filter((e, _, all) => !all.some((o) => o !== e && e.contains(o)))
    : [...document.querySelectorAll(what)];
  const el = found.find((e) => e.checkVisibility({ visibilityProperty: true }));
  if (!el) return found.length ? `${what} is hidden` : `${location.href} has no ${what}`;
  el.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'instant' });
  const { left, top, width, height } = el.getBoundingClientRect(), x = left + width / 2, y = top + height / 2;
  const front = document.elementFromPoint(x, y);
  if (toUse && !front) return `${what} is outside the window`;
  if (toUse && !el.contains(front) && !front.contains(el)) return `<${front.localName} class="${front.getAttribute('class') ?? ''}"> covers ${what}`;
  return { x, y, left, top, width, height };
}

// The pointer, or the finger on a phone, as a picture with a clear background. The page itself stays as it is.
const HOT = phone ? 16 : 1; // the point of this picture that touches the page, from its left and its top
async function drawPointer(openPage, file) {
  const shape = phone ? '<circle cx="16" cy="16" r="14" fill="#0006" stroke="#fff" stroke-width="2"/>'
    : '<path d="M1 1v21l5.5-5 3.6 8.2 3.9-1.7-3.6-8H18z" fill="#111" stroke="#fff" stroke-width="1.6" stroke-linejoin="round"/>';
  const html = `<meta name="viewport" content="width=device-width"><body style="margin:0"><svg width="32" height="32">${shape}</svg>`;
  const { page, close } = await openPage(`data:text/html,${encodeURIComponent(html)}`, { width: 32, height: 32 });
  await page('Emulation.setDefaultBackgroundColorOverride', { color: { r: 0, g: 0, b: 0, a: 0 } });
  writeFileSync(file, Buffer.from((await page('Page.captureScreenshot', { format: 'png' })).data, 'base64'));
  await close();
}

// Does the steps and returns what there was to see: the pictures and the places of the pointer, each with its time.
async function film(openPage) {
  const { page, evaluate, settle, loading, errors, on } = await openPage(url, { width, height, motion: true, first: async (page) => {
    await page('Input.setInterceptDrags', { enabled: true }); // without it, a native drag takes the real mouse of the computer
    if (phone) await page('Emulation.setTouchEmulationEnabled', { enabled: true });
    await page('Page.addScriptToEvaluateOnNewDocument', { source: `(${prepare})(${slow})` });
    await page('Animation.enable');
    await page('Animation.setPlaybackRate', { playbackRate: 1 / slow });
  } });
  const pictures = new Map(), places = [];
  let newest, changed = 0, carried = null, at;
  const answer = (method, params) => page(method, params).catch(() => {}); // the page can be gone by now
  on(({ method, params }) => {
    if (method === 'Page.javascriptDialogOpening') answer('Page.handleJavaScriptDialog', { accept: true });
    else if (method === 'Input.dragIntercepted') {
      carried = params.data;
      answer('Input.dispatchDragEvent', { type: 'dragEnter', ...at, data: carried });
    } else if (method === 'Page.screencastFrame') {
      answer('Page.screencastFrameAck', { sessionId: params.sessionId });
      const data = Buffer.from(params.data, 'base64'), t = params.metadata.timestamp * 1e3;
      if (newest?.equals(data)) return;
      newest = data;
      changed = Date.now();
      // The last picture of every 10 ms is enough: a long film of a large page would fill the memory. Chrome can send
      // two pictures in the wrong order.
      const slot = Math.floor(t / (10 * slow));
      if (!(pictures.get(slot)?.t > t)) pictures.set(slot, { t, data });
    }
  });

  const pause = (ms) => sleep(ms * slow);
  // A page that never stands still is filmed for two seconds after each step.
  const still = async () => {
    changed = Date.now();
    for (const end = Date.now() + 2000 * slow; Date.now() < end && (loading() || Date.now() - changed < REST * slow);) await sleep(50);
  };
  const find = async (what, toUse = true) => {
    const box = await evaluate(`(${locate})(${JSON.stringify(what)}, ${toUse})`);
    if (typeof box === 'string') throw new Error(box);
    return box;
  };
  // Calls `move` with how much of the way is done, from 0 to 1, slow at both ends like a hand.
  const ease = async (ms, move) => {
    for (let p = 0, t0 = Date.now(); p < 1; await sleep(15)) {
      p = Math.min(1, (Date.now() - t0) / (ms * slow));
      await move(p * p * (3 - 2 * p));
    }
  };
  const show = (place = at) => places.push({ t: Date.now(), ...place });
  const TOUCH = { mousePressed: 'touchStart', mouseMoved: 'touchMove', mouseReleased: 'touchEnd' };
  const mouse = (type, buttons) => {
    if (phone) return page('Input.dispatchTouchEvent', { type: TOUCH[type], touchPoints: buttons ? [at] : [] });
    if (carried) return page('Input.dispatchDragEvent', { type: buttons ? 'dragOver' : 'drop', ...at, data: carried });
    return page('Input.dispatchMouseEvent', { type, ...at, buttons, button: buttons || type === 'mouseReleased' ? 'left' : 'none', clickCount: 1 });
  };
  const glide = (from, to, ms, buttons) => ease(ms, (way) => {
    at = { x: from.x + (to.x - from.x) * way, y: from.y + (to.y - from.y) * way };
    show();
    return mouse('mouseMoved', buttons);
  });
  const go = async (to) => {
    if (phone) at = to; // a finger is not on the screen between two taps
    else await glide(at ?? { x: box.x + box.width * 0.6, y: box.y + box.height * 0.8 }, to, 350, 0);
  };
  const down = async () => { show(); await mouse('mousePressed', 1); await pause(120); };
  const up = async () => {
    await mouse('mouseReleased', 0);
    carried = null;
    if (phone) show({ x: -99, y: -99 });
  };
  let from;
  const does = {
    hover: async (what) => go(await find(what)),
    click: async (what) => { await go(await find(what)); await down(); await up(); },
    drag: async (what, onto, dx, dy) => {
      const a = await find(what), b = onto ? await find(onto) : { x: a.x + Number(dx), y: a.y + Number(dy) };
      await go(a); await down(); await glide(a, b, 600, 1); await pause(120); await up();
    },
    type: async (text) => { for (const c of text) { await page('Input.insertText', { text: c }); await pause(70); } },
    press: async (name) => {
      const one = name.length === 1, code = one ? `${/\d/.test(name) ? 'Digit' : 'Key'}${name.toUpperCase()}` : name;
      const key = { key: { Space: ' ' }[name] ?? name, code, windowsVirtualKeyCode: KEYS[name] ?? name.toUpperCase().charCodeAt(0) };
      await page('Input.dispatchKeyEvent', { type: 'keyDown', ...key, text: one ? name : { Enter: '\r', Space: ' ' }[name] });
      await page('Input.dispatchKeyEvent', { type: 'keyUp', ...key });
    },
    scroll: async (pixels) => {
      let done = 0;
      await ease(600, async (way) => {
        const deltaY = Math.round(pixels * way) - done;
        done += deltaY;
        await page('Input.dispatchMouseEvent', { type: 'mouseWheel', x: at?.x ?? width / 2, y: at?.y ?? height / 2, deltaX: 0, deltaY });
      });
    },
    wait: (ms) => pause(Math.min(ms, LONGEST)),
    js: (code) => evaluate(`(async () => { ${code} })()`).catch((e) => { if (!/navigated|context/i.test(e.message)) throw e; }), // a page that loads again cannot answer
    start: () => { from = Date.now() - 300 * slow; }, // the page stands still here, so this shows how it was before
  };

  await settle();
  let box = { x: 0, y: 0, width, height };
  if (opt.clip) {
    const c = await find(opt.clip, false), x = Math.max(0, Math.round(c.left) - 12), y = Math.max(0, Math.round(c.top) - 12);
    box = { x, y, width: Math.min(width - x, Math.round(c.width) + 24), height: Math.min(height - y, Math.round(c.height) + 24) };
  }
  await page('Page.startScreencast', { format: 'png', everyNthFrame: 1 });
  await still();
  does.start();
  let cut;
  for (const { text, verb, values } of steps) {
    try { await does[verb](...values); } catch (e) { throw new Error(`"${text}": ${e.message}`); }
    await still();
    if (Date.now() - from > LONGEST * slow) { cut = text; break; }
  }
  const until = Math.min(Date.now(), from + LONGEST * slow);
  await page('Page.stopScreencast');
  return { pictures: [...pictures.values()].sort((a, b) => a.t - b.t), places, from, until, box, cut, errors };
}

// What there was to see at every `ms` of the page's own time.
function sample({ pictures, places, from, until }, ms) {
  const shots = [];
  for (let t = from, i = 0, j = -1; t <= until; t += ms * slow) {
    while (pictures[i + 1]?.t <= t) i++;
    while (places[j + 1]?.t <= t) j++;
    shots.push({ data: pictures[i].data, x: places[j]?.x ?? -99, y: places[j]?.y ?? -99 });
  }
  return shots;
}

function ffmpeg(args, cwd, input) {
  const { status, signal, stderr } = spawnSync('ffmpeg', ['-y', '-v', 'error', ...args], { cwd, input, encoding: 'utf8' });
  if (status !== 0) throw new Error(`ffmpeg: ${stderr?.trim().split('\n').at(-1) || `it stopped with ${signal ?? status}`}`);
}

// Saves film.gif in `work`. A file that is too large is made again with fewer and smaller pictures.
function encode(seen, work) {
  const { box } = seen;
  let size, shots, every;
  for (const [ms, widest] of SIZES) {
    [every, shots] = [ms, sample(seen, ms)];
    writeFileSync(join(work, 'places.txt'), shots.map(({ x, y }, n) => `${n * ms / 1e3} overlay x ${Math.round(x - box.x - HOT)}, overlay y ${Math.round(y - box.y - HOT)};`).join('\n'));
    const input = Buffer.concat(shots.map((s) => s.data));
    const read = ['-f', 'image2pipe', '-c:v', 'png', '-framerate', `1000/${ms}`, '-i', '-', '-i', 'pointer.png'];
    // An overlay halves the detail of the colours when it is not told to use RGB. That smudges small letters and makes the file larger.
    const draw = `[0]crop=${box.width}:${box.height}:${box.x}:${box.y},sendcmd=f=places.txt[page];[page][1]overlay=format=rgb,scale='min(iw,${widest})':-1:flags=lanczos`;
    // First the 256 colours, then the GIF. In one go, ffmpeg would keep every picture in memory until it has the colours.
    ffmpeg([...read, '-filter_complex', `${draw},palettegen`, '-frames:v', '1', '-update', '1', 'colours.png'], work, input);
    ffmpeg([...read, '-i', 'colours.png', '-filter_complex', `${draw}[film];[film][2]paletteuse=dither=none:diff_mode=rectangle`, '-final_delay', '100', 'film.gif'], work, input);
    size = statSync(join(work, 'film.gif')).size;
    if (size <= LARGEST || size > LARGEST * 7) break; // the last of SIZES makes a file at most 7 times smaller
  }
  return { size, shots, seconds: shots.length * every / 1e3 };
}

// Saves one small picture with six moments of film.gif: before the first change, four on the way, and the last one.
function drawMoments(shots, box, work) {
  const moves = shots.flatMap((s, n) => n && s.data !== shots[n - 1].data ? [n] : []);
  const moments = new Set([moves[0] - 1, ...[0, 1, 2, 3, 4].map((i) => moves[Math.round(i * (moves.length - 1) / 4)])]);
  const [wide, tiles] = box.width > box.height ? [320, '3x2'] : [200, '6x1'];
  ffmpeg(['-i', 'film.gif', '-vf', `select='${[...moments].map((n) => `eq(n,${n})`).join('+')}',scale=${wide}:-1,tile=${tiles}:padding=6:color=gray`, '-frames:v', '1', 'moments.png'], work);
  return join(work, 'moments.png');
}

let code = 2;
try {
  const work = scratch('ui-gif');
  const seen = await withBrowser('ui-gif', async (openPage) => { await drawPointer(openPage, join(work, 'pointer.png')); return film(openPage); });
  const first = sample(seen, SIZES[0][0]);
  code = 1;
  if (first.every((s) => s.data === first[0].data)) console.log('Nothing moved, so there is no GIF. Use a screenshot.');
  else {
    const { size, shots, seconds } = encode(seen, work);
    if (size > LARGEST) console.log(`${(size / 1024 ** 2).toFixed(1)} MB is too large for a pull request, so there is no GIF. Film less: --clip <what>, or fewer steps.`);
    else {
      const moments = drawMoments(shots, seen.box, work);
      mkdirSync(dirname(resolve(out)), { recursive: true });
      copyFileSync(join(work, 'film.gif'), out);
      console.log(`saved ${out}: ${seconds.toFixed(1)} s, ${Math.round(size / 1024)} KB\nlook at this one picture, not at the GIF: ${moments}`);
      code = 0;
    }
  }
  if (seen.cut) console.log(`note: cut after ${LONGEST / 1e3} s, so "${seen.cut}" is not all in it, and nothing after it`);
  if (seen.errors.length) console.log(`note: the page reported an error: ${seen.errors[0]}`);
} catch (e) {
  code = 2;
  console.error(`ui-gif: ${e.message.split('\n')[0]}`);
}
process.exitCode = code;
setTimeout(() => process.exit(code), 500).unref();
