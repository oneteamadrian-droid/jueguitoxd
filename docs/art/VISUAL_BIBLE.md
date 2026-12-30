# Visual bible: Act 1 cast

Rules for the characters, applied in milestones 4 (atlas bake) and 5 (redesign). Every rule can be checked on the lineup sheet.
"Now" values were measured with that sheet at the end of M5; the sizes were measured again with the current shared actor scale (section 6). Later acts follow the same targets.

## 1. How to measure

Open the game with `?lineup=act1`. Each row of characters appears in colour and, right below, in greyscale of equal luminance.

| Option | Effect |
|---|---|
| `pose=idle\|move\|charge\|hit\|hurt\|fall` | Sets the real entity state. The header links do the same. |
| `zoom=2` | Screen px per world px. Default 1.32, the real desktop camera zoom. |
| `t=0.6` | Frozen animation clock in seconds. The same `t` gives the same picture. |
| `play=1` | Animates. |

`window.__lineup` holds `floorL` and, per character, `widthPx`, `heightPx`, `meanL`, `p10L` and `p90L`.

- **Units.** Sizes are world px. Value is CIE L\*: 0 black, 100 white.
- **Body only.** Text, floor shadows, floor rings, elite auras and wavering signals are left out. Weapon and ink outline count.
- **Light.** The sheet uses flat light. It does not include the deferred lighting of the hybrid backend, so judge that in the game.
- **Before/after.** Capture the same URL on `main` and on the branch.

Code: `src/debug/lineup/`. The cast list is `act1Cast.ts`. It calls the game's own factories and layer functions.

## 2. The cast now

Floor: L 6 (median of the room; the central landmark reaches L 33). Ink outline: L 2.

| Character | Drawn by (`src/renderer/figures/`) | Hit radius | Body W×H | Mean L | p90 L |
|---|---|---|---|---|---|
| Hero | `heroFigure.ts`, `heroHeads.ts`, `heroBacks.ts`, `heroClothes.ts`, `heroGear.ts` | 16 | 48×48 | 42 | 76 |
| Ilsa | `allyFigures.ts` | 14 | 33×42 | 40 | 69 |
| Teo | `allyFigures.ts` | 14 | 29×39 | 37 | 68 |
| Brun | `brunFigure.ts` | none | 41×36, crates included | 35 | 62 |
| Lía | `nameFigures.ts` | 19 | 32×49 | 64 | 79 |
| Eco de Ilsa | `allyFigures.ts`, Name look | 19 | 45×51 | 64 | 82 |
| Eco de Teo | `allyFigures.ts`, Name look | 19 | 45×47 | 61 | 83 |
| Repetidor with a Name | `nameFigures.ts` | 17 | 35×47 | 64 | 81 |
| Repetidor without a Name | `nameFigures.ts`, Noise look | 17 | 34×44 | 20 | 42 |
| Portavoz (luring) | `nameFigures.ts` | 18 | 26×46 | 22 | 47 |
| Noise: feinter | `noiseSoldiers.ts` | 19 | 50×38 | 23 | 47 |
| Noise: sniper | `noiseSoldiers.ts` | 17 | 47×47 | 21 | 38 |
| Noise: lancer | `noiseSoldiers.ts` | 19 | 54×38 | 24 | 45 |
| Noise: bulwark | `noiseSoldiers.ts` | 25 | 58×55 | 24 | 45 |
| Noise: swarmer | `noiseMachines.ts` | 14 | 49×31 | 19 | 37 |
| Noise: zigzag | `noiseSoldiers.ts` | 16 | 46×36 | 24 | 47 |
| Noise: aegis_lancer | `noiseSoldiers.ts` | 21 | 41×43 | 26 | 48 |
| Noise: cinder_mortar | `noiseMachines.ts` | 19 | 37×35 | 23 | 44 |
| Noise: null_sentinel | `noiseMachines.ts` | 20 | 30×41 | 22 | 45 |
| Noise: phase_stalker | `noiseMachines.ts` | 17 | 36×39 | 22 | 45 |
| Noise: rift_siphon | `noiseMachines.ts` | 18 | 43×39 | 23 | 42 |
| Noise: volatile_husk | `noiseMachines.ts` | 17 | 35×35 | 21 | 40 |

The hero row uses the default look and the Zapa trade. Sizes include the light contour, weapons, trade gear and antenna, after the shared actor scale.

## 3. Value

Flat light, mean L of the body in `idle`, measured with the sheet.

