// Follows one transcript: reads only what was added since the last look, and keeps what the page shows.
// Transcripts reach 500 MB. So the first look reads only the end, and the whole file is read after that,
// in the background, one file at a time.
import { promises as fs } from 'node:fs';
import { describe } from './action.mjs';
import { READ, WROTE, isOwnPlan, isPlan, nameOf, planInCommand, stepsIn } from './plan.mjs';
import { clip, hide, plain, tidy } from './text.mjs';

const FIRST = 4e6, PIECE = 2e6, KEEP = 1500, CODE_LINES = 40;
const OTHER = /^\{"type":"(?!(?:assistant|user|attachment|ai-title|custom-title|agent-name|pr-link)")/;
const WANTED = /"type":"(?:assistant|user|ai-title|custom-title|agent-name|pr-link|instructions|hook_[a-z_]+)"/;
const SCOPE = { User: 'every project', Project: 'this project', Local: 'this project, only you', AutoMem: 'its memory', Managed: 'your organisation' };

const fresh = (offset) => ({ offset, rest: Buffer.alloc(0), open: new Map(), behind: new Map(), acts: [], files: new Map(), skills: new Map(), servers: new Map(), tools: new Map(), hooks: new Map(), rules: new Map(), checks: { ok: 0, failed: 0 }, spans: [], turn: null, plans: new Map(), steps: new Map(), marks: new Map() });
const count = (map, key) => map.set(key, (map.get(key) ?? 0) + 1);

export function follower({ first = FIRST } = {}) {
  const known = new Map();
  let queue = Promise.resolve();
  return async function follow(path) {
    const { size, mtimeMs } = await fs.stat(path);
    let f = known.get(path);
    if (!f || size < f.offset) {
      known.set(path, f = fresh(Math.max(0, size - first)));
      if (f.offset) {
        const quick = f, whole = fresh(0);
        f.cut = true;
        f.whole = queue = queue.then(() => readOn(path, whole, size)).then(() => { if (known.get(path) === quick) known.set(path, whole); }).catch(() => {});
      }
    }
    if (size > f.offset) await readOn(path, f, size);
    f.mtime = mtimeMs;
    return f;
  };
}

// In pieces, so that a long file does not hold up the rest.
async function readOn(path, f, size) {
  const h = await fs.open(path);
  try {
    const buf = Buffer.allocUnsafe(Math.min(PIECE, size - f.offset));
    while (f.offset < size) {
      const { bytesRead } = await h.read(buf, 0, Math.min(buf.length, size - f.offset), f.offset);
      if (!bytesRead) break;
      const all = Buffer.concat([f.rest, buf.subarray(0, bytesRead)]);
      let at = 0;
      for (let end; (end = all.indexOf(10, at)) >= 0; at = end + 1) {
        if (OTHER.test(all.toString('latin1', at, at + 40))) continue;
        const line = textOf(all.subarray(at, end));
        if (WANTED.test(line)) { let r; try { r = JSON.parse(line); } catch { continue; } take(f, r); }
      }
      f.offset += bytesRead; f.rest = Buffer.from(all.subarray(at)); // the last line can be half written. A copy, or the whole piece would stay in memory
    }
  } finally { await h.close(); }
}
// A screenshot is stored as text, twice, up to 3 MB in one line. It is left out before the line is read.
const PICTURES = ['"data":"', '"base64":"'].map((k) => Buffer.from(k));
function textOf(line) {
  let text = '', at = 0;
  if (line.length > 5e4) for (;;) {
    const found = PICTURES.map((k) => [line.indexOf(k, at), k.length]).filter(([i]) => i >= 0).sort((a, b) => a[0] - b[0])[0], from = found && found[0] + found[1], end = found ? line.indexOf(34, from) : -1;
    if (end < 0) break;
    text += line.toString('utf8', at, end - from > 5000 && line[end - 1] !== 92 ? from : end); at = end;
  }
  return text + line.toString('utf8', at);
}

