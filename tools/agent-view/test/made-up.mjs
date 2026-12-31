// Made-up transcripts for the tests: short functions that build the records Claude Code writes.
import { mkdirSync, mkdtempSync, rmSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

export const NOW = Date.now(), at = (ago) => new Date(NOW - ago * 1e3).toISOString(); // seconds ago
const base = { cwd: 'C:\\work\\ferry', gitBranch: 'fix/42-double-booking' };
export const user = (ago, text, more) => ({ ...base, type: 'user', timestamp: at(ago), origin: { kind: 'human' }, message: { role: 'user', content: text }, ...more });
export const call = (ago, id, name, input) => ({ ...base, type: 'assistant', timestamp: at(ago), effort: 'high', message: { model: 'claude-opus-5-6', role: 'assistant', stop_reason: 'tool_use', usage: { input_tokens: 10, cache_read_input_tokens: 900, cache_creation_input_tokens: 90 }, content: [{ type: 'tool_use', id, name, input }] } });
export const result = (ago, id, toolUseResult = {}, is_error = false) => ({ ...base, type: 'user', timestamp: at(ago), message: { role: 'user', content: [{ type: 'tool_result', tool_use_id: id, content: 'text', is_error }] }, toolUseResult });
export const says = (ago, text, stop_reason = 'end_turn') => ({ ...base, type: 'assistant', timestamp: at(ago), message: { model: 'claude-opus-5-6', role: 'assistant', stop_reason, content: [{ type: 'text', text }] } });
export const lines = (records) => records.map((r) => `${JSON.stringify(r)}\n`).join('');

// A Claude Code folder with sessions in it. A session: { id, pid, status, name, records, ago, helpers }
export function madeUpHome(sessions) {
  const home = mkdtempSync(path.join(tmpdir(), 'agent-view-')), write = (file, text, ago = 0) => { mkdirSync(path.dirname(file), { recursive: true }); writeFileSync(file, text); utimesSync(file, NOW / 1e3 - ago, NOW / 1e3 - ago); return file; };
  sessions.forEach(({ id, pid, records = [], ago = 0, helpers = [], ...entry }, i) => {
    const place = path.join(home, 'projects', 'C--work-ferry');
    if (pid) write(path.join(home, 'sessions', `${pid}${i}.json`), JSON.stringify({ pid, sessionId: id, cwd: 'C:\\work\\ferry', startedAt: NOW - 3600e3, status: 'idle', updatedAt: NOW, ...entry }));
    write(path.join(place, `${id}.jsonl`), lines(records), ago);
    for (const h of helpers) { write(path.join(place, id, 'subagents', `agent-${h.id}.jsonl`), lines(h.records), h.ago); write(path.join(place, id, 'subagents', `agent-${h.id}.meta.json`), JSON.stringify(h.meta), h.ago); }
  });
  return { home, write, remove: () => rmSync(home, { recursive: true, force: true }) };
}
