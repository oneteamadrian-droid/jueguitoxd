# Roadmap: Atem: Echoes

From prototype to finished game, ordered by player impact: if work stops after any merge, the game is already better and playable. Story: [CANON](lore/CANON.md), [ACTS](lore/ACTS.md). Look: [VISUAL_BIBLE](art/VISUAL_BIBLE.md). Status: [PROGRESS](PROGRESS.md).

## Done criteria for every milestone

1. You notice it while playing, not only in tests.
2. It meets the canon and answers the five questions.
3. Grey-card test: filled with flat grey, each body still shows its role.
4. 2-second test: a new player reads who is who in two seconds.
5. No drop below 60 FPS in the busiest room.

## Audit: what serves the bible

| System | Verdict | Reason | Save risk |
|---|---|---|---|
| `sceneDirector`, `storyFacts`, `radioComms`, `echoNamesSystem`, `fallenEchoSystem`, `act1RoomsSystem`, `NameWallPanel` | Keep; build on them | They are the story | New facts only add |
| `riftPressureRules`, resonantes | Keep | Answering has a price (rule 3) | None |
| `enemyArticulated*`, `squadAllyLayer`, `CharacterSprite` | Rewrite in 5 | Flat, alike; Names share Noise bodies | None |
| Domes in `roomNormalMapBake` | Replace in 4 | Every actor is lit as the same ball | None |
| `RADIO_VOICES` beeps | Replace in 7 | No character, no copied breath | None |
| `feel.ts` and per-weapon hit code | Merge into one table in 6 | Impact differs by code path, not by weapon | None |
| `relicSynergies`, `runFantasies` with catalysts, `doctrines`, runes, Crucible relics | Merge in 9: fantasies stay, tag synergies and doctrines fold in | Five layers answer "what is my build?" | High: codex and forge recipes store ids. Map old ids; never drop them |
| `narrativeEvents` without an act | Delete as Acts 2 to 5 get theirs | Could be from any game | Medium: codex holds ids. Reuse them, as Act 1 did |
| `reactiveEvents`, `decisionNodes` | Merge into the act events in 10 to 13 | Two more choice systems with no memory | Medium: runs in progress store pacts |
| `worldRegion*`, voltaic sanctum | Freeze; decide in 15 | Large and off the main path, but home to two canon bosses | High: waypoints, conquered regions |
| `crucibleMutators`, corrupted sectors | Keep as after-story "rehearsals" | Fits rule 4 | Low |
| `PetSystem` | Keep; Teo's question in 10 | Cheap, machines in canon | None |

## Milestones

Facts marked † exist. "Act 1 facts" means all ids in `storyFacts.ts`.

| # | Player-visible goal | Done when | Touches / deletes | Facts | Size |
|---|---|---|---|---|---|
| 4 | The default renderer always shows the game; bodies catch light by their shape | Cause of the empty scene found, scene visible under software GL, automatic fallback to canvas; Act 1 cast baked to colour, normal and emission atlases; before and after sheets match | `hybrid/*`, new atlas module / actor domes | none | L |
| 5 | Everyone in Act 1 is recognisable at a glance; Brun has a body | Visual bible section 9 passes; six different poses each; Lía and both echoes have own bodies | Act 1 actor layers, palette / replaced `enemyArticulated*` paths | reads `act1.brun.*`† | L |
| 6 | Every weapon hits with its own weight | One table sets hitstop, push, shake, flash and sound for all weapons; no local overrides; damage unchanged | `feel.ts`, `collisionImpactHelper`, weapons, sfx / scattered constants | none | M |
| 7 | You know who speaks before reading, and silence scares | Voice per person, three breaths (own, none, copied), priority mix, at most two total silences per act; the Echo speaks again in Acts 3 to 5 without lying | `sfxRadioComms`, `radioComms`, audio director / beeps | reads all | M |
| 8 | Act 1 ends as a story | See orders | see orders | see orders | L |
| 9 | Rewards you understand: one build language | One synergy panel; old saves load with ids mapped | audit row above / tag synergies, doctrines | none | M |
| 10 | Act 2: what will you burn? | See orders | act events, forge | see orders | L |
| 11 | Act 3: is it still you? | See orders | mirror rooms, radio | see orders | L |
| 12 | Act 4: why keep fighting? | See orders | living factions, Kael in the field | see orders | L |
| 13 | Act 5: can you let go? | See orders | the table as a room | see orders | L |
| 14 | Five endings and an epilogue from your facts | Each reachable from a test save; The Count shown only when met | `sceneDirector`, Hub / generic Act 5 oath screen | reads all; writes `end.*` | L |
| 15 | Polish | Difficulty, text size, subtitles, touch, co-op pass; fate of the regions decided | all | none | M |
| 16 | Release | Clean install, saves from every milestone load, store page, credits | build, docs | none | S |

