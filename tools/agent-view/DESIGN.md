# The look of the agent view

A sign painter at work: strong flat colours, one striped line per agent, and one giant sign that says
where it stands.

The brief: explosive, with transitions and motion design, and still easy to digest. So the page is loud
where something happens and calm everywhere else. Its structure (agents on the left, the stage in the
middle, files and actions on the right) was chosen from three layouts.

The values live in `view/view.css`, `view/paint.js`, `view/line.js` and `view/motion.js`. This file says
what they are for. Change both together. How the code works is in `docs/architecture/agent-view.md`.

## What makes it recognisable

1. **The painted line.** Three stripes, always in the same order. In the Plan it runs down through the
   finished steps. On the Map it runs from the agent to the part in use. In the Timeline it runs from left
   to right and climbs one level with every finished step.
2. **The giant sign.** The line ends in the number of the current step, a "?", a "!", a tick, loops or a
   coil. It is drawn, not typed: `view/line.js` holds the shapes, and no text font appears at this size.
3. **The burst.** When a step is done, its number flies apart into its own stripes, its band closes and
   the next one opens. When the whole plan is done, the tick does the same and a wave runs up through the
   steps. Nothing else on the page is this loud, because nothing else is this important.

## Colours

### The page

| Token | Light | Dark | Role |
|---|---|---|---|
| `--page` | `#FFFFFF` | `#101113` | List, panel, ruler of the Timeline |
| `--well` | `#F2F3F5` | `#1A1C20` | The ground of the Timeline, and the stage before the first answer |
| `--ink-1` | `#111111` | `#F2F3F5` | Text. The ground of a chosen button |
| `--ink-2` | `#5B5F66` | `#A4A9B1` | Second facts: status, project, times |
| `--rule` | `#E2E4E8` | `#2A2D32` | Hairlines in notes and tables |
| `--in-bg`, `--in-ink` | `#DDF6E3`, `#0B4A22` | `#0E3320`, `#B8F2CB` | Lines of code that came in |
| `--out-bg`, `--out-ink` | `#FFE1DC`, `#7A1408` | `#45160F`, `#FFC9BF` | Lines of code that went out |
| `--bad` | `#B3200E` | `#FF8E7C` | An action that failed, and nothing else |

### The agents

`view/paint.js` holds eight paints: vermilion, ultramarine, marigold, green, pink, sky, lime and
graphite. An agent gets the next free one when it first appears and keeps it in every view.

| Part of a paint | Where it stands |
|---|---|
| `hot` with `ink` | The step it is on, the part in use, the chosen agent |
| `deep` with white | The code, the ground of the Map, an agent that is closed, the page without agents |
| `doneWall()` | Finished steps. They run from `deep` towards `hot` |
| `todoWall()` | Steps to come. They run from `hot` towards the page |
| `stripes` | The line, outer edge first |
| `ask` | Wall, ink and stripes while it waits for your answer. Paler than any wall at work, so it stands out |

- Colour tells the agents apart. It never says good or bad, and a status always stands there in words too.
- Text has a contrast of 4.5:1 or more on its ground. `test/look.test.mjs` checks every paint with plans of
  1 to 19 steps, and it takes a new paint in by itself.
- A stripe keeps its place in the line when the wall turns light.

## Type

One family: Bahnschrift on Windows, DIN Alternate on a Mac, otherwise the font of the system. All digits
are equally wide, so a time that counts on does not move the words beside it. Weights: 400, 600, 700.

| Size / line | Weight | Used for |
|---|---|---|
| 13 / 18 | 400 | Second facts: status, project, times, details on pointing |
| 15 / 22 | 400, names 600 | Text, buttons, lists. The line is 20 in tight rows |
| 18 / 24 | 600, headings 700 | What the agent does now. Headings on the Map |
| 24 / 28 | 700 | Name of the agent, the file it changes. Titles in a small window |
| 32 / 36 | 700 | A long title of a step |
| 44 / 48 | 700 | The title of the current step |

Code is 13 / 20 in Cascadia Mono. Nothing but code uses that font.

## Space and shape

- Distances are steps of 4 px. Corners are square. Only a badge is round.
- No shadows and no cards. Where one colour meets another, there is the edge. On a mark, an outline means:
  not done yet.
- The line starts 16 px from the edge of the stage. It is 18 to 102 px wide, in whole thirds, so that the
  edges between its stripes stay sharp.

| Window | Layout |
|---|---|
| 1200 px and more | List 264 px, stage, panel 344 px. The Map and the Timeline cover the panel |
| 860 to 1199 px | List 240 px and the stage. The panel stands under the Plan, the other views leave it out |
| Under 860 px | One column. The agents are a strip of cards to swipe, and the page itself scrolls |

A phone is a layout of its own: the figure stands under the words, finished steps share one row, and
every control is at least 44 px high. The Timeline is the exception. Its marks are 26 px, with room for a
finger around them, and its table holds the same facts in rows.

## Components

| Component | Class | What it must keep |
|---|---|---|
| Agent in the list | `.agent` | Its sign, its name in two lines at most, its status in words. The chosen one fills with `hot` |
| Band of a step | `.band` | A sheet as tall as the stage. It only slides, and a later one covers the one before |
| Row of a step | `.row` | 44 px high and one line of text, 60 px for a helper. On a narrow stage two lines in 56 and 76 px |
| Word block | `.words` | First the step, then what the agent does now, then its last message |
| Badge | `.badge` | Rides on the tip of the line. Its icon is the action, and its ring turns while the action runs |
| Part of the harness | `.field` | Fills with `hot` from the point where the line touches it |
| Lane | `.lane` | One per agent. The chosen one is tall and has one row per step |
| Details on pointing | `.tip` | They add, they are never the only place |
| What it did | `.feed` | Stops on the line. A failed one is red and says so |
| Notice | `.lost` | Says what stopped and what to do. The page ends above it, so its last lines can be read |