| Layer | Target mean L | Also |
|---|---|---|
| Floor | ≤ 10 | p90 ≤ 20 where fights happen; landmarks may go higher |
| Noise | 18 to 30 | p90 ≤ 60, except one light accent under 5 % of the body |
| Living allies (Ilsa, Teo, Brun) | 34 to 42 | |
| Living Sahri (Yhara) | 52 to 58 | a target, not yet measured with the sheet |
| Hero | 42 to 50 | must hold with every armour colour; his p90 (76) is the highest of the armed bodies |
| Names | 60 to 70 | pale and low in contrast inside: p90 − p10 ≤ 45 |
| Threat marks | peak ≥ 90 at the moment of the hit | thin lines or small areas, never a whole body |

- The means count ink. A body built from plates, straps and joints has far more inner ink than the flat icons these bands were first written for (allies 38 to 46, hero 50 to 58, Names 64 to 74). Lifting the fills to reach them washed the materials out and burned the hero to white under the hybrid lamp, so M5 moved the bands down and kept their order.
- Noise and allies keep 8 L or more between them, and so do hero and Names. Hero and allies touch: contour, crest and shape separate them.
- **Hero.** Armour colours run from L 17 to L 66. `withLightness` lifts the big plates to L 72 whatever the player picks; the second row of plates and the cloth keep the picked colour. The light contour is fixed.
- **Hybrid light.** The deferred filter has a soft shoulder above 0.55, so light bodies keep their plates next to a lamp. A combat mask tells it who is who: the hero and the squad have a ceiling of light, enemies have a floor and a thin contour, and glow is taken away over bodies and threats. The numbers are in `src/data/combatReadability.ts`.
- **Floor decoration.** Grates, cables, stains and pools are drawn at `FLOOR_DECOR_ALPHA` (1: the owner wants the rooms at full detail). Keep threats readable with their own rims and layers, never by fading the room.
- **Outline.** The outer contour is a rim of at least 1.5 drawing px (about 1.2 world px after the shared scale), 25 L or more above the floor. Ink stays for inner lines.
- **Threat.** `PLAYER_THREAT_HEX` is only L 56. In greyscale the warning needs its light edge: `DANGER_ROLE_HEX`, L 96.
- **Hit flash.** White for 60 ms (`FEEL.hitFlash.enemySolidWhiteSec`) is the only time a body may leave its band.

## 4. Shape

Test: fill the body with one flat grey at real zoom. Its role must still be clear.

| Character | Base shape | One feature nobody else has | Never |
|---|---|---|---|
| Hero | Upright wedge, wide shoulders | The tool of the trade on the back, drawn last when seen from behind | Round or crouched outline |
| Ilsa | Wide block | Shield as tall as she is, on the facing side | A blade |
| Teo | Narrow and tilted, heavy pack | Antenna and satchel | A shield |
| Brun | Low and broken: seated or leaning, one arm on the wound | The only human who is not standing | A raised weapon |
| Yhara | Tall bell: a cape from the shoulders to the shin, bare head | Blue cord with seven knots round the forearm; the only one who kneels | Runes or spikes |
| Noise | Spikes and wedges, wider than tall, leaning at its target | No face: one slit or one lens | A human head and neck |
| Names | Human figure, upright, arms down | A gap or offset slice in the body, and a visible face | Spikes |
| Portavoz | Copies a human figure | Mask that splits | Meeting the Names band while it lures: the trick must be learnable |

- Lía, Eco de Ilsa and Eco de Teo each need their own body. The two echoes keep the living ally's outline (shield, antenna) with the Name treatment.
- Noise has nobody inside (CANON): no face, no gesture of pain. Living people and Names do have them.
- Any two characters that can share a room must differ in at least two of: height by 15 %, width-to-height ratio by 25 %, mean L by 8.

## 5. Colour

Colour confirms the role; it never carries it alone. All values come from `src/data/visualPalette.ts`. New roles are added there first.

| Role | Hue | Source |
|---|---|---|
| Hero | Player's armour plus visor light | saved look; rim from `getPalette().hero` or `ui` |
| Ilsa | Cyan | `ELEMENTAL_LIGHT_HEX.frost` |
| Teo | Amber | `getPalette().pickup` |
| Brun | Olive green, same as his radio colour | radio catalogue (`#a3e635`); add a role to the palette |
| Noise | Dull steel and rust, saturation ≤ 45 %, one accent | new palette entries; replaces `ENEMY_CONFIGS` body colours in M5 |
| Names | Bone white with violet in the cuts | `getPalette().ui`, `ELEMENTAL_LIGHT_HEX.void` |
| Threat to the player | Crimson with a cream edge | `PLAYER_THREAT_HEX`, `DANGER_ROLE_HEX` |

- No body fill may be in the threat family: `isDangerHue(fill)` must be false.
- Noise may not use Ilsa's cyan or Teo's amber as its main fill.

## 6. Size

On screen, 50 world px are 66 px on desktop (zoom 1.32) and about 42 px on a 390 px tall phone in landscape (zoom 0.83).

