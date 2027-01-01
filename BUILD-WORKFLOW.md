# The build workflow

How to turn a request into software that is simple, proven and understood. `WORKFLOW.md` covers how
the change ships (issues, branches, commits, pull requests). `AUTHORITY.md` covers who decides. This
file covers the engineering between them.

The practices come from Andrej Karpathy, Matt Pocock, Lauren Tan (poteto) and Amos Blomqvist.
`SOURCES.md` says what came from whom.

## Pick the size first

State the size and the reason in one line. Move up a size when the work grows.

| Size | Test | Steps |
|---|---|---|
| **Small** | One obvious change. No new interface, stored data or dependency. | 1, 5, 6, 7, 9 |
| **Feature** | New behaviour inside an existing design. | All |
| **System** | A new project, a new subsystem, or a change other systems depend on. | All. In step 3, the person approves the architecture before code. |

Work that changes a screen also follows `DESIGN-WORKFLOW.md`. That file replaces step 5 for the
visual part.

When a step names a skill, use it if it is installed. The step's own text is enough if it is not.

## 1. Frame

- Write the goal in the person's terms, your assumptions, and what is out of scope.
- Turn the goal into checks that can fail. "Add validation" becomes "these four bad inputs return
  these four errors".
- Name a simpler way to meet the goal if there is one.
- For a Feature or System, settle the open decisions in rounds. Ask every question that can be
  answered now, each with your recommended answer. Look up facts yourself. Skill: `grilling`.

**Done when** every check could be handed to a stranger to run, and no assumption is unstated.

## 2. Read

- Trace the path the change touches, from its trigger to its last effect. Read the code. Do not
  infer from file names.
- Find the existing helper, pattern or library that already does part of this.
- Read the reason behind odd code in its commits before you change it.

**Done when** you can name each file on the path and what it passes to the next one.

## 3. Shape

- Choose the data first: the types, who owns each piece of state, and which states are impossible.
- Sketch two different shapes (types, signatures, modules). Choose the one where each fact has one
  owner and callers need to know the least. Write why the other lost.
- Prefer deep modules: much behaviour behind a small interface. Validate data where it enters the
  system, and trust the types inside. Skill: `codebase-design`.
- Settle a question that only running code can answer with a throwaway prototype. Skill:
  `prototype`.
- Draw the shape with `UNDERSTANDING.md`, part A. Record a decision that is hard to reverse as a
  short decision record.

**Done when** the diagrams, the types and the rejected option are written down. For a System, also
when the person has approved them.

## 4. Slice

- Cut vertical slices. Each one goes through every layer it needs and can be shown working alone.
- Put the riskiest slice first. Put a refactor that makes the change easy in its own slice before
  the change.
- Give each slice its check and the slices it waits for.
- Write the plan in a progress file, from `templates/progress.md`: the slices, then the proof, the review
  and the delivery. The person follows it in `AGENT-VIEW.md`.
- A rename or type change that breaks the whole codebase at once is the exception: add the new form,
  move the callers in batches, then delete the old form.

**Done when** each slice has a check and fits in one sitting.

## 5. Build one slice

- Red, then green: write one failing test at a public interface, then the least code that passes it.
  Then take the next behaviour. Skill: `tdd`.
- Expected values come from the specification or a worked example, never from the code under test.
- Write only what the slice needs: no unrequested options, no abstraction with one user, no handling
  for states that cannot occur.
- Every changed line traces to the request. Match the existing style. Report unrelated problems
  instead of fixing them.
- Make an operation that changes state safe to run twice.
- Tick the slice in the progress file at the moment it is done.

**Done when** the slice's check passes and the narrow checks are green. Only then start the next
slice.

## 6. Prove it

- Run the real thing as its user does: click it, call it, read the stored row. "It compiles" and an
  agent's own report are not proof.
- Try the inputs that would embarrass you: empty, huge, repeated, out of order, not permitted.
- For a bug, first build one command that fails because of this bug. Then fix the cause where the
  wrong state began, and look for the same fault elsewhere. Skill: `diagnosing-bugs`.
- When two fixes for one problem fail, stop fixing. Write down what both assumed and test that.
- To improve a number, fix the measurement first and record the baseline. Change one thing, keep it
  if the number improves by more than the noise, revert it if not, and log each try.

**Done when** each check from step 1 has a result you saw.

## 7. Review

- Remove first: dead code, wrappers that only forward, comments that repeat the code.
- Review the diff on two separate questions. Does it do what was asked? Does it meet the project's
  rules? Skill: `code-review`.
- Use `templates/reviewer.md` with a fresh agent when `WORKFLOW.md` calls for one.

**Done when** each finding is fixed or answered with a reason.

## 8. Explain

- Update the architecture note with `UNDERSTANDING.md`, part A, so it matches the code that was
  built.
- Give the person the walk-through: the path of one real request through the real functions.

**Done when** the note's diagrams match the code, and every function they name exists.

## 9. Ship

Follow `WORKFLOW.md` from step 7, and stop at the Ask lane.

## 10. Learn

- For each correction or surprise in this work, change what allowed it. A test, type or lint rule
  beats a written rule. Skill: `retro`.
- Propose the written rules. The person approves them.

**Done when** each correction has a check, a rule or a stated reason for neither.