### Orders inside the big milestones

Each order is one PR and leaves the act playable.

| Order | Content | Writes |
|---|---|---|
| 8a | Centinela scene, Order 9, the voices you left, a roll call shortened by rested Names | `act1.montes.*` |
| 8b | Gift of the one who stays: ammunition and medkit thrown before the gate closes | uses `act1.gate.*`† |
| 8c | Hub changes, the bell, the unassigned bed | none |
| 10a | Recorded Act 2 rooms, Noise of the casting, Nadir | `act2.nadir.joined`, `act2.yield.found` |
| 10b | Gallery Nine and the joke; Essence gets an owner | `act2.rian.*`, `act2.joke.found` |
| 10c | The fire decision, Olmedo | `act2.forge.*`, `act2.olmedo.*` |
| 11a | Rooms that remember you wrong, Anhel, copied breath | `act3.anhel.joined`, `act3.echo.revealed` |
| 11b | Nera, the list, Mara confesses | `act3.nera.*`, `act3.seren.*`, `act3.mara.confessed` |
| 11c | Soberano plays your habits | none |
| 12a | Living soldiers who can surrender, three warnings, Leal | `act4.echo.*`, `act4.leal.spared` |
| 12b | The nine, kilometre nine | `act4.watch.*`, `act4.kael.*` |
| 12c | Ada | `act4.ada.*` |
| 13a | Antechamber filled by those you saved, three armies | `act5.ishune.freed` |
| 13b | The table as a room; Voss | `act5.tape.found` |

## Making characters distinct (4 and 5)

| Technique | Use it for | Limit |
|---|---|---|
| Normals from the body shape | Volume under moving light | Baked once per atlas |
| Procedural noise, seeded | Rust, cloth, bone, wear | Never on faces or threat marks |
| Occlusion baked in the joints | Separating arm, weapon and torso | Must keep the value bands |
| Contact shadow | Feet on the floor, weight | Drawn live; shrinks with height |

Silhouette comes first: no texture repairs two bodies with the same outline.

## Outside evidence that changed a decision

| Decision | Evidence |
|---|---|
| Bake shaded bodies to sprites instead of drawing them live | Dead Cells renders 3D characters to 2D sprites with its own tool, and lights its scenery with normal maps ([80.lv](https://80.lv/articles/interview-with-the-developers-of-dead-cells)) |

PixiJS precision: a search found no matching report. Mixed default precision between vertex and fragment shaders is a hypothesis for milestone 4 to test.

## Order

The given order stands. One addition: milestone 9 sits before Act 2, because every new act would otherwise add rewards to five overlapping layers.

## What only a human can test

- [ ] 60 FPS on the user's PC in the busiest room, default renderer.
- [ ] Were you afraid at least once per act? Where?
- [ ] Did losing Ilsa or Teo matter ten minutes later?
- [ ] Did story ever hinder a fight?
- [ ] Two seconds, paused fight: name every role.
- [ ] Grey card: the same, without colour.
- [ ] Eyes closed: who is on the radio? Who does not breathe?
- [ ] Do two weapons feel different with the sound off?
- [ ] Co-op: does the guest understand the story?
