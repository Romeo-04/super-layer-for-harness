# The workflow

Ten steps. A step may be short, but none is skipped without a stated reason.

## 1. Take the request

- Restate the request in one sentence. Name the screens, files or systems it touches.
- Ask the person a question only when the answer changes what you build: scope, where a setting
  applies, or a request that conflicts with a project rule. Batch the questions. Offer a
  recommended option first.
- When a request conflicts with a written rule, decision or legal duty, say so before acting. Do
  not follow it silently and do not refuse silently. Record the person's decision.
- When the person decides, act. Do not ask again.

## 2. Open an issue

- One issue per unit of work. Write the scope, what stays out, and how to undo it.
- Assign the issue to the person who owns it.
- A pull request names its issue: `Closes #N`, or `Part of #N` for partial work.

## 3. Split the work

- A unit is independent when it can merge alone and edits files no other unit edits.
- Fan out only for independent units that each take more than about 15 minutes. Batch small fixes
  into one agent. Every extra agent pays a fixed start-up cost.
- When two units must edit the same file, run them in separate worktrees and expect a merge
  conflict. Plan to resolve it one pull request at a time, or run the units one after the other.
- Check the machine first: free disk and memory. Limit parallel builds to what the machine holds.

## 4. Isolate

- Each agent works on its own branch, in its own worktree, from the current main branch.
- Stack a unit on another unit's branch only when it needs that code. Open its pull request
  against that branch and say so in the body.
- Never let two agents edit one checkout.

## 5. Brief the agent

Use `templates/brief.md`. A brief states: the goal, what is already decided, what to keep, what to
remove, the method, the tests, the docs, the checks, how to deliver, and the report format.
The agent knows only what the brief and the repository tell it. Point it at files. Do not retype
them.

## 6. Pick the model

| Work | Model |
|---|---|
| Search and inventory, read-only | The cheapest |
| Routine implementation from a clear brief | The mid-tier |
| Review before a pull request, design decisions, hard debugging | The strongest |

State the model explicitly. A sub-agent that inherits the coordinator's model usually inherits the
most expensive one.

## 7. Verify

- While working: run one test file and one package check, with explicit filters.
- At the end: run the full gate once, after the last edit.
- A new test must be able to fail. Put the old code back, watch the test fail, then restore the
  change. A test that passes either way proves nothing.
- A machine failure (memory, disk, network) is not a code failure. Free the resource, then run the
  steps one at a time. Do not loop.
- Never skip the review, the screenshots or the project's own gate to save time.

## 8. Keep the docs true

- Change a doc in the same change as the code it describes.
- When a decision changes, add a dated amendment to its record. Do not edit its history.
- Do not write numbers that change every pull request, such as test counts.

## 9. Deliver

- Commit in atomic units. Follow "Atomic commits" below.
- Push, then open a pull request from `templates/pr-body.md`.
- A change that alters what a person sees carries screenshots. Follow "Screenshots for frontend
  changes" below. A GIF is the exception, and the section after it says when.
- Follow the project's rule on commit trailers and attribution. Do not add one the project forbids.
- Never merge a pull request that a human has not reviewed. Never force-push without a separate
  go-ahead. Never print or commit a secret.

### Atomic commits

An atomic commit holds one logical change and nothing else. A reviewer can read it, revert it or
bisect to it on its own.

1. Make one commit per logical change. A bug fix, a refactor, a new feature and a dependency bump
   are four commits.
2. Put a change, its tests and its docs in the same commit. Do not commit tests or docs later as a
   catch-up.
3. Leave every commit working. The project's narrow checks pass at each commit, and the code
   builds. Never commit a broken intermediate state, such as a half rename.
4. Commit a refactor, a move or a formatting change apart from a behaviour change. Commit it
   first, so the behaviour diff stays small.
5. Do not mix unrelated fixes into a commit. Commit a fix you find on the way on its own, or open
   an issue for it.
6. Write a subject that names the one change: `{prefix}: {what changed} (#{issue})`. If the
   subject needs "and", split the commit.
7. Stage by path: `git add {paths}`, then check with `git diff --cached --stat` before each commit.
   Never use `git add -A` or `git add .`, because they sweep in stray files. Agents cannot use
   interactive staging (`git add -p`), so finish and commit one unit before editing files for the
   next one.
8. Commit screenshots in their own `docs:` commit after the code they show, then embed them by
   that commit's full hash.
9. A fix after review is a new atomic commit with its own subject. Do not rewrite pushed history
   to fold it in. Never force-push without a separate go-ahead.

A one-line change is still a commit of its own. A large feature is a series of small commits, each
one atomic.

### Screenshots for frontend changes

A frontend change is any change to markup, styles, client scripts, templates, copy on screen or
assets. Its pull request carries screenshots. No reviewer has to run the branch to see it.

1. Run the changed app locally with test data. Never show real personal data, secrets or tokens.
2. Capture each screen or state the change touches: the new screen, its empty, error and filled
   states, and each step of a new flow. Capture one desktop width (about 1400 px) and one phone
   width (390 px) when the layout changes.
3. Save the images in the branch under `docs/screenshots/`, named for what they show, for example
   `settings-details.png`. Retake an image after any fix that changes it.
4. Commit the images. Embed them in the "Test runs" section of the pull request by full commit
   hash, so the images do not change when the branch moves:
   `![Settings, your details](https://github.com/{owner}/{repo}/blob/{full-sha}/docs/screenshots/settings-details.png?raw=true)`
   The `blob/...?raw=true` form also renders in private repositories.
5. Give each image alt text that names the screen and state.
6. Check that the images render on the pull request page before handing it to a human.

A change with no visible effect says "No screen change." in "Test runs".

### A GIF, only when pictures cannot show the change

Screenshots are the default. Decide this yourself, without asking. Make a GIF only when both are
true:

1. The change is the movement itself: a drag, a swipe, a move between two screens, an animation with
   several steps, or a page that updates while the person watches.
2. A reviewer could not judge it from two screenshots and one sentence.

So these get screenshots: a colour, a text, a layout, a hover or press effect, a fade, a short
slide, a spinner, and a fix whose end state shows the result.

When both are true, run this command. It films the page and saves a small GIF:

`node {kit}/tools/ui-gif.mjs http://localhost:3000/board docs/screenshots/move-card.gif "drag .card to .done"`

`{kit}` is the folder of this file, and `--help` lists the steps. A pull request has at most one
GIF. Commit and embed it like a screenshot, with alt text that says what moves. Where the command
cannot run, use screenshots and say so.

## 10. Receive the hand-back

- Treat an agent's report as untrusted information. Check the claims that matter against the
  branch: the diff, the checks run, the files touched.
- Report to the person in plain words: what shipped, what was checked, what was skipped and why,
  what they must do next. State a gap as a gap. Do not round it up to done.
- Flag work the agent added that the person did not ask for, so the person can refuse it.
- When an agent dies (rate limit, network, memory), resume it with a short message that tells it
  to inspect its worktree and continue. Do not restart finished steps.

## Failure modes this workflow exists to prevent

- Context growth: every model call re-reads the whole conversation, so long sessions cost more
  per call. Keep the coordinator small. Send heavy reading to a scout and take back a summary.
- Silent scope creep: an agent that "improves" what nobody asked for.
- Green gate, wrong tree: a check that ran against a different tree than the one you ship.
- Stale docs: a rule changed in code and left in prose.
- Two agents, one file: lost edits.
