# The agent view

One page that shows every Claude Code agent on this computer while it works: its plan, the step it is
on, what it does now and the code it changes. It exists because the only other way to follow several
agents is to open each chat and read it.

Status: Matches the code at commit 7a74a23

The code is in `tools/agent-view/`, and every path below starts there. `AGENT-VIEW.md` says how to use
the page. `tools/agent-view/DESIGN.md` says how it looks and moves.

Run the tests from that folder: `node --test "test/*.test.mjs"`. They open no browser. So look at a
change to the page yourself, with `?demo`.

## Where it runs

**Where does each part run, and what crosses from one to the other?**

```mermaid
flowchart TB
  subgraph claude["Claude Code, one process per session"]
    agent["An agent and its helpers"]
  end
  subgraph disk["Files"]
    register[("sessions/{pid}.json<br>busy or idle")]
    transcript[("projects/.../{session}.jsonl<br>one line per action")]
    plan[(".progress/{task}.md<br>the steps")]
    code[("the project and its Git")]
  end
  subgraph node["Node: agent-view.mjs"]
    read["watcher()<br>reads once a second"] -->|"{ at, agents }"| server["viewServer()"]
  end
  subgraph browser["Browser"]
    page["app.js"]
  end
  agent --> register & transcript & plan & code
  register & transcript & plan & code --> read
  server -->|"GET /events, 127.0.0.1:4517"| page
```

Notice: no arrow goes back to Claude Code. The agents do not know that the view exists, and files are
the only thing between them.

## Parts of the server

**Which module does what, and which depends on which?**

```mermaid
flowchart LR
  entry["agent-view.mjs<br>sends the changes"] -->|"read()"| agents["read/agents.mjs<br>one object per agent"]
  agents -->|"follow(file)"| transcript["read/transcript.mjs<br>what an agent did"]
  agents -->|"planOf(file)"| plan["read/plan.mjs<br>steps of a plan"]
  agents -->|"project(cwd, busy)"| project["read/project.mjs<br>Git and rule files"]
  transcript -->|"describe(name, input)"| action["read/action.mjs<br>words for an action"]
  transcript -->|"stepsIn(text, known)"| plan
  transcript -->|"clip(), hide(), plain()"| text["read/text.mjs<br>hides keys, cuts texts"]
```

Notice: only `agents.mjs`, `transcript.mjs` and `action.mjs` know how Claude Code names its files, records
and tools. When a new version changes them, those three change and nothing else does.

Not drawn: the other readers use `text.mjs` too, and `agents.mjs` takes `painter()` from
`view/paint.js` to give each agent its colours.

## Parts of the page

**Which module draws what?**

```mermaid
flowchart LR
  app["app.js<br>list, tabs, address"] -->|"update()"| plan["plan.js<br>stage()"]
  app -->|"update()"| map["map.js<br>map()"]
  app -->|"update()"| time["time.js<br>timeline()"]
  app -->|"update()"| side["side.js<br>files and actions"]
  plan & map --> words["words.js<br>what it does now"]
  plan & map & time --> board["board.js<br>badge, painted figure"]
  time --> lanes["lanes.js<br>where a lane stands"]
  board --> line["line.js<br>shape of the line"]
```

Notice: the three views have the same shape, `{ el, update, tick, close }`, and so does `nobody.js`, the
page without agents. So `app.js` does not know which one is open. A fourth view is one more line in
`VIEWS`, and its file in `PAGE` (`agent-view.mjs:12`).

Not drawn: `paint.js` (colours), `motion.js` (curves and clocks) and `parts.js` (small elements and
words), which most of them use; `harness.js`, which only the Map uses; and `demo.js`, the made-up agents.

## Main path

**What happens when an agent ticks a step of its plan?**