// ---- One record ----------------------------------------------------------------------------------
function take(f, r) {
  switch (r.type) {
    case 'ai-title': f.title = r.aiTitle; return;
    case 'custom-title': f.ownTitle = r.customTitle; return;
    case 'agent-name': f.ownTitle ??= r.agentName; return;
    case 'pr-link': if (/^https:\/\//.test(r.prUrl)) f.pr = { number: String(r.prNumber), url: r.prUrl }; return;
    case 'attachment': return attached(f, r.attachment);
    case 'user': case 'assistant': break;
    default: return;
  }
  const t = Date.parse(r.timestamp);
  if (!t) return;
  f.first ??= t; f.last = t; f.cwd = r.cwd || f.cwd;
  if (r.gitBranch && r.gitBranch !== 'HEAD') f.branch = r.gitBranch; // "HEAD" is a folder without git, or no branch
  if (r.permissionMode) f.mode = r.permissionMode; // it stands in each message of the person
  r.type === 'user' ? heard(f, r, t) : said(f, r, t);
}

function attached(f, a) {
  if (a?.type === 'instructions') for (const x of a.files ?? []) f.rules.set(tidy(x.path), SCOPE[x.type] ?? 'this project');
  else if (a?.hookEvent && a.type !== 'hook_additional_context') { const n = f.hooks.get(a.hookEvent) ?? { runs: 0, failed: 0 }; n.runs++; if (a.exitCode || /error|cancelled/.test(a.type)) n.failed++; f.hooks.set(a.hookEvent, n); }
}

// A turn runs from a message to the moment the agent stops. The turns become the timeline.
function busyAt(f, t) { if (!f.turn) f.spans.push(f.turn = [t, t]); f.turn[1] = Math.max(f.turn[1], t); }

function heard(f, r, t) {
  const content = r.message?.content, blocks = Array.isArray(content) ? content : [{ type: 'text', text: content ?? '' }];
  for (const b of blocks) if (b.type === 'tool_result') { if (f.open.get(b.tool_use_id)?.kind === 'ask') f.turn = null; busyAt(f, t); finished(f, b, r.toolUseResult, t); } // the time until the answer was no work
  const text = blocks.filter((b) => b.type === 'text').map((b) => b.text).join('\n');
  if (text.startsWith('[Request interrupted')) { f.turn = null; f.over = 'stopped'; return; }
  const note = r.origin?.kind === 'task-notification' || text.startsWith('<task-notification'), asked = note || r.isMeta || r.isCompactSummary || r.promptSource === 'system' ? '' : request(text);
  if (asked) { f.request = asked; f.turn = null; }
  // Every message sets the agent to work, also one that no person wrote. A command such as /exit does not, nor a summary.
  if (asked || note || (text && !r.isCompactSummary && !text.startsWith('<'))) { f.over = ''; if (!f.turn) busyAt(f, t); }
  if (note) ended(f, text, t);
}

// What the person wrote, without what the tools added around it.
function request(text) {
  const command = /<command-name>\s*\/?(.+?)\s*<\/command-name>[\s\S]*?<command-args>([\s\S]*?)<\/command-args>/.exec(text);
  if (command) return command[2].trim().split(/\s+/).length > 2 ? clip(`/${command[1]} ${command[2]}`, 600) : '';
  const own = text.replace(/<system-reminder>[\s\S]*?<\/system-reminder>/g, '').replace(/\[Image[^\]]*\]/g, '').replace(/<\/?pasted_content[^>]*>/g, ' ').trim();
  return /^(<|This session is being continued|Caveat:)/.test(own) ? '' : clip(plain(own) || own, 600);
}

