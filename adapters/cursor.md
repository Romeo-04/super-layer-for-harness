# Cursor

| Step | How |
|---|---|
| Rules file | `AGENTS.md` at the repo root. Cursor reads it. For rules that apply only to some paths, add `.cursor/rules/*.mdc` files with a `globs:` line. |
| Build, design, explain | Attach `BUILD-WORKFLOW.md`, `DESIGN-WORKFLOW.md` or `UNDERSTANDING.md` and say "follow this file". Skills named inside are optional. |
| Coordinator | You, or one Agent chat with `templates/orchestrator-prompt.md` pasted as its first message. |
| Parallel agents | Open one Agent chat per unit. Run each in its own git worktree (`git worktree add ../{name} -b {branch}`) and open that folder in its own Cursor window. Background Agents can do the same on a remote branch if your plan has them. |
| Briefs | Paste a filled `templates/brief.md` as the first message. Use `@file` and `@folder` references so the agent reads the right files and not the whole repo. |
| Model | Choose it in the chat's model picker: a fast model for scouting and routine work, the strongest for review. |
| Review | Open a new chat, paste `templates/reviewer.md`, and attach the diff (`git diff {base}...HEAD` or the branch compare). |
| Questions | Cursor has no structured question tool. Put the batched questions, with a recommended option first, in your own message. |
| Dead or stuck chat | Start a new chat on the same worktree. Tell it to run `git status` and `git log`, then continue. |
| Context control | Start a new chat per unit. Long chats re-read everything on each turn. |
| Watching the agents | Let each one keep a progress file from `templates/progress.md`, and open that file. The page in `AGENT-VIEW.md` shows Claude Code only. |
| Hand-back | Check the agent's claims in the diff view and by running the gate yourself. |
