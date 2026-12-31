// Made-up agents. They play one story from start to end, so every state can be seen without a real run.
// The story is a function of time: ?demo plays it, ?demo&at=20 stands still at second 20.
const C = 'C:/work/ferry-booking', MIN = 60e3;
const STEPS = ['Read how a booking is saved', 'Write a test that shows the bug', 'Lock the seat while someone books it', 'Show a taken seat in the calendar', 'Run every test', 'Have the lock reviewed', 'Open the pull request'];
const RULES = [{ path: 'CLAUDE.md', scope: 'every project' }, { path: 'AUTHORITY.md', scope: 'every project' }, { path: 'AGENTS.md', scope: 'this project' }];
const TOOL = { read: 'Read', change: 'Edit', check: 'Bash', run: 'Bash', delegate: 'Agent', ask: 'AskUserQuestion', guide: 'Edit' };
// second the action starts, how long it takes, what it is, the lines it changed, false when it failed, and a tool of its own
const STORY = [
  [0, 2.4, 'read', 'Reading', `${C}/src/seats/lock.ts`],
  [2.6, 3, 'change', 'Editing', `${C}/src/seats/lock.ts`, ['-  await saveBooking(seat, person)', '+  await lockSeat(seat, async (tx) => {', '+    await saveBooking(tx, seat, person)', '+  })']],
  [6, 3, 'check', 'Run the booking tests', null, null, false],
  [9.4, 2.4, 'change', 'Editing', `${C}/src/seats/lock.ts`, ['-  const row = await tx.seat(id)', '+  const row = await tx.seat(id, { forUpdate: true })']],
  [12, 2.2, 'check', 'Run the booking tests'],
  [14.6, 1.2, 'guide', 'Updating its plan'],
  [16.4, 1.8, 'read', 'Reading', `${C}/src/calendar/Week.tsx`],
  [18.4, 9.4, 'delegate', 'Handing over: Review the seat lock for security'],
  [19.2, 3.2, 'change', 'Editing', `${C}/src/calendar/Week.tsx`, ['-    <Seat id={seat.id} />', '+    <Seat id={seat.id} taken={seat.heldBy !== me} />']],
  [23, 2.6, 'run', 'Taking a screenshot', null, null, true, { tool: 'browser_take_screenshot', server: 'playwright' }],
  [28.8, 4.6, 'check', 'Run every test'],
  [33.7, 1.4, 'guide', 'Loading the code-review skill', null, null, true, { tool: 'Skill', skill: 'code-review' }],
  [35.4, 1.6, 'read', 'Reading', `${C}/src/seats/lock.test.ts`],
  [37.4, 6.6, 'ask', 'Asking you a question'],
  [44.6, 1.8, 'change', 'Writing', `${C}/src/seats/switch.ts`, ["+export const seatLock = flag('seat-lock', { ferries: ['north'] })"]],
  [48.2, 3, 'run', 'Push the branch'],
];
const TURNS = [0, 15.2, 28, 34.4, 47.4, 53]; // the story opens in step 3; then when step 4, 5, 6, 7 start, and when all are done
export const LENGTH = 62;
const SAYS = [[0, 'The test shows that two people can hold the same seat. A lock on the seat row fixes the cause, not only the calendar.'], [9.2, 'One booking test still fails: the row is read before it is locked. I will read it with the lock.'], [15.2, 'Two bookings for one seat now give one booking and one clear message. Next, the calendar.'], [28, 'The reviewer found no way around the lock. A taken seat now shows as taken for everyone else.'], [34.4, 'All 212 tests pass. The review suggests a slow start, so I need your choice.'], [44.2, 'Thanks. The lock starts on the north ferries only.'], [53, 'The pull request is open. Two people can no longer book the same seat.']];

