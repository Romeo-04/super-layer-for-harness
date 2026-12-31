# Progress file

For work with three or more steps. Before the first step, copy the part below the line to
`.progress/{task}.md` in the project and fill it in. The agent view (`tools/agent-view/`) draws its steps,
and a new chat can go on from it.

- Every agent keeps its own file, helpers too. Never write in the file of another agent.
- Say in a step what is true after it: "Two people cannot hold one seat", not "Work on the lock".
- Mark the step you are on with `[>]`, and only that one. Set `[x]` at the moment a step ends, because
  the page shows how long each step took.
- Mark a step that waits for someone with `[!]`, and say for whom.
- When the plan changes, change the list.
- Never commit it. If git does not ignore `.progress/` yet, add that line to the file that
  `git rev-parse --git-path info/exclude` names. The project itself stays unchanged.

---

# {Task}

Goal: {what a person can do when this is done}
Issue: #{N} {title}

## Plan

- [x] {a step that is done}
- [>] {the step you are on}
- [!] {a step that waits for someone, and for whom}
- [ ] {a step still to come}

## Log

- {date}: {a decision, a surprise or a result that the next chat must know}