| State | How it shows |
|---|---|
| Pointing | A mouse only. Words get darker, get an underline or move 6 px. An agent shows a strip of its colour |
| Focus | A ring of 3 px in the colour of the text |
| Pressed | A little smaller while it is held: a button 97 %, a mark 90 to 95 % |
| Chosen | Filled |
| Empty, loading, not connected | A sentence, never an empty box |
| No agent at all | The line comes down, coils up and rests, under the words or beside them, where it can be bigger |

Nothing here is ever disabled, because the page changes nothing.

## Motion

| Curve | Value | For |
|---|---|---|
| out | `cubic-bezier(0.23, 1, 0.32, 1)` | What comes, goes or answers a press |
| door | `cubic-bezier(0.77, 0, 0.175, 1)` | What stands there already and moves |
| hand | `cubic-bezier(0.5, 0, 0.12, 1)` | The line while it writes |
| linear | | The ring that turns, and the line when it pulls back |

| What moves | Time | Curve |
|---|---|---|
| The colour of a button | 150 ms | `ease` |
| A press, an arrow, a small mark | 160 ms | out |
| Details on pointing | 125 ms, first after 240 ms, the next ones at once | out |
| New words | 180 to 240 ms. The first ones of a view 320 ms, 50 ms apart. Old ones leave in 90 to 200 ms | out |
| The fill of the chosen agent | 220 ms | out |
| The line under the tabs | 260 ms | door |
| The notice | In 260 ms, out 160 ms. When it stands, the page makes room at once | out |
| Rows that make room | 280 ms. A new row drops in after 80 ms, for 240 ms | out |
| Another view | 380 ms, uncovered from the side you go to | out |
| The first agent | 380 ms, uncovered from above. A Plan with the panel beside it: from the left | out |
| A band or a lane opens or closes | 520 ms | door |
| Colour floods the new band | 640 ms | out |
| The line writes its sign | 700 ms | hand |
| The line runs to another part of the Map | 420 ms along the agent, 460 ms out to the part | door, hand |
| A number flies apart | 900 ms. At the end of the plan 1500 ms | |
| The ring of a running action | One turn in 1.1 s | linear |

Only `transform`, `opacity` and `clip-path` move, with two exceptions. Both are heights:

- The boxes on the Map share a column. With a transform there would be gaps between them, and a line that
  ends beside its box. It happens only when a text gets one line more or less.
- On a phone the page goes on below the Plan. The end of its sheet comes along with the last row, and the
  panel below comes along with it.

## Rules

Most of these come from faults that were seen on the screen.

### Words

- The words come first. After a click they can be read within a quarter of a second. The paint may take
  longer, and it never blocks the next click.
- Long names break, they never push a column wider. One rule on `:root` does this for the whole page. Text
  that has to stay in one line ends in "…" and can be read in full in another place.
- No word stands alone in a last line.
- A time that counts on stands apart from the words. Otherwise the words come in again every second.

### Motion

- Everything starts from what is on the screen now. Never turn a running animation round with `reverse()`
  or another `playbackRate`: Chrome then shows the element without its animation for two frames. Read the
  present values, cancel, and start a new one.
- Never let two animations cancel each other out. They come apart as soon as one is interrupted.
- What is on its way out and is wanted again gets taken back. It is not built a second time.
- What gains or loses room above it slides. The others make room first, then the new row comes in.
- A label that has to jump fades out where it was and comes in where it will be.
- A shape between two states has its last form just before the last moment, or it springs into place.
- A sheet never changes its place in the pile and never hides while it can be seen.
- A pressed button stays under the pointer, also when the stage has to scroll.
- Look at pictures of a motion, frame by frame. The numbers can be right while the screen flashes.

### Keys, focus and screen readers

- A key changes the page at once. So do the first picture, an address that was typed, and a page that
  comes back from the background. Such a change sets the class `still`, and every function that starts its
  own motion gets it as a parameter.
- A control that leaves the page hands its focus on: in the Plan to the title of the open step, otherwise
  to the chosen agent.
- What is folded away is `inert` as a whole. The order in the page is the order on the screen.
- A row that only moves is moved with `moveBefore()`. Taken off and put back, it would lose its focus.
- Every drawing is hidden from a screen reader and has words beside it.

### Touch and small screens

- A tap tells what pointing tells.
- A scroll may move open details but never open them. The next touch takes them away.
- Nothing sticks out sideways. A label that nobody can see still takes room.
- What stands below the Plan stays still while a step runs. So an open step keeps the height it has
  reached, also when the next action has a shorter name.

### Settings of the person

- Less motion: only colour and opacity change. The ring stands still and is full.
- High contrast in Windows: what is chosen gets a frame, and the small drawings keep their colours.
- Zoom or another screen: a drawing is made again when its pixels change, or it stays soft.

## What it leaves out

No small heading above a heading, no bar beside a box, no text with a gradient, no ring that shows a
percentage, no rays around a middle point, no sound.
