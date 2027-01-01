# Pull request body

```markdown
Closes #{N}
<!-- or: Part of #{N} -->

## What changed
{Two to five sentences, plain words. What a person sees or what the system does now.}

## Why
{The request or the problem. Name any rule or decision this touches, and say if it contradicts one.}

## Not in this change
{What was left out on purpose.}

## Checks
- {full gate command}: {result}
- {changed test files or e2e specs}: {result}
- New tests fail when the change is reverted: {yes / not checked}

## Test runs
{Required for a frontend change. One screenshot per changed screen or state, desktop and 390 px
phone width when the layout changes. Commit images under docs/screenshots/ and embed by full
commit hash: ![Screen, state](https://github.com/{owner}/{repo}/blob/{full-sha}/docs/screenshots/{name}.png?raw=true)
See WORKFLOW.md, "Screenshots for frontend changes".
If the change moves, decide with "A GIF, only when pictures cannot show the change", same file.
If it moves and gets no GIF, say in one sentence why pictures are enough.
If nothing that a person sees changes: "No screen change."}

## Stacked on / conflicts
{Base branch if stacked. Other open pull requests that edit the same files.}

## Reviewer should look at
{The two or three places where a mistake is most likely.}
```
