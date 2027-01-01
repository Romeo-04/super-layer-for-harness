---
name: agent-view
description: Opens Jhezra's live page of all Claude Code agents, with the plan, the current step, the action, the files and the harness of each one. Use when asked to see, show, watch or track what the agents are doing.
---

Read `C:/Users/Jhezra/agent-workflow/AGENT-VIEW.md`. It says what the page shows and what it cannot know.

1. Run `node C:/Users/Jhezra/agent-workflow/tools/agent-view/agent-view.mjs --background --open`. It opens
   the page in the person's browser, also when the view already runs.
2. Give the person the address that it prints.
3. If this session has work with three or more steps and keeps no progress file, make one from
   `C:/Users/Jhezra/agent-workflow/templates/progress.md`. Then the page shows its steps too.
4. The page shows real work. Never copy it into a message, a commit or a screenshot.
