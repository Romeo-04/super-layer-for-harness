// One tool call becomes one action in plain words: its kind, a label, and the file it is about.
import { isOwnPlan } from './plan.mjs';
import { clip, tidy } from './text.mjs';

// A check counts only when it is what runs, not when a command merely mentions one.
const CHECKS = /(^|[;&|(]\s*)((npx|pnpm|yarn|bun|npm|run|uv|python3?|-m|timeout \d+|node|cargo|go|dotnet)\s+)*(--test|test(?! +-)|vitest|jest|pytest|playwright|tsc|eslint|ruff|mypy|build|lint|typecheck|check|\S*ui-check\.mjs)\b/im;

// The command itself can hold a secret, so the page gets its description, or else only the name of the program.
function command({ description, command: text = '' }) {
  const rest = text.replace(/^\s*cd\s+("[^"]*"|'[^']*'|\S+)\s*(&&|;)\s*/, '').trim(), program = rest.split(/\s+/).find((w) => !w.includes('=')) ?? '';
  return [CHECKS.test(text) ? 'check' : 'run', clip(description, 110) || `Running ${/^[\w./\\:-]{1,60}$/.test(program) ? tidy(program).split('/').pop() : 'a command'}`];
}

const file = (kind, label) => (i) => [kind, label, i.file_path ?? i.notebook_path];
const search = (i) => ['read', `Searching for "${clip(i.pattern, 40)}"`];
const helper = (i) => ['delegate', `Handing over: ${clip(i.description, 80)}`];
const TOOLS = {
  Read: file('read', 'Reading'), Write: file('change', 'Writing'), Edit: file('change', 'Editing'), NotebookEdit: file('change', 'Editing'),
  Grep: search, Glob: search, Bash: command, PowerShell: command, Agent: helper, Task: helper,
  SendMessage: () => ['delegate', 'Messaging a helper'], Skill: (i) => ['guide', `Loading the ${clip(i.skill, 40)} skill`], ToolSearch: () => ['guide', 'Loading tools'],
  AskUserQuestion: () => ['ask', 'Asking you a question'], ExitPlanMode: () => ['ask', 'Asking you to approve its plan'],
  WebSearch: (i) => ['read', `Searching the web: ${clip(i.query, 70)}`], WebFetch: () => ['read', 'Reading a web page'],
  TaskOutput: () => ['read', 'Reading what a background command printed'], TaskStop: () => ['run', 'Stopping a background command'], Monitor: () => ['run', 'Watching a background command'],
};
const BROWSER = {
  navigate: 'Opening a page in the browser', click: 'Clicking in the browser', type: 'Typing in the browser', fill_form: 'Filling a form in the browser', form_input: 'Filling a form in the browser', press_key: 'Pressing a key in the browser',
  snapshot: 'Reading the page in the browser', read_page: 'Reading the page in the browser', get_page_text: 'Reading the page in the browser', take_screenshot: 'Taking a screenshot', find: 'Finding something on the page',
  evaluate: 'Running a script in the browser', run_code_unsafe: 'Running a script in the browser', javascript_tool: 'Running a script in the browser', computer: 'Using the browser', resize: 'Resizing the browser', wait_for: 'Waiting for the page',
  console_messages: 'Reading the browser console', read_console_messages: 'Reading the browser console', network_requests: 'Reading network requests', read_network_requests: 'Reading network requests',
  tabs: 'Checking the browser tabs', tabs_context: 'Checking the browser tabs', tabs_create: 'Opening a browser tab', close: 'Closing the browser', emulate_media: 'Switching the page theme',
};
const LOOKS = /^(get|list|read|search|find|fetch|query|describe)|snapshot|screenshot|console|network|text/;

// "plugin_design_figma" is the server figma of a plugin; "claude_ai_Google_Drive" is a connector of the account.
export const serverName = (s) => s.startsWith('plugin_') ? s.split('_').slice(2).join(' ') || s : s.replace(/^claude_ai_/, '').replaceAll('_', ' ');

export function describe(name, input = {}) {
  const act = ([kind, label, target], more) => target ? isOwnPlan(target) ? { kind: 'guide', label: kind === 'change' ? 'Updating its plan' : 'Reading its plan', tool: name } : { kind, label, target: tidy(target), tool: name } : { kind, label, tool: name, ...more };
  if (TOOLS[name]) return act(TOOLS[name](input), name === 'Skill' ? { skill: clip(input.skill, 60) } : {});
  const mcp = /^mcp__(.+?)__(.+)$/.exec(name);
  if (!mcp) return act(['run', `Using ${name}`]);
  const server = serverName(mcp[1]), what = mcp[2].replace(/^browser_/, '').replace(/_mcp$/, ''), browser = /playwright|chrome|browser/i.test(server) && BROWSER[what];
  return act([LOOKS.test(what) ? 'read' : 'run', browser || `${server}: ${what.replaceAll(/[_-]/g, ' ')}`], { server });
}
