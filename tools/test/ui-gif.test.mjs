// Films made-up pages with the real command, and measures the result in the pictures of the GIF.
// Run it from the folder of the kit: node --test "tools/test/*.test.mjs"
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';

const dir = mkdtempSync(join(tmpdir(), 'ui-gif-test-'));
after(() => rmSync(dir, { recursive: true, force: true }));
const skip = spawnSync('ffmpeg', ['-version']).error ? 'ffmpeg is not installed' : false;

const full = (html) => `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width">
  <style>body { margin: 0; height: 300px } b { position: absolute; left: 0; width: 40px; height: 40px; background: #00f }</style>${html}`;
// `what` is the HTML of a page, or an address. `more` holds the steps, and options that differ from these.
const film = (what, ...more) => new Promise((ok) => {
  const page = join(dir, 'page.html'), gif = join(dir, 'out.gif'), isAddress = what.startsWith('http');
  rmSync(gif, { force: true });
  if (!isAddress) writeFileSync(page, full(what));
  const p = spawn(process.execPath, [join(import.meta.dirname, '../ui-gif.mjs'), isAddress ? what : page, gif, '--size', '600x300', ...more]);
  let said = '';
  for (const s of [p.stdout, p.stderr]) s.on('data', (d) => { said += d; });
  p.on('exit', (code) => ok({ code, said, gif, saved: existsSync(gif) }));
});