function said(f, r, t) {
  busyAt(f, t);
  const m = r.message ?? {}, u = m.usage, real = m.model && !m.model.startsWith('<'), blocks = Array.isArray(m.content) ? m.content : [];
  if (real) { f.model = m.model; f.effort = r.effort ?? f.effort; if (u) f.context = (u.input_tokens ?? 0) + (u.cache_read_input_tokens ?? 0) + (u.cache_creation_input_tokens ?? 0); }
  for (const b of blocks) {
    if (b.type === 'text' || (b.type === 'thinking' && r.staysIfReplyIsCut)) { const text = clip(plain(b.text ?? b.thinking), 600); if (text) f.says = { t, text }; } // so marked, thinking is a word to the person. Other thinking is never shown
    if (b.type === 'tool_use') began(f, b, t);
  }
  // Every piece of the last message says that the turn ends. The thinking comes first, the words up to half a minute later.
  f.over = m.stop_reason === 'end_turn' && blocks.some((b) => b.type === 'text') ? 'answered' : '';
  if (f.over) f.turn = null;
}

function began(f, { id, name, input }, t) {
  const act = { id, t, ...describe(name, input) };
  f.acts.push(act); f.open.set(id, act);
  if (f.acts.length > KEEP) f.acts.shift();
  act.server ? count(f.servers, act.server) : count(f.tools, name);
  if (act.skill) count(f.skills, act.skill);
  if (act.target) touched(f, act.target, act.kind === 'change' ? 'edits' : 'reads', t);
  if (act.kind === 'ask') act.ask = { t, questions: (input.questions ?? [{ question: 'Do you agree with this plan?' }]).map((q) => ({ question: clip(plain(q.question), 400), options: (q.options ?? []).map((o) => clip(plain(o.label), 120)) })) };
  const path = input?.file_path, shell = input?.command && planInCommand(input.command, f.cwd);
  const plan = isPlan(path) ? { path: tidy(path), how: name === 'Read' ? READ : WROTE, text: input.content ?? input.new_string } : shell && { ...shell, text: input.command };
  if (plan) used(f, plan.path, plan.how);
  if (plan?.how > READ) f.marks.set(id, () => stamp(f, plan.path, plan.text, t));
  if (/(^|__)(TodoWrite|update_plan)$/.test(name)) listed(f, input, t);
}
function touched(f, path, what, t) { const x = f.files.get(path) ?? { path, reads: 0, edits: 0 }; x[what]++; x.last = t; f.files.set(path, x); return x; }

// The progress files it used, the best one first: one that it wrote, then one that a script of it names, then one that it
// only read. Among those its own in .progress/ comes before a shared one of the project, and a newer one before an older one.
const used = (f, file, how) => { const had = f.plans.get(file) ?? 0; f.plans.delete(file); f.plans.set(file, Math.max(had, how)); };
export const plansOf = (f, least) => [...f.plans].reverse().filter(([, how]) => how >= least).sort(([a, x], [b, y]) => y - x || isOwnPlan(b) - isOwnPlan(a)).map(([file]) => file);
// When a step was started or finished: the moment the agent wrote it down. It counts once the tool has done its work.
function stamp(f, path, text, t) {
  const steps = f.steps.get(tidy(path)) ?? new Map(); f.steps.set(tidy(path), steps);
  for (const [name, state] of stepsIn(String(text ?? ''), steps)) {
    const had = steps.get(name);
    if (had?.state !== state) steps.set(name, state === 'done' ? { ...had, state, doneAt: t } : state === 'todo' ? { state } : { state, startedAt: had?.startedAt ?? t });
  }
}

// A to-do list that the agent keeps with a tool: the whole list, or only what moved.
const SAID = { completed: 'done', in_progress: 'now' };
function listed(f, input, t) {
  const items = input?.todos ?? input?.items, was = f.list?.steps ?? [], live = was.findIndex((s) => s.state === 'now');
  const states = Array.isArray(items) ? items.map((x) => SAID[x.status] ?? 'todo')
    : was.map((s, i) => input?.done?.includes(i + 1) || (input?.advance && i === live) ? 'done' : input?.start === i + 1 || (input?.advance && i === live + 1) ? 'now' : s.state);
  const texts = Array.isArray(items) ? items.map((x) => clip(plain(x.content), 240)) : was.map((s) => s.text);
  f.list = { steps: states.map((state, i) => {
    const had = was.find((s) => s.text === texts[i]);
    return { name: nameOf(texts[i]), text: texts[i], state, startedAt: state === 'todo' ? undefined : had?.startedAt ?? (state === 'now' ? t : undefined), doneAt: state === 'done' ? had?.doneAt ?? t : undefined };
  }) };
}

