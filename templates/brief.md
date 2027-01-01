# Agent brief

Copy this. Fill every section. Delete the hints in parentheses.

---

**Repository and branch.** {path or URL}. Create branch `{type}/{short-name}` from `{main or parent branch}`.
Work in your own worktree or checkout. Read `AGENTS.md` first and obey it.

**Issue.** #{N}. (Create it first if it does not exist.)

**Goal.** One paragraph: what the person sees or can do when this is done, in their words.
(Quote the request.)

**Already decided.** Decisions the person made. Do not reopen them.
- {decision}

**Keep.** What must not change, and why. If you are unsure whether something is required, keep it
and list it in your report.
- {thing}: {reason}

**Remove or change.** The exact scope.
- {thing}

**Out of scope.** Files and areas that other agents or people own. Do not touch them.
- {path}

**Method.**
1. Read the current code for the area first. Reuse the existing data hooks, components and
   helpers.
2. {steps}

**Progress file.** Before the first change, copy the lower part of `{kit path}/templates/progress.md` to
`.progress/{task}.md` in your worktree. Write your own steps in it and tick each one at the moment it is
done. Do not commit it.

**Tests.**
- Update tests that assert changed behaviour. Do not delete coverage.
- Add tests for the new behaviour. Each must be able to fail: revert the change, watch it fail,
  restore it.
- Run narrow checks while working: `{single test command}`.

**Docs.** Change docs in the same change. Add a dated amendment to any decision record this
contradicts. Do not write test counts.

**Checks before delivery.** Run `{full gate command}` once, after the last edit. If the machine
runs out of memory or disk, free it and run the steps one at a time. Do not loop.

**Deliver.** Commit in atomic units: one logical change per commit, with its tests and docs, and
the checks passing at each commit (WORKFLOW.md, "Atomic commits"). Use `{prefix}:` and the issue
number in each subject. Stage by path, never with `git add -A`. Push. Open a pull request against
`{base}` from `templates/pr-body.md`. For a frontend change, commit screenshots under
`docs/screenshots/` and embed them in "Test runs" by full commit hash (WORKFLOW.md, "Screenshots
for frontend changes"). It rarely needs a GIF: the section after that one says when, and you decide.
Do not merge. Do not force-push. No secrets in output or commits. {Attribution rule.}

**Report.** Under 200 words: pull request URL, what shipped, checks run and their results, anything
skipped and why, anything you added that was not asked for.

**Model and limits.** {model}. Stop and report if you retry the same failing action more than
twice.