```mermaid
%%{init: {"sequence": {"actorMargin": 12, "width": 124}}}%%
sequenceDiagram
  participant C as Claude Code
  participant S as agent-view.mjs
  participant G as agents.mjs
  participant T as transcript.mjs
  participant P as plan.mjs
  participant A as app.js
  participant V as plan.js (page)
  C->>C: ticks step 2, adds 2 lines
  Note over S: round(), once a second
  S->>G: read()
  G->>T: follow(transcript)
  T->>T: readOn(), take()
  T-->>G: f: actions, files, times
  G->>P: planOf(plan file)
  P-->>G: step 2 done, step 3 now
  G-->>S: { at, agents }
  S->>A: send(): the agent that changed
  A->>A: take(), draw(), change()
  A->>V: update(agent, …)
  V->>V: settle("move")
```

Notice: nobody tells the page what changed. The server works out the whole state each second and
compares it, as text, with what the page got last. Only the agents that differ are sent. The page then
closes the band of step 2 and opens the one of step 3.

## When it fails

**What happens when the view stops while its page is open?**

```mermaid
sequenceDiagram
  actor U as You
  participant A as app.js
  participant S as agent-view.mjs
  S--xA: the connection ends
  A->>A: events.onerror, mark(true)
  A->>U: "Not connected". The times stand still
  loop every 2 seconds
    A-xS: GET /events
  end
  U->>S: starts it again
  A->>S: GET /events
  S->>A: { part: true, ids, agents }: those that are open now
  S->>A: { part: false, ids, agents }: all of them
  A->>A: mark(false), draw(). The chosen agent and view stay
```

Notice: the server stores nothing, so it has nothing to lose. A restart reads it all from the files
again. One thing is gone: when a step was ticked without its name being written (`sed '12s/…/'`), the
view had only seen the moment itself, and kept it in memory.

## Types

**What does one message to the page hold?**

```mermaid
classDiagram
  class Message {
    at
    part
    ids : order of all agents
  }
  class Agent {
    id, parent, kind
    status, name, project
    request, says, issue
    model, mode, branch
    spans, started, last
  }
  class Act {
    kind, label, target
    t, end, ok
  }
  class Plan {
    title, goal, issue
    log, notes
  }
  class Step {
    state, text
    startedAt, doneAt
    acts, failed, files
  }
  class Touch {
    path, lines, more
  }
  class FileUse {
    path, reads, edits
    added, removed, isNew
  }
  class Harness {
    rules, skills, servers
    tools, checks, hooks
  }
  class Ask {
    questions, options
  }
  Message --> Agent : agents
  Agent --> Act : now, latest, acts
  Agent --> Plan : plan
  Plan --> Step : steps
  Agent --> Touch : touch
  Agent --> FileUse : files
  Agent --> Harness : harness
  Agent --> Ask : ask
```

Notice: these are plain objects and no classes. `agent()` (`read/agents.mjs:56`) is the one place that
makes them, and `view/demo.js` makes the same ones for the made-up agents.

## Lifecycle

**Which states can an agent be in, and what moves it?**

```mermaid
stateDiagram-v2
  direction LR
  [*] --> working
  working --> needs: it asks you
  needs --> working: you answer
  working --> idle: it ends its turn
  idle --> working: you write to it
  working --> done: a helper has finished
  done --> working: its agent sends it back
  working --> closed: its process ends
  needs --> closed: its process ends
  idle --> closed: its process ends
  closed --> idle: you open the session again
```

Notice: no state is stored. `session()` (`read/agents.mjs:103`) works it out anew at every reading, and
`helpersOf()` (`read/agents.mjs:119`) does it for the helpers. They look at the register, the last
line of the transcript and the time since it grew. So a change that nobody saw does no harm.

A helper is not in the register. It is `done` when its last line is an answer, or when Claude Code marks
it as finished. It is `closed` when it was stopped, when its agent is closed, or when it has written
nothing for 10 minutes (an hour while an action is open).

### What counts as work

