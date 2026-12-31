// The plan of an agent is the progress file it keeps. Three kinds are read:
//   checkboxes   "- [x] done", "- [>] now", "- [!] blocked", "- [ ] to do" (templates/progress.md)
//   a ledger     .superpowers/sdd/{plan}/progress.md, with the steps in the plan file it names
//   free text    no steps, so its first list is shown as notes
import { existsSync, promises as fs } from 'node:fs';
import { homedir } from 'node:os';
import path from 'node:path';
import { plain, tidy } from './text.mjs';

export const isOwnPlan = (p) => /[\\/]\.progress[\\/][^\\/]+\.md$/i.test(p ?? '') || /[\\/]\.superpowers[\\/]sdd[\\/].*progress\.md$/i.test(p ?? '');
export const isPlan = (p) => isOwnPlan(p) || /(^|[\\/])progress[^\\/]*\.md$/i.test(p ?? '');

// An agent can also keep its progress file through the shell. Such a file is often ignored by git, so the
// transcript does not list it as a changed file. The path then stands only in the command.
// how: WROTE when the command writes to this very file, NAMED when it writes and this file is named in it, else READ.
export const WROTE = 3, NAMED = 2, READ = 1;
const FILE = String.raw`(?:\.progress[\\/][\w.-]+|\.superpowers[\\/]sdd[\\/][\w.\\/-]*progress|(?<![\w.-])progress[\w-]*)\.md\b`;
const PATH = new RegExp(String.raw`["']((?:~|[a-z]:)?[\\/][^"'\n]*${FILE})|(?:^|[\s"'=>(])((?:~|[a-z]:)?[\w.\\/-]*${FILE})`, 'i'); // only a whole path in quotes can hold a space
const SED = String.raw`\b(?:sed|perl)\b(?:(?!&&).)* -(?:\w{0,3}i\w{0,4}|-in-place)\b`, PUT = String.raw`\b(?:set-content|add-content|out-file)\b`;
const WRITES = new RegExp(String.raw`(?:>|\btee\b(?: -a)?)\s*(?:"[^"\n]*|'[^'\n]*|[^\s"'<>|;&]*)${FILE}|${SED}(?:(?!&&).)*${FILE}|${PUT}[^|;]*${FILE}`, 'i'), NAMES = new RegExp(String.raw`${SED}|\bwrite|${PUT}`, 'i');
export function planInCommand(command, cwd = '.') {
  const hit = PATH.exec(command), at = hit?.[1] ?? hit?.[2];
  if (!at) return;
  const full = (p) => tidy(p.replace(/^["']|["']$/g, '').replace(/^~/, homedir())), into = /^\s*cd\s+("[^"]*"|'[^']*'|\S+)/.exec(command)?.[1] ?? '.';
  return { path: tidy(path.resolve(tidy(cwd), full(into), full(at))), how: WRITES.test(command) ? WROTE : NAMES.test(command) ? NAMED : READ };
}

const STATE = { x: 'done', '>': 'now', '!': 'blocked', '~': 'now', ' ': 'todo' };
const BOX = /^(\s*)(?:[-*+]|\d+[.)])\s+\[([ xX>!~])\]\s+(.+?)\s*$/;
const TASK = /^\W*Task (\d+)\W+(complete|completed|done|blocked|in progress|started)\b/i; // the word must follow the number: a ruling can say "done" too
export const nameOf = (text) => text.replace(/[*_`]/g, '').replace(/\s+/g, ' ').trim().toLowerCase();

// The step that one line of a progress file speaks about, or nothing.
export function stepIn(line) {
  const box = BOX.exec(line);
  if (box) return { name: nameOf(box[3]), text: box[3], state: STATE[box[2].toLowerCase()], deep: box[1].length };
  const task = TASK.exec(line);
  return task && { name: `task ${task[1]}`, state: /blocked/i.test(task[2]) ? 'blocked' : /complete|done/i.test(task[2]) ? 'done' : 'now' };
}

// What a tool wrote about the steps: name -> state. Whole lines of the file, or a command that changes a line of it:
//   sed -i 's/- \[>\] Draw/- [x] Draw/'     replace('- [>] Draw it', '- [x] Draw it')     echo "Task 2: complete" >> ...
// A command can cut a name short, and can hold the old words before the new ones. known: the steps so far.
const MARK = /\[([ xX>!~])\] ((?:[^"'`\\/|;]|\b'\b)+)/g;
export function stepsIn(text, known) {
  const marks = new Map(), said = new Map();
  for (const line of text.split(/\r?\n/)) {
    const found = [...line.matchAll(MARK)], own = stepIn(line);
    if (!found.length) { for (const s of own ? [own] : line.split(/["']/).map(stepIn)) if (s) said.set(s.name, s.state); continue; }
    for (const [, sign, words] of found) {
      const cut = nameOf(words), whole = found.length === 1 && own?.name, name = whole && (known.has(whole) || !known.has(cut)) ? whole : cut, state = STATE[sign.toLowerCase()];
      if (name) marks.set(name, { from: marks.get(name)?.from ?? state, state });
    }
  }
  for (const [name, { from, state }] of marks) {
    const like = known.has(name) ? [name] : [...known.keys()].filter((k) => k.startsWith(name)), was = (k) => known.get(k).state;
    said.set(like.find((k) => (from === state ? was(k) !== state : was(k) === from)) ?? like[0] ?? name, state);
  }
  return said;
}

const field = (text, name) => plain(new RegExp(`^\\W*${name}\\W*:\\W*(.+)$`, 'mi').exec(text)?.[1] ?? '') || undefined;
const part = (text, ...names) => { for (const n of names) { const hit = new RegExp(`^##+ ${n}\\b.*$`, 'mi').exec(text); if (hit) return text.slice(hit.index + hit[0].length).split(/^##? /m)[0]; } return ''; };
const items = (text) => (text.match(/^\s{0,3}(?:[-*+]|\d+[.)])\s+.+$/gm) ?? []).map((l) => plain(l.replace(/^\s*(?:[-*+]|\d+[.)])\s+(\[.\]\s+)?/, '')));

// "42", "#42 Two people hold one seat" and an address that ends in /issues/42 all name issue 42.
export function issueIn(text) {
  const hit = /(?:#|\/(?:issues|pull)\/|^\s*)(\d{1,7})\b[\s:,.)-]*(.*)$/.exec(text ?? '');
  return hit ? { number: hit[1], title: hit[2].replace(/^https?:\S+/, '').replace(/^\((.*)\)$/, '$1').trim() || undefined } : undefined;
}

// text: the progress file. planText: the plan file, for a ledger.
export function parsePlan(text, planText = '') {
  const lines = text.split(/\r?\n/), title = plain(/^# (.+)$/m.exec(text)?.[1]) || undefined;
  let steps = [];
  if (/^# SDD ledger/i.test(text)) {
    const said = new Map(lines.map(stepIn).filter(Boolean).map((s) => [s.name, s.state]));
    steps = [...planText.matchAll(/^#{2,4} Task (\d+)\s*[:.–-]\s*(.+?)\s*$/gm)].map((m) => ({ name: `task ${m[1]}`, text: plain(m[2]), state: said.get(`task ${m[1]}`) ?? 'todo' }));
    return { title, goal: field(planText, 'Goal'), steps: walk(steps), log: lines.filter((l) => /^[-*]?\s*[A-Z][\w ]+: /.test(l)).map((l) => plain(l.replace(/^[-*]\s*/, ''))), notes: [] };
  }
  const own = part(text, 'Plan', 'Steps', 'Tasks'), boxes = (/\[[ xX>!~]\]/.test(own) ? own.split(/\r?\n/) : lines).map(stepIn).filter((s) => s?.text), edge = Math.min(...boxes.map((s) => s.deep));
  steps = boxes.filter((s) => s.deep === edge).map(({ name, text: t, state }) => ({ name, text: plain(t), state }));
  const log = items(part(text, 'Log', 'Notes', 'Decisions'));
  // A handover file has no steps: show the first list in it instead.
  const notes = steps.length ? [] : text.split(/^## /m).slice(1).map((x) => ({ title: plain(x.split('\n')[0]), items: items(x) })).filter((x) => x.items.length).slice(0, 1);
  return { title, goal: field(text, 'Goal'), issue: issueIn(field(text, 'Issue')), steps: walk(steps), log, notes };
}
// A plan with finished steps and none marked as current is on its first unfinished step.
function walk(steps) {
  if (steps.some((s) => s.state === 'done') && !steps.some((s) => s.state === 'now' || s.state === 'blocked')) { const next = steps.find((s) => s.state === 'todo'); if (next) next.state = 'now'; }
  return steps;
}

// A path from a command can start from the wrong folder. The file is then in a folder above it.
function place(file) {
  if (existsSync(file)) return file;
  const own = /[\\/]\.progress[\\/][^\\/]+$/.exec(file); if (!own) return null;
  for (let dir = file.slice(0, own.index), up; (up = path.dirname(dir)) !== dir; dir = up) if (existsSync(up + own[0])) return up + own[0];
  return null;
}

// Reads a progress file again only when it changed, and remembers when each step changed while it was watched.
export function planReader() {
  const known = new Map();
  return async function read(given) {
    const file = place(given); if (!file) return null;
    let at; try { at = (await fs.stat(file)).mtimeMs; } catch { return null; }
    const had = known.get(file);
    if (had?.at === at) return had.plan;
    const text = await fs.readFile(file, 'utf8').catch(() => ''), named = /^# SDD ledger.*?plan:\s*(.+?)\s*$/mi.exec(text)?.[1];
    const planText = named ? await fs.readFile(path.resolve(file.replace(/[\\/]\.superpowers[\\/].*$/, ''), plain(named)), 'utf8').catch(() => '') : '';
    const plan = { file, ...parsePlan(text, planText) }, was = new Map(had?.plan.steps.map((s) => [s.name, s.state])), seen = had?.seen ?? new Map();
    if (had) for (const s of plan.steps) if (was.has(s.name) && was.get(s.name) !== s.state) seen.set(s.name, { ...seen.get(s.name), ...(s.state === 'done' ? { doneAt: at } : s.state === 'todo' ? { doneAt: undefined, startedAt: undefined } : { startedAt: at, doneAt: undefined }) });
    plan.seen = seen;
    known.set(file, { at, plan, seen });
    return plan;
  };
}
