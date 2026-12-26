# Progress: Atem: Echoes

## Resume here

1. Check that the 3c PR is merged. If it is open, finish it first.
2. Next: milestone 4 in [ROADMAP.md](ROADMAP.md). Start with why the hybrid renderer shows an empty scene (open notes below), then bake the atlases.
3. Working rule: pause when the 5-hour usage reaches about 66 %, after finishing the open PR. Do not start a new milestone past that point.

## Milestones

| # | Milestone | Status | PR | Result |
|---|---|---|---|---|
| 1 | (earlier milestone) | Done | not recorded here | Finished before this file existed |
| 2 | Identity and Act 1 recorded events | Done | #101 | Title, single Architect, recorded room events |
| 3 | Visual bible | Done | #102 (359e0f3) | `docs/art/VISUAL_BIBLE.md` and the `?lineup=act1` sheet |
| 3b | Narrative bible | Done | #103 (6aa7301) | `docs/lore/BIBLE.md` and its sibling files; second Architect renamed to el Maestro de Hornada |
| 3c | Game audit against the bible, plus `docs/ROADMAP.md` | In review | #104 | Text that broke canon fixed; `src/data/canonText.test.ts` guards it; open rows stay in section 3 of `docs/lore/MECHANICS.md` |
| 4 | Renderer fix and atlas bake | Next | | |
| 5 | Act 1 character redesign | Pending | | |
| 6 | Impact table | Pending | | |
| 7 | Synth radio voice | Pending | | |
| 8 | Act 1 close | Pending | | |
| 9 to 16 | Reward clean-up, Acts 2 to 5, endings, polish, release | Pending | | See `docs/ROADMAP.md` |

The user's playtest is a list of things to try, delivered at the end. It does not block any milestone.

## Open notes

- **Hybrid renderer shows an empty scene in headless Chromium (software GL).** The filter shaders fail to link: `Precisions of uniform 'uInputSize' differ`. Declaring those uniforms `highp` clears the error, but floor and actors are still missing, so there is a second cause. It was not checked on a real GPU. M4 depends on this backend, so look at it first.
- **Brun has no body in the game.** Today he is a radio voice and a storeroom. M5 has to design him and decide where he appears.
- **Targets in the visual bible are proposals** until M5 tests them in a real fight.
