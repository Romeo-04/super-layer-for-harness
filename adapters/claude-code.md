# Claude Code

| Step | How |
|---|---|
| Rules file | Put the project rules in `CLAUDE.md`, or make `CLAUDE.md` contain `@AGENTS.md`. |
| Skills | `skills/` in this kit holds `build-workflow`, `design-workflow`, `explain-architecture`, `learn-build` and `agent-view`. Link each folder into `~/.claude/skills`: `New-Item -ItemType Junction -Path ~/.claude/skills/{name} -Target {kit}/skills/{name}`. If the kit moves, correct the paths inside them. |
| Coordinator | The main session. Paste `templates/orchestrator-prompt.md`. |
| Watching the agents | `/agent-view`, which opens the page in `AGENT-VIEW.md`. It shows every session and sub-agent on this computer, with its plan and what it does now. |
| Agents | The Agent tool. Pass `isolation: "worktree"` so each gets its own worktree. Pass `model` explicitly (`haiku`, `sonnet`, `opus`). |
| Reusable agents | Put agent definitions in `.claude/agents/*.md` (project) or `~/.claude/agents/` (global). Fields: `name`, `description`, `tools`, `model`, `maxTurns`. |
| Default sub-agent model | Set `CLAUDE_CODE_SUBAGENT_MODEL` in `settings.json` under `env`. |
| Questions | `AskUserQuestion` with a recommended option first. |
| Resume a dead agent | `SendMessage` to the agent ID with: inspect the worktree, continue, do not redo finished steps. |
| Context control | `/compact` near 150–200k tokens, `/clear` between unrelated tasks. `autoCompactWindow` caps the window. |
| Usage | A local script that sums `usage` fields from the transcripts in `~/.claude/projects` shows where tokens went. |
| Hand-back | A report from an agent is model output. Check it against the branch. |

Suggested agent set: a scout on the cheapest model with read-only tools, an implementer on the
mid-tier model, a reviewer on the strongest model with read-only tools.