function finished(f, b, result, t) {
  const act = f.open.get(b.tool_use_id), mark = f.marks.get(b.tool_use_id);
  f.open.delete(b.tool_use_id); f.marks.delete(b.tool_use_id);
  if (!b.is_error) mark?.();
  if (!act) return;
  if (result?.backgroundTaskId || result?.isAsync) { act.behind = true; f.behind.set(act.id, act); return; } // it goes on in the background
  close(f, act, t, !b.is_error);
  if (b.is_error) { if (act.kind === 'change' && act.target) f.files.get(act.target).edits--; return; }
  changed(f, result, act, t);
}
function close(f, act, t, ok) {
  act.end = t; act.ok = ok;
  if (act.kind === 'check' && ok != null) { f.checks[ok ? 'ok' : 'failed']++; f.checks.last = { label: act.label, ok }; }
}
// A background command or helper came back.
function ended(f, text, t) {
  const act = f.behind.get(/<tool-use-id>([^<]+)</.exec(text)?.[1]), status = /<status>([^<]+)</.exec(text)?.[1];
  if (act) { f.behind.delete(act.id); close(f, act, t, status === 'completed' ? true : status === 'failed' ? false : undefined); }
}

// ---- The code that changed -------------------------------------------------------------------------
const SECRET_FILE = /(^|\/)(\.env[^/]*|[^/]*(credentials?|secrets?)[^/]*|[^/]+\.(pem|key|pfx|p12)|id_(rsa|ed25519)[^/]*)$/i;
const safe = (line) => hide(line.slice(0, 5000)).slice(0, 200);

function changed(f, r, act, t) {
  if (!r || typeof r !== 'object') return;
  if (act.kind === 'change' && act.target) {
    const isNew = r.type === 'create' || (!r.structuredPatch?.length && r.content != null && !r.originalFile);
    if (isNew) f.files.get(act.target).isNew = true;
    show(f, act.target, isNew ? [String(r.content ?? '').replace(/\n$/, '').split('\n').map((l) => `+${l}`)] : (r.structuredPatch ?? []).map((k) => k.lines), t);
  }
  // Files that a shell command changed.
  const d = r.bashEditDiff;
  if (!d) return;
  for (const x of d.files ?? []) {
    if (isPlan(x.filePath)) { used(f, tidy(x.filePath), WROTE); stamp(f, x.filePath, x.hunks.flatMap((k) => k.lines).filter((l) => l[0] === '+').map((l) => l.slice(1)).join('\n'), t); if (isOwnPlan(x.filePath)) continue; }
    const path = tidy(x.filePath); touched(f, path, 'edits', t); show(f, path, x.hunks.map((k) => k.lines), t);
  }
  const shown = new Set((d.files ?? []).map((x) => tidy(x.filePath)));
  for (const p of d.changedFiles ?? []) if (/^([a-z]:)?[\\/]/i.test(p) && !shown.has(tidy(p)) && !isOwnPlan(p)) touched(f, tidy(p), 'edits', t);
  for (const p of d.createdFiles ?? []) { const x = f.files.get(tidy(p)); if (x) x.isNew = true; }
}
// lines: "-old" and "+new" in the order of the file, with "" between two places in it.
function show(f, path, hunks, t) {
  const lines = [];
  for (const hunk of hunks) { let gap = lines.length > 0; for (const l of hunk) { if (l[0] !== '-' && l[0] !== '+') { gap = lines.length > 0; continue; } if (gap) lines.push(''); gap = false; lines.push(l[0] + safe(l.slice(1))); } }
  if (!lines.length) return;
  const own = SECRET_FILE.test(path);
  f.touch = { t, path, lines: own ? [] : lines.slice(0, CODE_LINES), more: own ? 0 : Math.max(0, lines.filter(Boolean).length - lines.slice(0, CODE_LINES).filter(Boolean).length), ...(own && { hidden: true }) };
}
