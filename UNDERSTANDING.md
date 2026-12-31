# Understanding what gets built

Part A explains software with diagrams and a trace through the real code. Part B teaches it, and
holds the build until the person can explain it.

Part A runs in every Feature and System build. Part B runs only when the person asks for it.

# Part A: The architecture note

Write one note per feature or subsystem, at `docs/architecture/{name}.md` unless the project has
another place. Use `templates/architecture-note.md`.

## Draw the views that answer a question

| Question | Diagram (Mermaid) | When |
|---|---|---|
| What are the parts, and which depends on which? | Component: `flowchart` | Always |
| What happens, in order, when someone does X? | Sequence: `sequenceDiagram` | Always. One for the main path, one for the most important failure |
| What are the types, what do they hold, what do they call? | Class: `classDiagram` | When the change adds or reshapes types or modules |
| Which states can this be in, and what moves it? | State: `stateDiagram-v2` | When something has a lifecycle, such as an order, a session or a request |
| Where does each part run, and what crosses the network? | Deployment: `flowchart` with a `subgraph` per machine | When there is more than one process |

Rules for every diagram:

- It answers one question. Write that question above it.
- It uses the real names from the code. In a sequence diagram, label each arrow with the real
  function or route, and the data it carries.
- It holds about nine boxes at most. Split a larger one.
- One sentence below it says what to notice.
- Check that it renders. Then check each name against the code with a search.
- Mark a diagram of code that does not exist yet as **Planned**. Redraw it from the code afterwards.

## Go down to the code

Diagrams show the shape. The trace shows how it works. Follow one real input with real values:

1. **Entry.** The exact line where it arrives, as `file:line`.
2. **Each hop.** The function, what it receives, what it changes, what it returns. Show the value
   before and after.
3. **Underneath.** What the framework, runtime or database does that the code does not show: what is
   awaited and what runs meanwhile, what is copied and what is shared, which query runs and which
   index it uses, where the memory or connection is released.
4. **Exit.** What the person sees and what is stored.
5. **Failure.** The same trace when one hop fails: who notices, and what is left half done.

Then state the cost that matters (time, memory, queries or network trips) and how it grows. Say why
this shape was chosen over the one that lost, and the fact that would reverse that choice.

**Done when** someone who has not read the code could name the function that runs at each step.

# Part B: Learn while building

The person learns the design by reasoning about it before the code exists. The agent plans, explains,
asks, and builds. The code waits for the person's understanding.

The rule: **"yes, I understand" is not evidence.** An answer is.

## 1. Find the edge

- Ask what they want to be able to do afterwards: explain it in an interview, change it alone, debug
  it, or rebuild it from nothing.
- Read `learning/LEDGER.md` in this kit. Ask one or two questions on ideas marked shaky or not
  revisited lately.
- List the ideas this build rests on. For each one the person might lack, ask a question they
  answer. If they get it right, ask a much harder one. If they miss, ask an easier one. Stop at the
  point between the two.

**Done when** each idea is marked *solid*, *shaky* or *new* from an answer, not from a guess.

## 2. Plan the build and the lesson together

- Make the build plan with `BUILD-WORKFLOW.md`, steps 1 to 4.
- Draw a small map of ideas: what each slice needs the person to know, and which idea rests on which.
- Show the plan, the component diagram and the idea map. Ask what they would change. Wait for the
  go-ahead.

## 3. For each slice: teach, check, build, trace

**Teach.** Start from the problem, not the solution. Show what goes wrong with the obvious approach,
and let the person propose the next move. Then show the real design with its diagram. Tie each new
idea to one they already hold. Teach one idea at a time.

**Check.** Ask at least one of each kind, about this slice, one at a time. Wait for each answer:

| Kind | Example |
|---|---|
| Trace | "A user submits the form twice, quickly. Which functions run, in what order?" |
| Predict | "The database is down at step 4. What does the user see, and what is stored?" |
| Defend | "Why a queue here and not a direct call? When would that be wrong?" |

- Ask for the answer in their own words. Use choices only for a quick check. Then make every choice
  the same length and style, make each wrong one a mistake people really make, and recommend none.
- **Right:** say what made it right, then go on.
- **Partly right:** name the part that is right and ask about the gap.
- **Wrong:** do not repeat the explanation louder. Find the belief that produced the answer, teach
  that with a different example, then ask a *new* question.

**The gate.** Build the slice after the person has answered all three kinds. If they say "skip" or
"just build it", build it, and log the idea as *open*. It is their choice, and not to be argued with.

**Build.** Build the slice with `BUILD-WORKFLOW.md`, step 5. Offer them the piece that carries the
main idea: give the failing test and the signature, and let them write the body. Give hints from
general to specific before you give the answer.

**Trace.** Walk through the finished code as in part A. Before you run a test, ask what it will
print. Then change one line so that it breaks, and ask them to predict how.

## 4. Close

- Ask for a two-minute explanation of the whole system, as if to a new teammate, without looking.
  Compare it with the diagrams. Correct only what is wrong or missing.
- Update `learning/LEDGER.md`: one line per idea with its state, the date, and the belief to correct
  if there was one.
- Say what is solid and what is still open, honestly.

**The ledger holds ideas, not projects.** Write "idempotency keys: solid". Never write code, names or
details from an employer or client. It is private and stays out of every repository.

## Keep it worth their time

- Skip what they already showed they know.
- Match the depth to the goal from step 1. A one-line change does not need a lesson.
- Check a fact you are not sure of in the documentation before you teach it. If you taught something
  wrong, say so at once.
