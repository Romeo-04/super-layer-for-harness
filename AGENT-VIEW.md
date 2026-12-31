# The agent view

One page that shows every Claude Code agent on this computer while it works: what it does now, which
code it changes, which issue it solves, its plan and the step it is on. It reads the files that Claude
Code writes anyway. It changes nothing and sends nothing.

![A step gets done, the painted 3 becomes a 4 and a helper branches off. Then the Map and the Timeline open. All agents are made up.](docs/screenshots/agent-view.gif)

## Open it

| From | Do this |
|---|---|
| The desktop | Double-click `tools/agent-view/agent-view.cmd` (Windows) |
| Claude Code | `/agent-view` |
| A terminal | `node tools/agent-view/agent-view.mjs --background --open` |

The page is at http://127.0.0.1:4517/ and needs Node 22 or newer. It ends by itself ten minutes after
you close it. http://127.0.0.1:4517/?demo shows the same page with made-up agents.

## Read it

| View | What it answers |
|---|---|
| **Plan** | What is this agent doing, and how far is it? Each step is a band of colour. The painted line runs down through the finished steps and writes the number of the current one. Click a step to see what was done in it. |
| **Map** | Which parts of the harness does it use? On the left is what it was told: your request, the rules and skills, the plan. On the right is what it uses: tools, files, checks, servers, helpers and hooks. The line runs to the part in use. |
| **Timeline** | What do all agents do at the same time? Each line runs from left to right and climbs one level with every finished step. A helper branches off from the agent that sent it. Point at a lane to see the time, the step and the action there. On a touch screen, tap the lane that is open. |

![The Map: what the agent was told on the left, what it uses on the right, and the line to the part in use](docs/screenshots/agent-view-map.png)

![The Timeline: one painted line for each agent, with its steps, its questions and its helpers](docs/screenshots/agent-view-timeline.png)

The big sign says where an agent stands:

| Sign | Meaning |
|---|---|
| A number | The step it is on. |
| **?** | It asked you something. The title of the browser tab counts these agents. |
| **!** | The step is blocked. |
| A tick | Everything is done. |
| Loops | It works and has no plan to show. |
| A coil | It rests and has no plan to show. |

Each agent keeps its own colours in all three views. They tell the agents apart and mean nothing else.

## Give it a plan to show

The steps come from a progress file that the agent keeps: `.progress/{task}.md` in the project, in the
form of `templates/progress.md`. Every agent keeps its own, helpers too. To an agent that has none, say:
"Keep a progress file as in `templates/progress.md`."

The page also reads the ledger of the Superpowers plugin and any other `progress.md`. If that file has no
checkboxes, its first list shows as notes.

## What it cannot know

- **That an agent waits for a permission.** Claude Code writes this down nowhere. The page guesses it
  when a change to a file takes longer than 15 seconds, and says "May need your permission".
- **Who changed a line** when two agents work in one folder. Git counts for the whole folder. Give each
  agent its own worktree (`WORKFLOW.md`, step 4).
- **Agents in other tools.** It shows Claude Code on this computer only.
- **Older work.** It shows the sessions that are open or ended in the last 12 hours, 24 at most.

## Keep it private

The page shows your real work: requests, file names and lines of code. Only this computer can open it.
Never copy it into a message, a commit or a screenshot. Use `?demo` for a picture to share.
Keys of a well-known form show as "(hidden)", and so does the code of a file such as `.env`. Do not rely
on it: a password of your own looks like any other word.

## When something looks wrong

| You see | Do this |
|---|---|
| "Not connected" | The view has ended. Start it again. The page that is open goes on by itself. |
| "Another program uses port 4517" | Add `--port 4518` to the command. |
| An agent without steps | It keeps no progress file yet. Ask it to. |