Every character that is not a boss shares one scale, `ACTOR_VISUAL_SCALE` in `src/data/actorScale.ts`: 0.7 wide and 0.66 tall, shrinking towards the feet. The table is in world px **after** that scale. Art is still drawn at its full numbers (divide by the scale), and `figure.size` multiplies on top. Bosses and furniture (`kind: 'prop'`) keep their own size.

| Character | Height now | Target height | Target width |
|---|---|---|---|
| Hero | 48 with crest and contour | 42 to 50 | 40 to 50 with weapon |
| Ilsa | 42 | 38 to 44 | 30 to 44 with shield |
| Teo | 39 | 36 to 41, antenna included | 25 to 32 |
| Brun | 36 with crates | 29 to 37, seated | 35 to 43 |
| Yhara | not yet measured with the sheet | 42 to 47 | 24 to 32 |
| Names | 46 to 51 | 40 to 52 | 25 to 46 |
| Light Noise (swarmer, volatile_husk, zigzag) | 31 to 36 | 26 to 37 | 33 to 50 |
| Standard Noise | 35 to 47 | 33 to 48 | 30 to 55 |
| Heavy Noise (bulwark) | 55 | 46 to 56 | 55 to 63 |

- The contour adds about 3 px on each axis. M5 widened the Noise ranges because each figure needs its own proportions: the sniper and the null_sentinel are thin and tall on purpose, the lancer and the swarmer long and low.
- **Hit radii do not change.** They are balance numbers. Bodies grow upwards from the feet.
- The feet stay at `y + radius × 0.9`, where the contact shadow is drawn now.
- Bars and plates sit above the head: `enemyTopPx` and `figureTopPx` read the `height` of the figure and apply the shared scale.

## 7. Animation

| State | Frames | Length | Must read as |
|---|---|---|---|
| Idle | 4 | 0.8 s loop | Breathing. Noise twitches instead: it does not breathe. |
| Move | 6 | 0.5 s loop | Lean and steps, not a sliding body |
| Charge | 4 | stretched to `telegraphDuration` | Outline changes by 15 % or more in width or height |
| Hit | 2 | 0.09 s enemies, 0.16 s hero | White, then recoil |
| Hurt | 4 | 0.8 s loop, below 35 % HP | Lower posture. Noise loses pieces. |
| Fall | 6 | 0.3 s enemies | Each character falls in its own way. A Name that rests fades; it does not break. |

Frame changes follow the existing simulation timers and never alter them (`figurePose.ts`). Two more poses fill gaps: `strike`, the instant after a charge, and `limp`, walking while hurt. A Name that rests uses `rest`.

## 8. Atlas (M4)

- **Cell.** 144×124 world px with the origin at (72, 88). Heavy Noise uses 168×140. Loose parts use 120×120, or 160×160 for lances and wide shields, with the origin in the centre. The stored picture is trimmed to the painted pixels, so a roomy cell costs no memory.
- **Resolution.** Bake at the camera zoom times the device pixel ratio, rounded up, with a maximum of 3.
- **Channels.** Colour; normals; emission; hit flash (a white mask without the ink). Each frame is one small sheet with its four channels. The contact shadow is drawn separately on the floor because it shrinks with height (`computeShadowMetrics`).
- **Normals** follow the body shape: the whole outline bulges, and so does each plate between ink lines. An ink line is therefore also an edge for the light. Only live actors keep the round dome.
- **Emission** holds only eyes, visors, weapon cores and the cuts of the Names: at most 8 % of the body. It is chosen by colour: every pixel painted in a colour of the `glow` list of the body gives off light, so do not use that colour in the outline or the fill.
- **Memory.** Everything but colour is at half resolution. A trimmed frame at 2× takes about 64 KB. Frames are baked when first needed and the least recently used ones leave at 64 MB.
- **Facings.** A body that turns as a whole needs 8 pictures and a weapon 12: the rest of the angle is applied when drawing. Bake a turning weapon as its own part. An upright body that only moves its eyes needs 6 to 8; frames × facings above 100 per body is too much.
- **Warming.** `warmFigures.ts` bakes ahead in quiet frames; a frame that waits shows the last picture of the same character.
- **Same entry points.** Keep `drawSinglePlayer`, `drawSingleEnemy` and `drawSquadAlly` as the way in, so the lineup shows the baked result with no change.

## 9. Acceptance

1. In greyscale at default zoom, a person who has not seen the sheet names the role of each character within 2 seconds. This needs a human; code cannot prove it.
2. Every mean L is inside its band (section 3) and every size inside its target (section 6).
3. The six poses are different pictures for each character, including the hero's fall.
4. No body fill is in the threat family.
5. The same holds in a real fight in both backends, on desktop and on a phone.
