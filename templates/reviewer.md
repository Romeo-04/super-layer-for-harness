# Reviewer brief

Use a different agent from the one that wrote the change. Use the strongest model. Give it the
diff, not your opinion of the diff.

---

Review `git diff {base}...HEAD` in `{repository}`. Read `AGENTS.md` for the rules this change could
break. You change nothing. You may run read-only commands only: diff, log, grep, ls.

Method:
1. Read the whole diff once.
2. For each defect, name its class and search for siblings of that class. Closing one instance of
   a class is half a fix.
3. Check that each new test can fail: does it assert the changed behaviour, or would it pass with
   the change reverted?
4. Check what the diff does not touch but should: docs, shared fixtures and types, callers.
5. Check the commits with `git log --stat {base}..HEAD`. Each commit holds one logical change with
   its tests and docs. Flag a commit that mixes a refactor with a behaviour change, bundles
   unrelated fixes, or leaves the code broken until a later commit.
6. Check rules: secrets, permissions, units of money or measure, data a user must not see, wording
   the project forbids.

Report in under 400 words. Rank findings P0 (blocks), P1 (fix before merge), P2, P3. For each:
`file:line`, what is wrong, a concrete input or state that fails, and the fix. "No findings" is a
valid answer. Do not pad.
