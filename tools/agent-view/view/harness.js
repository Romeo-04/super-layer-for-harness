// What each part of the harness holds, in plain words. Nothing is drawn here: the Map shows what these functions say.
import { allDone, base, finished, isLive, many, standing, stepsOf } from './parts.js';

// The parts in the order in which they stand on the wall: what the agent was told, and what it can use.
export const TOLD = [['you', 'You'], ['rules', 'Rules and skills'], ['plan', 'Plan']];
export const USES = [
  ['tools', 'Tools', 'Built-in actions it can take'],
  ['files', 'Files', 'The code it reads and changes'],
  ['checks', 'Checks', 'Tests and builds that prove the work'],
  ['servers', 'Servers', 'Outside tools, connected through MCP'],
  ['helpers', 'Helpers', 'Agents it sends off with their own task'],
  ['hooks', 'Hooks', 'Programs that run by themselves'],
];

// The part that an action uses.
export function partOf(act) {
  if (!act) return '';
  if (act.kind === 'ask') return 'you';
  if (act.server) return 'servers';
  if (act.skill) return 'rules';
  if (act.kind === 'delegate') return 'helpers';
  if (act.kind === 'check') return 'checks';
  if (act.kind === 'guide') return act.tool === 'ToolSearch' ? 'tools' : 'plan';
  return act.target ? 'files' : 'tools';
}

const WHEN = { SessionStart: 'At the start', SessionEnd: 'At the end', UserPromptSubmit: 'When you write', PreToolUse: 'Before an action', PostToolUse: 'After an action', PostToolBatch: 'After a group of actions', PostToolUseFailure: 'After a failed action', PermissionRequest: 'When it needs permission', Notification: 'When it calls you', SubagentStart: 'When a helper starts', SubagentStop: 'When a helper stops', Stop: 'When it stops', PreCompact: 'Before it shortens its memory', PostCompact: 'After it shortened its memory' };
const when = (event) => WHEN[event] ?? event.replace(/([a-z])([A-Z])/g, (_, a, b) => `${a} ${b.toLowerCase()}`);
// Equal names become one. The one with the highest number stands first.
const summed = (pairs) => [...pairs.reduce((m, [name, n]) => m.set(name, (m.get(name) ?? 0) + n), new Map())].sort((a, b) => b[1] - a[1]);
const total = (pairs) => pairs.reduce((n, [, k]) => n + k, 0);
const sums = (...pairs) => pairs.filter(([n]) => n).map((pair) => pair.join(' ')).join(', ');
const some = (list, most, to) => ({ items: list.slice(0, most).map(to), more: Math.max(0, list.length - most) });
const counted = ([name, n]) => ({ key: name, name, detail: String(n) });

function ruleList(rules) {
  const files = new Map();
  for (const { path, scope } of rules) { const f = files.get(base(path)) ?? { n: 0, where: new Set() }; f.n++; f.where.add(scope); files.set(base(path), f); }
  return [...files].map(([name, { n, where }]) => ({ key: name, name, detail: `${n > 1 ? `${n} files, ` : ''}${[...where].join(' and ')}` }));
}

function planPart(a) {
  const steps = stepsOf(a), file = a.plan?.file && base(a.plan.file);
  if (!a.plan) return { note: 'Its progress file', none: 'No plan yet. Ask it to keep one, and its steps show up here.' };
  if (!steps.length) return { note: file ?? 'Its progress file', text: a.plan.title ?? a.plan.goal ?? 'Notes, without steps' };
  return { note: file ?? 'Its progress file', steps, ...(allDone(a) ? { head: finished(steps.length), text: a.plan.goal } : { head: `Step ${standing(a) + 1} of ${steps.length}`, text: steps[standing(a)].text }) };
}

// Every part has: sum (how much), items ({ key, name, detail }), more (how many have no room), and none (the words for
// an empty part). helpers: the agents that this one sent off.
export function contents(a, helpers = []) {
  const { rules, skills, servers, tools, checks, hooks, files } = a.harness;
  const known = summed(Object.entries(skills).map(([k, n]) => [k.split(':').pop(), n])).map(([k]) => k), used = summed(Object.entries(tools)), outside = summed(Object.entries(servers));
  const proof = a.acts.findLast((x) => x.kind === 'check' && !x.end), fired = summed(hooks.map((x) => [when(x.event), x.runs])), broke = hooks.reduce((n, x) => n + x.failed, 0);
  const busy = helpers.filter(isLive), rest = helpers.filter((k) => !isLive(k)).sort((x, y) => y.last - x.last), ended = rest.filter((k) => k.status === 'done').length;
  return {
    you: { note: a.status === 'needs' ? 'It waits for your answer' : a.kind === 'sub' ? 'From the agent that sent it' : 'What you asked for', text: a.request, none: a.kind === 'sub' ? 'Its task is not in its file yet' : 'No message yet' },
    rules: { note: 'Rules are always on. Skills open when needed.', ...some(ruleList(rules), 4, (x) => x), text: known.length ? `Skills it opened: ${known.slice(0, 6).join(', ')}${known.length > 6 ? ` and ${known.length - 6} more` : ''}` : '', none: known.length ? '' : 'No rules and no skills' },
    plan: planPart(a),
    tools: { sum: used.length ? many(total(used), 'use') : '', ...some(used, 5, counted), none: 'None used yet' },
    files: { sum: sums([files.changed, 'changed'], [files.read, 'read']), ...some(a.files, 3, (f) => ({ key: f.path, name: base(f.path), detail: f.isNew ? 'new' : f.added || f.removed ? `+${f.added ?? 0} −${f.removed ?? 0}` : '' })), none: 'No file yet' },
    checks: { sum: sums([checks.ok, 'passed'], [checks.failed, 'failed']), items: [], more: 0, text: proof ? `Now: ${proof.label}` : checks.last && `Last: ${checks.last.label}, ${checks.last.ok ? 'passed' : 'failed'}`, none: 'Nothing is checked yet' },
    servers: { sum: outside.length ? many(total(outside), 'use') : '', ...some(outside, 4, counted), none: 'None used yet' },
    helpers: { sum: sums([busy.length, 'working'], [ended, 'finished'], [rest.length - ended, 'closed']), items: [...busy, ...rest].slice(0, 2), more: Math.max(0, helpers.length - 2), none: 'It works alone' },
    hooks: { sum: hooks.length ? `${many(total(fired), 'run')}${broke ? `, ${broke} failed` : ''}` : '', ...some(fired, 4, counted), none: 'None has run' },
  };
}

// How the agent works, for the middle of the Map.
const MODES = { default: 'Asks before it changes something', acceptEdits: 'Edits files without asking', plan: 'Only plans, changes nothing', bypassPermissions: 'Acts without asking', dontAsk: 'Does only what you allowed before', auto: 'Asks when an action looks risky' };
const EFFORT = { low: 'Low effort', medium: 'Medium effort', high: 'High effort', xhigh: 'Very high effort', max: 'Highest effort' };
export const manner = (a) => [EFFORT[a.effort], MODES[a.mode]].filter(Boolean);
// over: the action has ended, and the next one has not begun.
export function means(act, over) {
  if (!act) return 'No tool in use';
  return act.skill ? (over ? 'Just opened a skill' : 'Opens a skill') : `${over ? 'Just used' : 'Uses'} the ${act.server ? `${act.server} server` : `${act.tool} tool`}`;
}
