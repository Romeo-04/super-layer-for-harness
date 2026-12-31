# ChatGPT and Codex

ChatGPT's chat window cannot run your tests or touch your repository. Codex (CLI, IDE extension
or cloud tasks) can. Use Codex for the implementing steps and ChatGPT for planning and review.

| Step | How |
|---|---|
| Rules file | `AGENTS.md` at the repo root. Codex reads it. In ChatGPT, paste it into a Project's instructions, or as the first message. |
| Build, design, explain | Attach `BUILD-WORKFLOW.md`, `DESIGN-WORKFLOW.md` or `UNDERSTANDING.md` and say "follow this file". Skills named inside are optional. |
| Coordinator | You. In a ChatGPT Project, paste `templates/orchestrator-prompt.md` and use the chat to plan the split and write the briefs. It does not run anything. |
| Parallel agents | Start one Codex task per unit, each on its own branch. Cloud tasks isolate themselves. For the CLI, use `git worktree add` per unit. |
| Briefs | Paste a filled `templates/brief.md` as the task. Attach or name the files it should read. |
| Model | Pick a small, fast model for routine work and the strongest reasoning model for review. |
| Review | Paste `templates/reviewer.md` and the diff into a fresh ChatGPT chat, or ask Codex to review the branch. A fresh chat gives a read that does not share the author's assumptions. |
| Questions | Put the batched questions, with a recommended option first, in your message. |
| Dead or stuck task | Start a new task on the same branch. Tell it to inspect `git status` and `git log`, then continue. |
| Context control | One task per unit. Long ChatGPT threads degrade: restart from the brief. |
| Watching the agents | Let each one keep a progress file from `templates/progress.md`, and open that file. The page in `AGENT-VIEW.md` shows Claude Code only. |
| Hand-back | Check the pull request diff and run the gate yourself. A chat that says it ran tests may not have. |

Without any agent tool, the workflow still holds: you are the coordinator, ChatGPT drafts the
briefs and reviews, and each unit goes through its own branch and pull request by hand.
