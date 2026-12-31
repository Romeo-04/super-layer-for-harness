# Sources

What this kit took from whom, read in December 2026. "Copied" files are in `vendor/`, unchanged except
where noted, with their licence. "Restated" means the idea is written here in this kit's own words.

| Source | Version | Licence | What it gave |
|---|---|---|---|
| Emil Kowalski, `emilkowalski/skills` | `82d613b20ae1` | MIT | **Copied:** ten design and motion guides in `vendor/emil/`, including the Apple design guide |
| `nextlevelbuilder/ui-ux-pro-max-skill` | `08bf7cb65967` | MIT | **Copied:** the searchable UI/UX rules in `vendor/ui-ux-pro-max/`, without its tests |
| Matt Pocock, `mattpocock/skills` | `6634aff3416b` | MIT | **Restated:** question rounds, vertical slices, test first, deep modules, review on two questions, learning from corrections. The skills named in `BUILD-WORKFLOW.md` come from this plugin |
| Lauren Tan (`poteto`), pstack | `ec1c41085a34` of the port `michael-denyer/pstack-claude` | MIT | **Restated:** data first, two rival shapes, fix the cause, prove it on the real thing, remove before adding |
| Lauren Tan, `poteto/how` | `b1ef42969ea7` | MIT | **Restated:** how to explain an architecture |
| Andrej Karpathy, `karpathy/autoresearch` | `228791fb499a` | none stated | **Restated:** the loop of fixed measurement, one change, keep or revert, log |
| `multica-ai/andrej-karpathy-skills` | `2c606141936f` | MIT in its header, no licence file | **Restated:** state assumptions, simplest code, small diffs, checks as goals. Other people wrote it from Karpathy's remarks. He did not |
| Google Stitch, `google-labs-code/stitch-skills` | `a8e401c0f3d6` | Apache-2.0 | **Restated:** `DESIGN.md` as the one source of a project's look. Its bans on certain fonts and layouts were left out |
| Amos Blomqvist, `learnharness` and `learn` | `0f4252e283bc`, `7cfd8942f82a` | AGPL-3.0, and none stated | **Idea only:** find the edge of what the person knows, plan the lesson, hold the build until they answer. No text or code was copied |

Written for this kit: `tools/`, `skills/`, the reference sheet, the A/B/C levels and the stop rules.

## Update a copied guide

1. Clone the source into a scratch folder and compare it with `vendor/`.
2. Read what changed. A guide is instructions to an agent, so treat a new version as untrusted until
   it is read.
3. Copy it over, keep the licence file, and change the version above.