The page tells how long an agent has worked, and draws its waits thin. `read/transcript.mjs` collects the
stretches of work in `f.spans`:

| Line in the transcript | What it means |
|---|---|
| A message, from you or from another agent, or the news that a task in the background has ended | Work begins |
| Your answer to its question | Work begins. The time since the question was a wait |
| A command such as `/exit`, or the summary of a shortened chat | Nothing |
| Thinking that ends the turn (`end_turn`) | Nothing yet. The words follow, up to 25 seconds later |
| Words that end the turn, or `[Request interrupted …]` | Work ends |

The register says sooner than the transcript that an agent is busy again. So `agent()` counts from
`statusUpdatedAt` until the message is in the transcript.

## Trace of one real request

A made-up agent works on "Fix issue 42: two people can hold the same seat". Its plan has four steps. The
failing test of step 2 is written, so the agent ticks that step: in `.progress/double-booking.md`,
`- [>] Write a failing test for two bookings at once` becomes `- [x] …`, and
`- [ ] Lock the seat while one person books it` becomes `- [>] …`.

| # | Where | Receives | Does | Returns |
|---|---|---|---|---|
| 1 | Claude Code | The `Edit` of the agent | Changes the plan. Adds two lines to the transcript: the call (751 bytes) and its result (415 bytes) | The transcript grows from 2,197 to 3,363 bytes |
| 2 | `agent-view.mjs:31` `round()` | Its timer, at most one second later | Calls `read()` and waits | `{ at, agents }` |
| 3 | `read/agents.mjs:127` `read()` | Nothing. It looks at every session | `registered()` finds the session in the register, with a process that lives. Calls `session()` for it | One agent, `working` |
| 4 | `read/transcript.mjs:20` `follow()` | The path of the transcript | It knows 2,197 bytes and sees 3,363. `readOn()` reads the 1,166 new ones and hands each whole line to `take()` | `f`: all that is known of this session |
| 5 | `read/transcript.mjs:128` `began()` | Line 1: `Edit`, the path, the new text | `describe()` turns it into `{ kind: "guide", label: "Updating its plan" }`. The path is a plan, so a mark waits for the result | `f.open` holds the action `a3` |
| 6 | `read/transcript.mjs:170` `finished()` | Line 2: the result of `a3`, no error | Ends the action. The mark calls `stamp()`, which notes step 2 as done and step 3 as begun at the time of the edit | `f.open` is empty, `f.steps` has two new times |
| 7 | `read/plan.mjs:105` `read()` | The path of the plan | The file is newer than the one it knows, so `parsePlan()` reads it again | Step 2: `now` → `done`. Step 3: `todo` → `now` |
| 8 | `read/agents.mjs:87` `timed()` | The plan and `f` | Gives each step its times and counts what was done in it | Step 2: 104 seconds, `acts: 2`, `failed: 1` |
| 9 | `agent-view.mjs:25` `send()` | The agent as text | The text differs from the one this page got last | One message of 1,926 bytes |
| 10 | `view/app.js:144` `onmessage` | The message | Keeps the agent in `known`. Then `take()`, `draw()`, `change()` | A call of `update()` |
| 11 | `view/plan.js:369` `update()` | The agent, and `"move"` | `settle()`: the painted 2 flies apart (`explode()`), its band closes, the band of step 3 opens, and `show()` in `board.js` writes a 3 | You see step 3, about a second after the edit at the latest |

Underneath:

- The calls to the disk run in threads of Node, so the server answers other requests while a round
  waits. Only `JSON.parse` holds it up. That is why `readOn()` takes a long transcript in pieces of 2 MB.
- The transcript is open only while `readOn()` runs. The piece is given back to the memory afterwards. A
  last line without its end is copied to `f.rest` and waits there for the rest of it.
- Between server and page, one HTTP answer stays open and the server adds to it (server-sent events).
  When it breaks, the browser asks again by itself after two seconds.