export function demo(t, now = Date.now()) {
  t = Math.min(t, LENGTH);
  const t0 = now - t * 1e3, at = (s) => t0 + s * 1e3;
  const act = ([s, len, kind, label, target, lines, ok, via], i, list, end = t) => ({ id: `${label}${s}`, t: at(s), end: s + len <= end ? at(s + len) : undefined, ok: s + len <= end ? ok !== false : undefined, kind, label, target: target ?? undefined, lines, tool: TOOL[kind], ...via });
  const past = [[-2270, 1, 'guide', 'Loading the build-workflow skill', null, null, true, { tool: 'Skill', skill: 'build-workflow' }], [-2230, 2, 'read', 'Reading', `${C}/src/calendar/book.ts`], [-2190, 1, 'read', 'Searching for "bookSeat"'], [-2100, 330, 'delegate', 'Handing over: Find every place that books a seat'], [-1560, 4, 'change', 'Writing', `${C}/src/seats/lock.test.ts`], [-440, 21, 'check', 'Run the booking tests', null, null, false]];
  const acts = [...past, ...STORY].filter(([s]) => s <= t).map(act);
  const turn = TURNS.findLastIndex((s) => t >= s), step = 2 + turn, over = turn === TURNS.length - 1, asking = t >= 37.4 && t < 44;
  const ago = (minutes) => t0 - minutes * MIN, starts = [-2280, -1700, -390, ...TURNS.slice(1)];
  // begun: how many minutes ago each step began. One time more than there are steps: when the last one was done.
  const plan = (goal, begun, list) => ({ file: '.progress/plan.md', goal, log: [], notes: [], steps: list.map((text, i) => ({ text, state: i + 1 < begun.length ? 'done' : i + 1 === begun.length ? 'now' : 'todo', ...(i < begun.length && { startedAt: ago(begun[i]) }), ...(i + 1 < begun.length && { doneAt: ago(begun[i + 1]), acts: 3 + i * 2, failed: 0, files: [] }) })) });
  const mine = STEPS.map((text, i) => ({ text, state: i < step ? 'done' : i === step ? 'now' : 'todo', startedAt: i <= step ? at(starts[i]) : undefined, doneAt: i < step ? at(starts[i + 1]) : undefined, acts: i < step ? acts.filter((a) => a.t >= at(starts[i]) && a.t < at(starts[i + 1])).length : undefined, failed: i < step ? acts.filter((a) => a.t >= at(starts[i]) && a.t < at(starts[i + 1]) && a.ok === false).length : undefined, files: i < step ? [...new Set(acts.filter((a) => a.kind === 'change' && a.t >= at(starts[i]) && a.t < at(starts[i + 1])).map((a) => a.target))] : undefined }));
  // What an agent used: what is known from before the story, plus its actions up to now.
  const kit = (acts, files, { skills, servers, tools, ok = 0, failed = 0, hooks = 0 } = {}) => {
    const add = (had, keyOf) => { const all = { ...had }; for (const a of acts) { const key = keyOf(a); if (key) all[key] = (all[key] ?? 0) + 1; } return all; }, checks = acts.filter((a) => a.kind === 'check' && a.end), good = checks.filter((a) => a.ok !== false).length, changed = files.filter((f) => f.edits).length;
    return { rules: RULES, skills: add(skills, (a) => a.skill), servers: add(servers, (a) => a.server), tools: add(tools, (a) => a.server ? '' : a.tool), checks: { ok: ok + good, failed: failed + checks.length - good }, files: { changed, read: files.length - changed }, hooks: [{ event: 'SessionStart', runs: 1, failed: 0 }, { event: 'PostToolUse', runs: hooks + acts.filter((a) => a.end).length, failed: 0 }] };
  };
  // The files of an agent without a list of its own: those that its actions name.
  const touched = (list) => list.filter((a) => a.target).map((a) => ({ path: a.target, reads: a.kind === 'read' ? 1 : 0, edits: a.kind === 'change' ? 1 : 0, last: a.end ?? a.t }));
  const agent = ({ before, ...o }) => { const list = o.acts ?? [], files = o.files ?? touched(list), running = list.findLast((a) => !a.end); return { kind: 'main', cwd: C, project: 'ferry-booking', model: 'claude-opus-5-6', effort: 'high', mode: 'acceptEdits', files, acts: [], spans: [], harness: kit(list, files, before), started: now - 40 * MIN, last: now, latest: list.at(-1), now: o.status === 'working' || o.status === 'needs' ? running : undefined, touch: ((a) => a && { path: a.target, t: a.t, lines: a.lines, more: 0 })(list.findLast((a) => a.lines)), ...o }; };
  const later = (list, from) => list.map(([s, len, ...rest]) => act([s, len, ...rest], 0, 0, 1e9)).map((a, i) => ({ ...a, id: `${from}-${i}` }));
  const says = SAYS.findLast(([s]) => t >= s), kid = t >= 18.8;
  const kidActs = kid ? [[19, 3, 'read', 'Reading', `${C}/src/seats/lock.ts`], [22.4, 2.2, 'read', 'Searching for "saveBooking"'], [25, 2, 'check', 'Try two bookings at once']].filter(([s]) => s <= t).map(act).map((a) => ({ ...a, id: `kid-${a.id}` })) : [];
  const agents = [
    agent({ id: 'demo-1', paint: 0, status: over ? 'idle' : asking ? 'needs' : 'working', name: 'Fix double booking in the ferry calendar', branch: 'fix/42-double-booking', issue: { number: '42', title: 'Two people can hold the same seat' }, context: 84200, acts, request: 'Two people booked the same seat on the 9:40 ferry. Fix it.',
      before: { skills: { tdd: 1 }, servers: { playwright: 3 }, tools: { Bash: 21, Read: 11, Grep: 6, Edit: 5 }, ok: 8, failed: 1, hooks: 46 },
      says: { t: at(says[0]), text: says[1] }, plan: { file: '.progress/42-double-booking.md', goal: 'Two people can never book the same seat on the same ferry.', log: ['The calendar, the API and the import job all call bookSeat', 'The lock belongs in the seat module, not in the calendar'], notes: [], steps: mine },
      ask: asking ? { t: at(37.4), questions: [{ question: 'Turn the seat lock on for every ferry, or start with one route?', options: ['Start with the north route', 'Every ferry at once'] }] } : undefined,
      spans: [[ago(38), ago(22)], [ago(12), asking ? at(37.4) : over ? at(53) : now]], started: ago(38), last: asking ? at(37.4) : over ? at(53) : now,
      files: [{ path: `${C}/src/seats/lock.ts`, edits: t > 9.4 ? 3 : 2, reads: 1, last: at(Math.min(t, 9.4)), added: t > 9.4 ? 38 : 31, removed: 4 }, t >= 19.2 && { path: `${C}/src/calendar/Week.tsx`, edits: 1, reads: 1, last: at(19.2), added: 12, removed: 7 }, t >= 44.6 && { path: `${C}/src/seats/switch.ts`, edits: 1, reads: 0, last: at(44.6), isNew: true }, { path: `${C}/src/seats/lock.test.ts`, edits: 1, reads: 1, last: at(-1560), isNew: true }, { path: `${C}/src/calendar/book.ts`, edits: 0, reads: 2, last: at(-2230) }].filter(Boolean).sort((a, b) => b.last - a.last) }),
    agent({ id: 'demo-1a', paint: 5, kind: 'sub', parent: 'demo-1', type: 'Explore', status: 'done', name: 'Find every place that books a seat', request: 'Find every place in the code that books a seat.', model: 'claude-haiku-5-5', effort: 'low', started: at(-2100), last: at(-1770), spans: [[at(-2100), at(-1770)]], acts: later([[-2080, 2, 'read', 'Searching for "bookSeat"'], [-1990, 1, 'read', 'Reading', `${C}/src/api/book.ts`]], 'a'), says: { t: at(-1770), text: 'Three places call bookSeat: the calendar, the API and the import job.' } }),
    kid && agent({ id: 'demo-1b', paint: 1, kind: 'sub', parent: 'demo-1', type: 'lean-reviewer', status: t < 27.8 ? 'working' : 'done', name: 'Review the seat lock for security', request: 'Look for any way to save a booking without the lock. Report what you find.', model: 'claude-opus-5-6', started: at(18.8), last: at(Math.min(t, 27.8)), spans: [[at(18.8), at(Math.min(t, 27.8))]], acts: kidActs, says: { t: at(19), text: 'Looking for a way to save a booking without the lock.' }, plan: { file: '.progress/review.md', goal: 'Find any way around the lock.', log: [], notes: [], steps: ['Read the change', 'Try to break it', 'Report what is wrong'].map((text, i) => { const k = t < 22.4 ? 0 : t < 27 ? 1 : 2; return { text, state: i < k || t >= 27.8 ? 'done' : i === k ? 'now' : 'todo' }; }) } }),
    agent({ id: 'demo-2', paint: 4, status: 'needs', name: 'Write the tide guide', request: 'Write a guide to the tides, so that visitors know when it is safe to cross.', project: 'harbour-site', cwd: 'C:/work/harbour-site', started: ago(55), last: ago(4), context: 41000, spans: [[ago(55), ago(41)], [ago(20), ago(4)]], acts: [...later([[-700, 3, 'read', 'Reading', 'C:/work/harbour-site/tides.md']], 'b'), { id: 'b-ask', t: ago(4), kind: 'ask', label: 'Asking you a question' }], says: { t: ago(4), text: 'The guide is ready except for the units.' }, ask: { t: ago(4), questions: [{ question: 'Should the guide use feet or metres?', options: ['Metres', 'Feet', 'Both, metres first'] }] }, plan: plan('A visitor knows when it is safe to cross.', [55, 48, 16, 8], ['Collect the tide times', 'Draft the guide', 'Draw the chart', 'Choose the units', 'Publish the page']) }),
    agent({ id: 'demo-3', paint: 3, status: 'working', name: 'Find out why the map page is slow', project: 'harbour-site', cwd: 'C:/work/harbour-site', started: ago(9), request: 'The map page takes six seconds to open. Find out why.', context: 22400, spans: [[ago(9), now]], acts: [...later([[-420, 14, 'check', 'Measure the page'], [-300, 2, 'read', 'Reading network requests']], 'c'), { id: 'c-run', t: at(-20), kind: 'read', label: 'Reading', target: 'C:/work/harbour-site/src/Map.tsx', tool: 'Read' }], says: { t: ago(2), text: 'The page loads every harbour photo at full size.' } }),
    agent({ id: 'demo-4', paint: 2, status: 'idle', name: 'Tidy the release notes', project: 'crew-roster', cwd: 'C:/work/crew-roster', started: ago(130), last: ago(26), request: 'Tidy the release notes for March.', context: 9100, spans: [[ago(130), ago(118)], [ago(34), ago(26)]], acts: later([[-1700, 3, 'change', 'Editing', 'C:/work/crew-roster/CHANGELOG.md']], 'd'), says: { t: ago(26), text: 'The March notes now group changes by who they affect.' } }),
    agent({ id: 'demo-5', paint: 7, status: 'closed', name: 'Set up the crew list', request: 'Make a page that shows who works on which day.', project: 'crew-roster', cwd: 'C:/work/crew-roster', started: ago(300), last: ago(190), spans: [[ago(300), ago(262)], [ago(228), ago(190)]], acts: later([[-11500, 32, 'check', 'Run every test'], [-11400, 1, 'run', 'Commit the change']], 'e'), says: { t: ago(190), text: 'Everyone can now see who works on which day.' }, plan: plan('Everyone can see who works on which day.', [300, 286, 266, 214, 191], ['Read the old list', 'Build the table', 'Add the filters', 'Test it on a phone']) }),
  ].filter(Boolean);
  return { at: now, agents };
}
