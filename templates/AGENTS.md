# {Project name}

{One paragraph: what this product is and what it must never become.}

## Commands

```
{install}
{run}
{narrow test, with the filter syntax}
{full gate}      # run once, after the last edit
```

## Layout

```
{path}   {what lives here, and what must not import what}
```

## Rules that must never break

Numbered, so people and tools can cite them. Keep the numbers stable.

1. {Security or privacy rule.}
2. {Money, units or data rule.}
3. {Wording or legal rule.}
4. Never print, log or commit a secret. Do not read `.env` files into output.
5. Never force-push, and never merge a pull request that a human has not reviewed.

## Decisions

Decision records live in `{path}`. Read the ones covering what you touch. If a change contradicts
one, say so and add a dated amendment. Do not edit its history.

## Work process

- Build software with `BUILD-WORKFLOW.md` and change screens with `DESIGN-WORKFLOW.md`, both in
  `{kit path}`. The look of this project is in `DESIGN.md`.
- For work with three or more steps, keep a progress file in `.progress/`, from
  `{kit path}/templates/progress.md`. Never commit it.
- Architecture notes live in `docs/architecture/`. Update the note in the same change as the code.
- Every pull request names its issue.
- A frontend pull request embeds screenshots of each changed screen, committed under
  `docs/screenshots/` and linked by commit hash. A change that has an animation also gets a GIF:
  `{kit path}/WORKFLOW.md` says how.
- Docs change in the same change as the code.
- Make atomic commits: one logical change per commit, with its tests and docs, and the checks
  passing at every commit. Commit a refactor apart from a behaviour change. Stage by path.
- Commit prefixes: `feat:`, `fix:`, `docs:`, `chore:`. {Attribution rule: trailers allowed or forbidden.}
- Run narrow checks while working. Run `{full gate}` once at the end.

## Do not touch

- {path or system}: {why}

## Writing

Write comments, docs and commit messages in plain technical English. One instruction per sentence.
Active voice.