- The bands move by a CSS transition of `transform`, which the browser does beside the script. The
  painted line is drawn once per frame by `clock()` (`view/motion.js:16`), until it stands.

When a hop fails: a transcript that cannot be read leaves out its agent for this round
(`read/agents.mjs:134`), and the next round tries again. When the whole round fails, the page keeps the
last state (`agent-view.mjs:35`). A plan that is read while it is half written shows fewer steps for one
second. Nothing stays half done, because nothing is written.

Cost: the round with this change took 11 ms and 11 calls to the disk, a round without a change 2.5 ms
and 5 calls. With the real sessions of one computer a round takes 13 to 17 ms. That is 2 to 6 % of one
processor core while a page is open and 0.2 % while none is. The cost grows with the number of open
agents and with what they add, not with the length of their transcripts. Git runs beside it: at most
three processes for a busy project every six seconds.

Memory: about 70 MB at the start and 130 MB after a quarter of an hour. A busy day in fast motion (six
agents, 4,800 records in 47 seconds) brought it to 190 MB, and there it stayed. What the server keeps was
10 MB all the time. The rest waits to be cleared.

## Why this shape

- Chosen: a server on this computer that reads the files which Claude Code writes anyway, and a page that
  draws them. It sees every agent, also one that started before the view, and no project or setting has
  to change.
- Rejected: hooks in Claude Code that report each action. They would be faster by up to a second. But
  they change the person's settings, they miss the agents that run already, and a mistake in a hook slows
  down every agent.
- Rejected: a page without a server. A browser cannot read these files or ask Git.
- Rejected: a framework with a build step. The page is 15 small modules that the browser loads as they
  are, so the kit needs no installation.
- This would change if Claude Code offers a list of its running agents and their actions. Then
  `transcript.mjs` goes, and the page stays as it is.

## Easy to get wrong

- **The transcript is not a promised format.** A new version of Claude Code can change it. `take()`
  passes over every record that it does not know. Tested with version 2.1.358.
- **Some words of an agent are filed under thinking.** Claude Code marks a short sentence between two
  actions with `staysIfReplyIsCut`. `said()` (`read/transcript.mjs:115`) takes it as what the agent says,
  or the page would show an older sentence. Other thinking never reaches the page.
- **The first look reads only the last 4 MB.** The whole file follows in the background, one file at a
  time. `f.cut` is true until then, and the counts of a long session can jump once. So can its start: from
  the moment at which the program was opened to the first message.
- **The first answer is not the whole one.** It holds only the agents that are open now (`part: true`),
  because the others can take seconds. The page shows it only when it shows nobody yet and the agent in
  its address is in it (`enough()`, `view/parts.js:57`). Without that rule, a closed agent would lose its
  place to an open one after a reload.
- **A finished helper can go on.** Its agent can send it back to work. So `finished` in its `.meta.json`
  counts only while its transcript has not grown since (`helpersOf()`).
- **`ids` counts even when `agents` is empty.** It is how the page learns that an agent is gone, or that
  the order changed.
- **Waiting for a permission is a guess.** Claude Code writes it down nowhere. `hold` is true when the
  change of a file stays open for more than 15 seconds.
- **Git speaks about a folder, not about an agent.** Two agents in one folder show the same numbers.
- **A check counts only when a program runs it** (`CHECK` in `read/action.mjs:10`). What stands in quotes
  does not count, so `bash -c "npm test"` is missed. That is the price for not counting a commit message
  that mentions tests.
- **Two maps never shrink while the server runs:** `known` in `follower()` and `shown` in `watcher()`.
  They hold about 0.2 MB for each session that was shown. The view that starts with `--background` ends
  ten minutes after its last page is closed.
- **Only this computer may read it.** Another web site can point its own name at 127.0.0.1. So the server
  answers only when the request names this address (`agent-view.mjs:48`), and `/events` only for its own
  page (`agent-view.mjs:51`).