const times = (gif) => spawnSync('ffprobe', ['-v', 'error', '-show_entries', 'frame=pts_time', '-of', 'csv=p=0', gif], { encoding: 'utf8' }).stdout.trim().split(/\s+/).map((t) => Math.round(parseFloat(t) * 1e3));
// Three bytes for each pixel, picture after picture.
const decode = (gif, ...more) => spawnSync('ffmpeg', ['-v', 'error', '-i', gif, '-fps_mode', 'passthrough', ...more, '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], { maxBuffer: 2 ** 30 }).stdout;
// Where the blue box is in each picture, at the height `y`: [time in ms, left edge].
function track(gif, y, width = 600) {
  const raw = decode(gif);
  return times(gif).map((t, n) => {
    const row = (n * 300 + y) * width * 3;
    let x = 0;
    while (x < width && !(raw[row + x * 3] < 60 && raw[row + x * 3 + 1] < 60 && raw[row + x * 3 + 2] > 200)) x++;
    return [t, x === width ? null : x];
  });
}
// How long the box needs from 40 to 360 px, which is 80 % of its way.
const crossing = (way) => way.find(([, x]) => x >= 360)[0] - way.findLast(([, x]) => x <= 40)[0];

test('a step that it does not know stops it before a browser opens', async () => {
  const { code, said } = await film('', 'clik #go');
  assert.equal(code, 2);
  assert.match(said, /"clik #go"/);
});

test('a movement takes as long in the GIF as on the page', { skip }, async () => {
  const { code, said, gif } = await film(`<button id="go" style="margin-top: 200px">Go</button>
    <b id="css" style="top: 0; transition: left 400ms linear"></b><b id="script" style="top: 50px"></b><b id="steps" style="top: 100px"></b>
    <script>
      const place = (id, x) => { document.getElementById(id).style.left = x + 'px'; };
      document.querySelector('#go').onclick = () => {
        place('css', 400);
        const t0 = Date.now();
        const timer = setInterval(() => { const x = Math.min(400, Date.now() - t0); place('script', x); if (x === 400) clearInterval(timer); }, 10);
        let x = 0; // a fixed step for each frame: 400 px in 24 frames, which is 400 ms at 60 frames a second
        requestAnimationFrame(function step() { place('steps', x += 400 / 24); if (x < 400) requestAnimationFrame(step); });
      };
    </script>`, 'click text=Go');
  assert.equal(code, 0, said);
  for (const [name, y] of [['css', 20], ['script', 70], ['steps', 120]]) {
    const ms = crossing(track(gif, y));
    assert.ok(ms >= 240 && ms <= 420, `${name}: 320 px take ${ms} ms in the GIF, and 320 ms on the page`);
  }
});

test('the GIF has the colours of the page, also in a line of one pixel', { skip }, async () => {
  const { code, said, gif } = await film(`<b id="box"></b><p style="margin: 0; height: 100px; transform: translateY(100px); background: repeating-linear-gradient(90deg, #f00 0 1px, #00f 1px 2px)"></p>`,
    '--real-time', 'js box.style.left = "400px"');
  assert.equal(code, 0, said);
  const [red, blue] = [[255, 0, 0], [0, 0, 255]];
  const row = [...decode(gif, '-vf', 'crop=4:1:100:150', '-frames:v', '1')];
  assert.deepEqual(row.map((v) => Math.round(v / 255) * 255), [red, blue, red, blue].flat(), `these are the colours: ${row}`);
});

test('when nothing moves there is no GIF, and a blinking text cursor is not a movement', { skip }, async () => {
  const { code, said, saved } = await film('<input id="name">', '--real-time', 'click #name', 'start', 'wait 1000');
  assert.equal(code, 1, said);
  assert.match(said, /nothing moved/i);
  assert.equal(saved, false);
});

test('a step that cannot be done is named', { skip }, async () => {
  const { code, said, saved } = await film('<button id="go">Go</button><div style="position: fixed; inset: 0" class="cover"></div>', '--real-time', 'click #go');
  assert.equal(code, 2);
  assert.match(said, /"click #go".*cover/);
  assert.equal(saved, false);
});

test('a page behind a sign-in: the steps sign in, and the GIF begins at "start"', { skip }, async () => {
  const server = createServer((req, res) => {
    const known = /in=1/.test(req.headers.cookie);
    if (req.url !== '/sign-in' && !known) return res.writeHead(302, { location: '/sign-in' }).end();
    res.writeHead(200, { 'content-type': 'text/html' }).end(full(known
      ? `<b id="card" style="top: 0"></b><button id="go" style="margin-top: 200px" onclick="card.style.left = '400px'">Go</button>`
      : `<button id="in" onclick="document.cookie = 'in=1'; location = '/board'">Sign in</button>`));
  });
  await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
  const { code, said, gif } = await film(`http://127.0.0.1:${server.address().port}/board`, '--real-time', 'click #in', 'start', 'click #go');
  server.close();
  assert.equal(code, 0, said);
  const way = track(gif, 20).map(([, x]) => x);
  assert.deepEqual([way[0], way.at(-1)], [0, 400]);
});

test('a drag arrives, by pointer and by the drag and drop of the browser', { skip }, async () => {
  const { code, said, gif } = await film(`<b id="pointer" style="top: 0"></b><b id="native" draggable="true" style="top: 50px"></b><i id="place" style="position: absolute; left: 400px; top: 50px; width: 100px; height: 100px"></i>
    <script>
      const pointer = document.querySelector('#pointer'), native = document.querySelector('#native'), place = document.querySelector('#place');
      pointer.onpointerdown = (e) => { pointer.setPointerCapture(e.pointerId); pointer.onpointermove = (m) => { pointer.style.left = m.clientX - 20 + 'px'; }; };
      pointer.onpointerup = () => { pointer.onpointermove = null; };
      place.ondragover = (e) => e.preventDefault();
      place.ondrop = () => { native.style.left = '430px'; };
    </script>`, '--real-time', 'drag #pointer by 300,0', 'drag #native to #place');
  assert.equal(code, 0, said);
  for (const [y, end] of [[20, 300], [70, 430]]) {
    const way = track(gif, y).map(([, x]) => x);
    assert.deepEqual([way[0], way.at(-1)], [0, end]);
  }
});

test('on a phone a finger swipes to the next card', { skip }, async () => {
  const card = 'flex: 0 0 100%; scroll-snap-align: start; position: relative; margin: 0';
  const { code, said, gif } = await film(`<div id="row" style="display: flex; overflow-x: auto; scroll-snap-type: x mandatory; height: 200px"><p style="${card}"></p><p style="${card}"><b style="left: 100px"></b></p></div>`,
    '--size', '390x300', '--real-time', 'drag #row by -250,0'); // more than half of the card, or it goes back
  assert.equal(code, 0, said);
  const way = track(gif, 20, 390).map(([, x]) => x);
  assert.deepEqual([way[0], way.at(-1)], [null, 100]);
});

test('a file that is too large is made smaller, and when that is not enough there is no GIF', { skip }, async () => {
  const page = (width) => `<canvas width="${width}" height="${width / 2}"></canvas><script>
    const canvas = document.querySelector('canvas'), c = canvas.getContext('2d'), d = c.createImageData(canvas.width, canvas.height);
    const draw = () => { for (let i = 0; i < d.data.length; i += 4) { d.data.fill(Math.random() * 64 << 2, i, i + 3); d.data[i + 3] = 255; } c.putImageData(d, 0, 0); };
    const noise = (ms) => { const timer = setInterval(draw, 15); setTimeout(() => clearInterval(timer), ms); };
  </script>`;
  // Each picture of this one has about 128 KB: 2.5 MB with a picture every 30 ms, and 1.5 MB with one every 50 ms.
  // Slow motion, because a busy computer skips pictures in real time, and then the first size is light enough.
  const some = await film(page(484), 'js noise(600)');
  assert.equal(some.code, 0, some.said);
  const at = times(some.gif);
  assert.deepEqual([at[2] - at[1], statSync(some.gif).size <= 2 * 1024 ** 2], [50, true], 'fewer pictures, and light enough');
  const much = await film(page(600), '--real-time', 'js noise(3000)');
  assert.deepEqual([much.code, much.saved], [1, false], much.said);
  assert.match(much.said, /too large/);
});
