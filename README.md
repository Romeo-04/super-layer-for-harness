# Agent workflow kit

A portable way to build, design and ship software with AI agents. The process names no project or
language. It works with Claude Code, Cursor, ChatGPT or Codex, and with a person doing the same
steps by hand.

It is kept at https://github.com/Romeo-04/super-layer-for-harness, which is public. Private notes stay on
this computer: `.gitignore` leaves out `learning/LEDGER.md`, `.progress/` and what a run leaves behind.

## Start here

| You want to | Say | It follows |
|---|---|---|
| Build or fix software | "Follow the build workflow", or `/build-workflow` | `BUILD-WORKFLOW.md` |
| Design or restyle a screen | "Follow the design workflow", with a link or image, or `/design-workflow` | `DESIGN-WORKFLOW.md` |
| See how code works, with diagrams | "Explain the architecture of ...", or `/explain-architecture` | `UNDERSTANDING.md`, part A |
| Learn the design while it is built | `/learn-build`. It runs only when you ask | `UNDERSTANDING.md`, part B |
| See what every agent is doing | `/agent-view`, or double-click `tools/agent-view/agent-view.cmd` | `AGENT-VIEW.md` |

In Claude Code, `~/.claude/CLAUDE.md` points every project at these files. In another tool, name the
file.

## Contents

| File | Purpose |
|---|---|
| `BUILD-WORKFLOW.md` | The engineering: from a request to proven, explained code. |
| `DESIGN-WORKFLOW.md` | The design: from a reference to a screen that matches it, with a loop that fixes its own faults. |
| `UNDERSTANDING.md` | Diagrams and traces that explain the code, and the teaching mode. |
| `AGENT-VIEW.md` | The live page of all agents: how to open it, how to read it and what it cannot know. |
| `WORKFLOW.md` | The shipping process: ten steps from request to merged change. |
| `AUTHORITY.md` | Who decides: what an agent does alone, what it asks first, what it never does. Covers email, design and progress checks too. |
| `templates/orchestrator-prompt.md` | Paste into the tool that coordinates. It makes that tool follow `WORKFLOW.md`. |
| `templates/brief.md` | The brief you give one implementing agent. |
| `templates/progress.md` | The progress file that one agent keeps: its goal, its steps and its notes. |
| `templates/reviewer.md` | The brief for a fresh-eyes review. |
| `templates/scout.md` | The brief for read-only search. |
| `templates/pr-body.md` | The pull request body. |
| `templates/architecture-note.md` | The architecture note, with example diagrams. |
| `templates/AGENTS.md` | A project rules file. Copy it into a repo and fill the blanks. Cursor, Codex and Claude Code read it. |
| `adapters/claude-code.md` | How each step maps to Claude Code. |
| `adapters/cursor.md` | How each step maps to Cursor. |
| `adapters/chatgpt.md` | How each step maps to ChatGPT or Codex. |
| `tools/ui-check.mjs` | Measures a page in Chrome or Edge and lists its faults. Needs Node 22 and nothing else. |
| `tools/ui-probe.js` | The same measurement, to run inside a page behind a login. |
| `tools/ui-gif.mjs` | Films a page into a small GIF, for a change that pictures cannot show. Needs Node 22 and `ffmpeg`. |
| `tools/browser.mjs` | The part of the tools that runs Chrome or Edge without a window. |
| `tools/agent-view/` | The agent view. Needs Node 22 and nothing else. Its look is in its `DESIGN.md`. |
| `docs/architecture/agent-view.md` | How the agent view works, with diagrams and the trace of one change. |
| `skills/` | The five Claude Code skills. Each one only points at a file above. |
| `vendor/` | Guides copied from other people, with their licences. |
| `SOURCES.md` | Who each practice came from. |
| `learning/LEDGER.md` | Your private list of ideas: solid, shaky or open. It is not in the repository. |

## Adopt it in a new project

1. Copy `templates/AGENTS.md` to the repo root. Fill in the commands, the rules that must never
   break, and the places agents must not touch. Keep it under one page.
2. Give the coordinating agent `templates/orchestrator-prompt.md`.
3. For each unit of work, fill `templates/brief.md` and hand it to one agent.
4. Follow your tool's file in `adapters/`.
5. Add the "Set it up for a project" block from `AUTHORITY.md` to the repo's `AGENTS.md`, and
   fill it in.

## Principles

1. One unit of work, one issue, one branch, one agent, one pull request.
2. A person decides scope and risk. An agent does not widen scope.
3. Cheap models do routine work. A strong model reviews. The coordinator keeps its context small.
4. An agent's report is evidence to check, not a fact.
5. Checks run narrow while working and once in full at the end.
6. Docs change in the same change as the code they describe.
7. A human gate stands before every merge.
