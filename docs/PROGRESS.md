# Progress: Atem: Echoes

## Resume here

1. Check that the PR of milestone 4 is merged. If it is open, finish it first.
2. Next: milestone 5 in [ROADMAP.md](ROADMAP.md), the Act 1 character redesign. Read "Facts for milestone 5" below.
3. Working rule: pause when the 5-hour usage reaches about 66 %, after finishing the open PR. Do not start a new milestone past that point.

## Milestones

| # | Milestone | Status | PR | Result |
|---|---|---|---|---|
| 1 | (earlier milestone) | Done | not recorded here | Finished before this file existed |
| 2 | Identity and Act 1 recorded events | Done | #101 | Title, single Architect, recorded room events |
| 3 | Visual bible | Done | #102 (359e0f3) | `docs/art/VISUAL_BIBLE.md` and the `?lineup=act1` sheet |
| 3b | Narrative bible | Done | #103 (6aa7301) | `docs/lore/BIBLE.md` and its sibling files; second Architect renamed to el Maestro de Hornada |
| 3c | Game audit against the bible, plus `docs/ROADMAP.md` | Done | #104 (a7b976f) | Text that broke canon fixed; `src/data/canonText.test.ts` guards it; open rows stay in section 3 of `docs/lore/MECHANICS.md` |
| 4 | Renderer fix and atlas bake | In review | #PRNUM | Default renderer visible again, automatic canvas fallback, actors on an atlas with normals from their own shape |
| 5 | Act 1 character redesign | Next | | |
| 6 | Impact table | Pending | | |
| 7 | Synth radio voice | Pending | | |
| 8 | Act 1 close | Pending | | |
| 9 to 16 | Reward clean-up, Acts 2 to 5, endings, polish, release | Pending | | See `docs/ROADMAP.md` |

The user's playtest is a list of things to try, delivered at the end. It does not block any milestone.

## Open notes

- **The hybrid renderer has not been seen on a real GPU since the fix.** Both causes of the empty scene came from our filters, not from software GL (see `hybridGlProgram.ts` and the note on `blendMode` in `postFxFilters.ts`).
- **The full-screen filters of the hybrid backend run at resolution 1**, so on a high-density screen the picture is softer than in canvas. Changing it costs GPU time: measure on a phone first.
- **Baking costs time while a room warms up.** With 30 enemies in software GL, script time at the 95th percentile and the worst warm-up frame are higher than with live drawing. The median with raster is equal or lower. Measure on a phone.
- **Glow above the 8 % limit in the old art:** null_sentinel, phase_stalker, volatile_husk, rift_siphon, repetidor, zigzag and aegis_lancer. M5 replaces that art.
- **Brun has no body in the game.** Today he is a radio voice and a storeroom. M5 has to design him and decide where he appears.
- **Targets in the visual bible are proposals** until M5 tests them in a real fight.

## Facts for milestone 5: how to add a baked body

1. Write a paint function around the origin, for example `(ctx, subject, clock, facing)`. It must use only that clock and facing.
2. Describe it with a `BakedBody` (`src/renderer/atlas/bakedBody.ts`) and draw it with `drawBakedBody`. Enemies only need a row in `ENEMY_BODIES` (`enemyBodies.ts`). If it returns false, paint live: the bake is waiting for its turn.
3. Put every input that changes the picture in `key` (state, colour, damage). Frame and facing are added for you.
4. All motion must be a multiple of `2π / loopSec`, or the loop jumps.
5. Bake a turning weapon as its own part with `turnsWhole`. Keep frames × facings under 100 per body: a first version with 200 to 300 filled the 64 MB and was slower than drawing live.
6. Normals come from the outline and the ink lines, so an ink line separates two volumes. Light comes from the `glow` colours: do not reuse them in the outline (that is why Ilsa and Teo have none today).
7. `getActorAtlasStats()` gives sheets, bytes and `clipped`. `clipped` above 0 means that a body needs a larger cell.
8. The hit flash is a mask that the atlas builds: do not paint a white version.
9. Still live: bosses, the pet, the archetypes missing from `ENEMY_BODIES`, the Portavoz while it lures, elite gear, plates, bars, rings and shadows.
