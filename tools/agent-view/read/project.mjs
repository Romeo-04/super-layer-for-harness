// Facts about the folder an agent works in: what git says about its files, and the rule files in it.
import { execFile } from 'node:child_process';
import { promises as fs } from 'node:fs';
import { homedir } from 'node:os';
import path from 'node:path';
import { tidy } from './text.mjs';

// Read-only: no lock files, and no helper programs that a repository could name in its settings.
const git = (cwd, ...args) => new Promise((ok) => execFile('git', ['--no-optional-locks', '-c', 'core.fsmonitor=false', '-c', 'core.quotePath=false', '-C', cwd, ...args], { windowsHide: true, timeout: 8000, maxBuffer: 8e6 }, (e, out) => ok(e ? '' : out)));

// Both lists name a file from the root of the repository. A new folder is listed as one line that ends in "/".
export const parseStatus = (text) => text.split('\n').filter(Boolean).map((l) => ({ path: l.slice(3).replace(/^.* -> /, '').replace(/^"|"$/g, ''), isNew: /^(\?\?|A)/.test(l) }));
export const parseNumbers = (text) => new Map(text.split('\n').filter(Boolean).map((l) => { const [added, removed, name] = l.split('\t'); return [name, { added: Number(added) || 0, removed: Number(removed) || 0 }]; }));

export function projectReader() {
  const known = new Map();
  async function look(cwd, c) {
    c.root ??= tidy((await git(cwd, 'rev-parse', '--show-toplevel')).trim());
    const [status, numbers] = c.root ? await Promise.all([git(cwd, 'status', '--porcelain'), git(cwd, 'diff', 'HEAD', '--numstat', '--no-ext-diff', '--no-textconv', '--no-renames')]) : ['', ''];
    const lines = parseNumbers(numbers), found = parseStatus(status), full = (p) => `${c.root}/${p}`.toLowerCase();
    c.changed = new Map(found.map((x) => [full(x.path), { ...(x.isNew && { isNew: true }), ...lines.get(x.path) }]));
    c.fresh = found.filter((x) => x.isNew && x.path.endsWith('/')).map((x) => full(x.path));
    c.rules = await rulesIn(c.root || cwd);
    c.ready = true;
  }
  // Gives what is known now. A new look runs beside it and shows at the next reading.
  return function project(cwd, busy) {
    if (!cwd) return { ready: true };
    const c = known.get(cwd) ?? { at: 0 }, now = Date.now(); known.set(cwd, c);
    if (!c.looking && now - c.at > (busy ? 6e3 : 60e3)) { c.at = now; c.looking = look(cwd, c).catch(() => {}).finally(() => { c.looking = null; }); }
    return c;
  };
}
export const inGit = (p, file) => { const key = file.toLowerCase(); return p.changed?.get(key) ?? (p.fresh?.some((d) => key.startsWith(d)) ? { isNew: true } : {}); };

// The rule files of a project, for a transcript that does not list what was loaded.
async function rulesIn(root) {
  const found = new Set();
  for (const name of ['CLAUDE.md', 'AGENTS.md', 'CLAUDE.local.md']) {
    const file = path.join(root, name), text = await fs.readFile(file, 'utf8').catch(() => null);
    if (text == null) continue;
    found.add(tidy(file));
    for (const m of text.matchAll(/^@(\S+)$/gm)) found.add(tidy(path.resolve(root, m[1].replace(/^~/, homedir()))));
  }
  return [...found].map((p) => ({ path: p, scope: 'this project' }));
}
