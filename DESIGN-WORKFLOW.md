# The design workflow

How to build an interface that matches its reference and stays consistent, without the person
prompting each fix. Follow every step for any change a person sees. `AUTHORITY.md` still decides who
approves what.

`{kit}` is the folder that holds this file.

## What wins when advice disagrees

1. The person's words and their reference.
2. The project's `DESIGN.md` and existing components.
3. Accessibility and the platform's conventions. If 1 or 2 breaks these, say so and offer the
   nearest version that does not.
4. The skills and guides below. Their bans on fonts, colours or layouts are defaults for when
   nothing above decides.

## 1. Read the brief

- Name the surface, who uses it, and the one thing they came to do.
- Name its kind. A page that **persuades** can be bold. A tool people **operate** needs precision
  and familiar patterns. A page people **read** needs structure. A page people **experience** lets
  the work lead.
- Load the design skill that is installed, `impeccable` first, and use its playbook inside these
  steps. Its question rounds end when the person has given a reference.

**Done when** the surface, user, task and kind are written in two lines.

## 2. Get the reference

- **The person gave one:** that choice is made. Do not offer alternatives. Go to step 3.
- **They gave none:** find two or three real products that solve this problem well, open them, and
  show them with a letter each and one recommendation. Use `{kit}/vendor/emil/ui-research/SKILL.md`.
  Then wait for the pick.
- **They want options for a new look:** build two or three that differ in layout and idea, not only
  in colour. Show them on the real screen.

**Done when** there is a reference you can open, and the person chose it.

## 3. Measure the reference

Do not work from an impression. Extract values:

- **A web address:** run the checker (step 5) on it at the same widths. Its "in use" lines give
  sizes, weights, radii and fonts. Read the rest from computed styles.
- **An image:** view it at full size, then crop and zoom into each region. Estimate values from a
  known size in the image. Mark each one as an estimate.

Write a **reference sheet** with one row for each of these:

| Trait | What to record |
|---|---|
| Layout | Grid, content width, alignment edges, what sits above the fold |
| Density | Space inside components, between them, and between sections |
| Type | Families, the size steps, weights, line height, letter spacing |
| Colour | Background, surface, text, border and accent, and how much area each covers |
| Shape | Radii, borders, shadows |
| Components | Each button, field, card and nav item, with its size and states |
| Imagery | Icon style, photos, illustration |
| Motion | What moves, for how long, with which curve |
| Signature | The two or three details that make it recognisable |

Take the system, not the property: no copied logos, brand names, illustrations or text. Use the
project's real content.

**Done when** every row has a value or "none", and the signature row is filled.

## 4. Fix the system, then build

- Write the values into `DESIGN.md` at the project root: the mood in one sentence, colours with
  their roles, the type scale, spacing, shape, components and motion. If the file exists, extend it.
- Put the same values in the code as tokens. Components use tokens only.
- Without a reference value, use a 4 px spacing base, at most six text sizes, two or three weights,
  one accent colour and one radius family.
- Build the shared components first, with every state: hover, focus, pressed, disabled, loading,
  empty and error. Compose screens from them. A second version of a component needs a reason.
- Lay out the phone width and the desktop width as two designs, not one that shrinks.

Load a guide only when the work needs it:

| Work | Guide |
|---|---|
| Apple-like feel, gestures, springs, translucent layers | `{kit}/vendor/emil/apple-design/SKILL.md` |
| Animation of one element | `emil-design-eng` skill |
| Several elements that move together | `{kit}/vendor/emil/choreograph/SKILL.md` |
| Phone browser behaviour | `{kit}/vendor/emil/mobile-native/SKILL.md` |
| Palettes, font pairs, accessibility rules, framework advice | `python -I {kit}/vendor/ui-ux-pro-max/scripts/search.py "<2 to 5 words>" --domain <ux, color, typography, style or chart>` |
| Charts | `dataviz` skill |

**Done when** the screen runs with real content, and no component holds a raw colour, size or space
value.

## 5. The loop

Run this without asking the person. They see the result, not each round.

Start a log file outside the commit, one line per round: round, checker total, open differences, what
changed.

**Each round:**

1. **Measure.** Run the checker on every page the change touches, plus one existing page to compare
   against:
   `node {kit}/tools/ui-check.mjs <url>... --widths 1400,390 --out <scratch folder>`
   For a page behind a login, open it in a signed-in browser tool, take the screenshots there, and
   evaluate `{kit}/tools/ui-probe.js` in the page. If `impeccable` is installed, also run its
   `detect` command.
2. **Look.** Open the screenshots beside the reference at both widths. Go through the reference sheet
   row by row and write each difference as *where, what the reference does, what ours does*. "Looks
   close" is not a finding.
3. **Judge.** Give each difference a level. **A**: wrong at a glance, or it blocks the task. **B**:
   visible when compared. **C**: only a designer would notice.
4. **Fix the cause.** Change the token or shared component, not the one instance. Fix every A, then
   every B. Group the fixes, then measure again.
5. **Keep or revert.** If a round makes the total or the look worse, revert it and try another cause.

**Stop when** two rounds in a row show:
- the checker total is 0, or each remaining item has a written reason
- no A or B difference is open
- the primary task works by mouse, touch and keyboard

**Also stop, and report what is open,** after 8 rounds, or when two rounds in a row fix nothing. Say
so plainly. Do not call it finished.

The checker measures consistency, not beauty. A page can score 0 and still look poor, so step 2 of
the round is never skipped.

## 6. Try to break it

- Feed it realistic bad data: long names, no items, one item, thousands of items, missing images,
  other languages. Use `{kit}/vendor/emil/break-ui/SKILL.md`. Run its fixes yourself when they do not
  change the design. Ask when they do.
- Interrupt each animation halfway: `{kit}/vendor/emil/interrupt-ui/SKILL.md`.
- Review motion against `{kit}/vendor/emil/review-animations/SKILL.md`. Turn on reduced motion.
- If the page jumps while loading, use `{kit}/vendor/emil/fix-layout-shift/SKILL.md`.
- If anything changed, run one more round of step 5.

**Done when** each case was seen on screen and passes, or is listed as open.

## 7. Fresh eyes

Give the screenshots, the reference and the brief to a reviewer that did not build the screen: a
fresh agent where the project allows one, otherwise look again after closing the code. Ask for the
three largest differences from the reference. Fix each A and B, then measure once more.

**Done when** the reviewer finds no A or B.

## 8. Hand over

Show the final screenshots beside the reference, at both widths. State the rounds run, the first and
last checker totals, what is still different and why, and what was not tested. Then follow
`WORKFLOW.md` to ship.

## 9. Keep the taste

When the person corrects a design, record it as a rule in `DESIGN.md`: the class of element, the
value and their reason. Use `{kit}/vendor/emil/learn-taste/SKILL.md`. Show the rules before you write
them. If they say it applies everywhere, propose it for `{kit}/TASTE.md`, and read that file in step
1 when it exists.
