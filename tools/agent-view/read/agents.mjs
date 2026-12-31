// Puts everything together: which sessions exist, how each agent is doing, and one object per agent for the page.
// Reads only. The .key files beside the session files are private and are never opened.
import { existsSync, promises as fs } from 'node:fs';
import { homedir } from 'node:os';
import path from 'node:path';
import { NAMED, READ, planReader } from './plan.mjs';
import { inGit, projectReader } from './project.mjs';
import { clip, firstWords, tidy } from './text.mjs';
import { follower, plansOf } from './transcript.mjs';
import { painter } from '../view/paint.js';

const MIN = 60e3, HOUR = 60 * MIN;
const list = (dir) => fs.readdir(dir).catch(() => []);
const json = (file) => fs.readFile(file, 'utf8').then(JSON.parse).catch(() => null);
const alive = (pid) => { try { process.kill(pid, 0); return true; } catch (e) { return e.code === 'EPERM'; } };

// Claude Code keeps its files in ~/.claude. Orca gives every account a folder of its own.
async function homes() {
  const orca = [process.env.APPDATA, path.join(homedir(), 'Library', 'Application Support'), process.env.XDG_CONFIG_HOME ?? path.join(homedir(), '.config')].filter(Boolean).map((d) => path.join(d, 'orca', 'claude-profiles'));
  const profiles = (await Promise.all(orca.map(async (d) => (await list(d)).map((p) => path.join(d, p, 'home'))))).flat();
  return [...new Set([process.env.CLAUDE_CONFIG_DIR, path.join(homedir(), '.claude'), ...profiles])].filter((d) => d && existsSync(d));
}

export function watcher({ from, recent = 12 * HOUR, most = 24, isRunning = alive, first } = {}) {
  const follow = follower({ first }), planOf = planReader(), project = projectReader(), paint = painter();
  const files = new Map(), folders = new Map(), metas = new Map(), shown = new Map();
  let looked = 0;

  // ---- Which sessions exist --------------------------------------------------------------------------
  // Two accounts can hold the same session. The one that runs is right, and then the one that spoke last.
  async function registered(all) {
    const live = new Map(), better = (a, b) => a.on === b.on ? a.at > b.at : a.on;
    for (const home of all) for (const n of await list(path.join(home, 'sessions'))) {
      const s = /^\d+\.json$/.test(n) && await json(path.join(home, 'sessions', n));
      if (!s?.sessionId) continue;
      const derived = s.nameSource === 'derived', entry = { on: isRunning(s.pid), busy: s.status === 'busy', since: s.statusUpdatedAt, name: derived ? undefined : s.name, spare: s.name, cwd: s.cwd, started: s.startedAt, at: s.updatedAt ?? 0 };
      if (!live.has(s.sessionId) || better(entry, live.get(s.sessionId))) live.set(s.sessionId, entry);
    }
    return live;
  }
  // There can be thousands of old transcripts. So a folder is listed again only when something was added to it,
  // and an old file is not looked at again.
  async function look(all) {
    const now = Date.now(); if (now - looked < 5000) return; looked = now;
    const places = new Set((await Promise.all(all.map((home) => fs.realpath(path.join(home, 'projects')).catch(() => '')))).filter(Boolean));
    for (const place of places) await Promise.all((await list(place)).map(async (slug) => {
      const dir = path.join(place, slug), st = await fs.stat(dir).catch(() => null);
      if (!st?.isDirectory() || folders.get(dir) === st.mtimeMs) return;
      folders.set(dir, st.mtimeMs);
      for (const n of await list(dir)) if (n.endsWith('.jsonl') && !files.has(path.join(dir, n))) files.set(path.join(dir, n), { id: n.slice(0, -6), dir, mtime: now });
    }));
    await Promise.all([...files].filter(([, s]) => now - s.mtime < recent).map(async ([file, s]) => { const st = await fs.stat(file).catch(() => null); st ? s.mtime = st.mtimeMs : files.delete(file); }));
  }

  // ---- One agent -------------------------------------------------------------------------------------
  async function agent(f, { status, name, spare, cwd = f.cwd ?? '', started, since, ...rest }) {
    const working = status === 'working' || status === 'needs', live = working || status === 'idle', now = Date.now(), p = project(cwd, working), open = [...f.open.values()].at(-1), plan = await planFor(f, rest.parent);
    // An agent that stopped leaves actions without an end: they ended with it.
    const act = ({ ask, ...a }) => a.end || working || (a.behind && live) ? a : { ...a, end: f.last };
    const number = /(?:^|\/)(?!\d{4}-\d\d-\d\d)(?:issue-?|gh-?)?(\d{1,6})(?=[-_]|$)/i.exec(f.branch ?? '')?.[1];
    const byUse = (map) => Object.fromEntries([...map].sort((a, b) => b[1] - a[1])), used = [...f.files.values()].filter((x) => x.reads || x.edits), changed = used.filter((x) => x.edits).length;
    return {
      settled: !f.cut && !!p.ready, ...rest, status, name: clip(name ?? f.ownTitle ?? f.title ?? firstWords(f.request) ?? spare ?? 'Untitled session', 120),
      cwd: tidy(cwd), project: tidy(p.root || cwd).split('/').filter((x) => !/^[0-9a-f]{16,}$/i.test(x)).pop(), branch: f.branch, model: f.model, effort: f.effort, mode: f.mode, context: f.context, pr: f.pr,
      request: f.request, says: f.says, issue: plan?.issue ?? (number && { number }), plan,
      ask: status === 'needs' ? [...f.open.values()].findLast((a) => a.kind === 'ask').ask : undefined, now: working && open ? act(open) : undefined, latest: f.acts.length ? act(f.acts.at(-1)) : undefined, acts: f.acts.slice(-60).map(act),
      // Writing to a file takes no time. When it stays open, the agent is most likely waiting for a permission.
      hold: (status === 'working' && /^(Edit|Write|NotebookEdit)$/.test(open?.tool) && now - open.t > 15e3) || undefined,
      waits: live ? [...f.behind.values()].filter((a) => a.kind !== 'delegate').length || undefined : undefined,
      touch: f.touch, files: used.sort((a, b) => !!b.edits - !!a.edits || b.last - a.last).slice(0, 40).map((x) => ({ ...x, ...inGit(p, x.path) })),
      // since: it is busy again, and the message that did it is not in the transcript yet. A chat starts with its first
      // message. started, the moment at which the program was opened, helps only while just the end of a long file is read.
      spans: [...f.spans, ...(working && !f.turn && since > (f.spans.at(-1)?.[1] ?? 0) ? [[since, since]] : [])].filter((s) => now - s[1] < recent), started: f.first && !f.cut ? f.first : Math.min(f.first ?? now, started ?? now), last: f.last,
      harness: { rules: f.rules.size ? [...f.rules].map(([at, scope]) => ({ path: at, scope })) : p.rules ?? [], skills: byUse(f.skills), servers: byUse(f.servers), tools: byUse(f.tools), checks: { ...f.checks }, files: { changed, read: used.length - changed }, hooks: [...f.hooks].map(([event, n]) => ({ event, ...n })) },
    };
  }

  // The progress file it wrote comes first, then its to-do list, then a progress file it only read.
  // A helper reads the file of its parent, so that last one does not count for a helper.
  async function planFor(f, parent) {
    const first = async (least) => { for (const file of plansOf(f, least)) { const plan = await planOf(file); if (plan) return { ...plan, given: file }; } }, own = await first(NAMED);
    if (own?.steps.length) return timed(own, f);
    if (f.list?.steps.length) return timed({ goal: undefined, log: [], notes: [], ...own, steps: f.list.steps }, f);
    return own ? timed(own, f) : parent ? undefined : timed(await first(READ), f);
  }
  // When a step began and ended: what the agent wrote, else what was seen here, else the end of the step before.
  function timed(plan, f) {
    if (!plan) return;
    const { seen, file, given, ...rest } = plan, wrote = f.steps.get(tidy(file ?? '')) ?? f.steps.get(given); let before;
    return { ...rest, file: file && tidy(file), log: plan.log.slice(-20).map((l) => clip(l, 400)), steps: plan.steps.map(({ name, ...s }) => {
      const said = wrote?.get(name) ?? [...wrote ?? []].find(([k, w]) => name.startsWith(k) && w.state === s.state)?.[1]; // a command can cut a name short
      const at = (key) => s[key] ?? said?.[key] ?? seen?.get(name)?.[key], startedAt = s.state === 'todo' ? undefined : at('startedAt') ?? before, doneAt = s.state === 'done' ? at('doneAt') : undefined; before = doneAt;
      const mine = startedAt ? f.acts.filter((a) => a.t >= startedAt && a.t < (doneAt ?? Infinity)) : [];
      return { ...s, text: clip(s.text, 240), startedAt, doneAt, ...(mine.length && { acts: mine.length, failed: mine.filter((a) => a.kind === 'check' && a.ok === false).length, files: [...new Set(mine.filter((a) => a.kind === 'change' && a.target).map((a) => a.target))].slice(0, 12) }) };
    }) };
  }

  // ---- One session and its helpers -------------------------------------------------------------------
  async function session({ file, id, dir, mtime }, s) {
    const f = await follow(file), quiet = Date.now() - f.mtime, asks = [...f.open.values()].some((a) => a.kind === 'ask');
    if (!f.acts.length && !f.request) return { mtime, at: Date.now(), settled: true, agents: [] }; // opened and closed, nothing done
    // Without an entry in the register, a session counts as working while its file still grows.
    const status = s?.on ? asks ? 'needs' : s.busy && (f.open.size || quiet < 30 * MIN) ? 'working' : 'idle' : !s && !f.over && quiet < 90e3 ? 'working' : 'closed';
    const { settled, ...main } = await agent(f, { id, kind: 'main', status, name: s?.name, spare: s?.spare, cwd: s?.cwd, started: s?.started, since: s?.since });
    const helpers = await helpersOf(path.join(dir, id, 'subagents'), id, f, status === 'closed');
    return { mtime, at: Date.now(), settled: status === 'closed' && settled && helpers.every((x) => x.settled), agents: [main, ...helpers.map(({ settled: _, ...x }) => x)] };
  }
  async function helpersOf(dir, parent, main, closed) {
    const out = [];
    for (const n of await list(dir)) {
      const about = path.join(dir, n), file = about.replace('.meta.json', '.jsonl');
      if (!n.endsWith('.meta.json') || !existsSync(file)) continue;
      const f = await follow(file), quiet = Date.now() - f.mtime;
      if (quiet > recent) continue;
      // The mark "finished" is written together with the last line. When lines follow it, the helper was sent back to work.
      const finished = () => meta?.finished && meta.at > f.mtime - 1e3; let meta = metas.get(file);
      if (!finished()) { const [st, now] = await Promise.all([fs.stat(about).catch(() => null), json(about)]); if (st && now) metas.set(file, meta = { ...now, at: st.mtimeMs }); }
      if (!meta) continue;
      const status = finished() || f.over === 'answered' ? 'done' : closed || f.over || quiet > (f.open.size ? HOUR : 10 * MIN) ? 'closed' : 'working';
      out.push(await agent(f, { id: n.slice(0, -10), kind: 'sub', parent, type: meta.agentType, status, cwd: meta.worktreePath, name: meta.description ?? main.acts.find((a) => a.id === meta.toolUseId)?.label.replace(/^Handing over: /, '') ?? meta.agentType }));
    }
    return out;
  }

  // ---- All of them -----------------------------------------------------------------------------------
  // read('live') is quick: only the sessions that are open now.
  return async function read(only) {
    const all = from ?? await homes(), live = await registered(all); await look(all);
    const now = Date.now(), on = (r) => live.get(r.id)?.on ? 1 : 0, agents = [], names = new Map();
    const rows = [...files].filter(([, s]) => on(s) || (only !== 'live' && now - s.mtime < recent)).map(([file, s]) => ({ file, ...s })).sort((a, b) => on(b) - on(a) || b.mtime - a.mtime);
    for (const r of rows) {
      if (!on(r) && names.size >= most) break;
      let had = shown.get(r.file); // a session that ended does not change, so it is not read again every second
      if (on(r) || !had?.settled || had.mtime !== r.mtime || now - had.at > 5 * MIN) shown.set(r.file, had = await session(r, live.get(r.id)).catch(() => ({ agents: [] })));
      const [main, ...helpers] = had.agents; if (!main) continue;
      const key = `${main.project}\n${main.name}`, same = names.get(key);
      if (same && main.status === 'closed') { same.runs = (same.runs ?? 1) + 1; continue; } // the same job, run again and again, shows once
      const row = { ...main }; if (!same) names.set(key, row);
      agents.push(row, ...helpers);
    }
    return { at: Date.now(), agents: paint(agents) };
  };
}
