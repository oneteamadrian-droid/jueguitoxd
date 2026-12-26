# Visual bible: Act 1 cast

Rules for the character work of milestones 4 (atlas bake) and 5 (redesign). Every rule can be checked on the lineup sheet.
"Now" figures were measured on 2026-12-26 with that sheet. "Target" figures are decisions for M4 and M5, not yet in the game.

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

| Character | Drawn by | Hit radius | Body W×H | Mean L | p90 L |
|---|---|---|---|---|---|
| Hero | `drawSinglePlayer` → `drawCharacterSprite` | 16 | 52×50 | 20 | 72 |
| Ilsa | `drawSquadAlly` | 14 | 35×32 | 41 | 72 |
| Teo | `drawSquadAlly` | 14 | 25×32 | 48 | 77 |
| Brun | no body: `drawAct1RoomProps` draws his storeroom | none | 46×46 | 11 | 56 |
| Lía | `drawSingleEnemy`, archetype `feinter` | 19 | 50×51 | 24 | 68 |
| Eco de Ilsa | `drawSingleEnemy`, archetype `lancer` | 19 | 63×46 | 21 | 49 |
| Eco de Teo | `drawSingleEnemy`, archetype `feinter` | 19 | 50×51 | 27 | 68 |
| Repetidor (can carry a Name) | `drawResonanteEnemy` | 17 | 38×44 | 27 | 66 |
| Portavoz | `drawResonanteEnemy` | 18 | 34×45 | 23 | 70 |
| Noise: feinter | `drawArticulatedBody` | 19 | 50×51 | 24 | 68 |
| Noise: sniper | same | 17 | 54×41 | 19 | 57 |
| Noise: lancer | same | 19 | 61×46 | 19 | 49 |
| Noise: bulwark | same | 25 | 68×54 | 28 | 54 |
| Noise: swarmer | same | 14 | 47×32 | 31 | 65 |
| Noise: zigzag | same | 16 | 40×41 | 21 | 76 |
| Noise: aegis_lancer | same | 21 | 46×37 | 44 | 81 |
| Noise: cinder_mortar | same | 19 | 47×36 | 30 | 68 |
| Noise: null_sentinel | same | 20 | 39×39 | 30 | 78 |
| Noise: phase_stalker | same | 17 | 40×35 | 41 | 59 |
| Noise: rift_siphon | same | 18 | 38×43 | 51 | 72 |
| Noise: volatile_husk | same | 17 | 35×31 | 41 | 72 |

The hero row uses the default look and the Iron Vanguard class.

What fails today:

1. **Value does not separate roles.** The hero (L 20) sits inside the Noise range (L 19 to 51).
2. **Names have no body of their own.** Lía and Eco de Teo are the same body as a common feinter; Eco de Ilsa is a lancer. Only rings and plates tell them apart.
3. **Allies are the smallest figures** and read as icons, not people.
4. **The dark outline disappears.** Ink at L 2 on a floor at L 6 draws no edge.
5. **Poses are missing.** Allies have no hit, hurt or fall. Every enemy falls as the same spinning square. A solo hero at 0 HP is not drawn.
6. **Colours cross roles.** The feinter is cyan like Ilsa, the sniper is amber like Teo, and the lancer body is in the red family reserved for threats.
7. **Brun has no body.** M5 has to create one.

## 3. Value

Flat light, mean L of the body in `idle`, measured with the sheet.

| Layer | Target mean L | Also |
|---|---|---|
| Floor | ≤ 10 | p90 ≤ 20 where fights happen; landmarks may go higher |
| Noise | 18 to 30 | p90 ≤ 60, except one light accent under 5 % of the body |
| Living allies (Ilsa, Teo, Brun) | 38 to 46 | |
| Hero | 50 to 58 | must hold with every armour colour |
| Names | 64 to 74 | pale and low in contrast inside: p90 − p10 ≤ 45 |
| Threat marks | peak ≥ 90 at the moment of the hit | thin lines or small areas, never a whole body |

- Neighbouring bands keep at least 6 L between them.
- **Hero.** Armour colours run from L 17 to L 66, so the fill alone cannot meet the band. Use a fixed light rim plus fixed light areas (visor, shoulders).
- **Outline.** The outer contour is a rim of at least 1.5 world px, 25 L or more above the floor. Ink stays for inner lines.
- **Threat.** `PLAYER_THREAT_HEX` is only L 56. In greyscale the warning needs its light edge: `DANGER_ROLE_HEX`, L 96.
- **Hit flash.** White for 60 ms (`FEEL.hitFlash.enemySolidWhiteSec`) is the only time a body may leave its band.

## 4. Shape

Test: fill the body with one flat grey at real zoom. Its role must still be clear.

| Character | Base shape | One feature nobody else has | Never |
|---|---|---|---|
| Hero | Upright wedge, wide shoulders | Class crest above the helmet | Round or crouched outline |
| Ilsa | Wide block | Shield as tall as she is, on the facing side | A blade |
| Teo | Narrow and tilted, heavy pack | Antenna and satchel | A shield |
| Brun | Low and broken: seated or leaning, one arm on the wound | The only human who is not standing | A raised weapon |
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

| Character | Height now | Target height | Target width |
|---|---|---|---|
| Hero | 50 | 64 | 48 to 60 with weapon |
| Ilsa | 32 | 62 | 54 to 62 with shield |
| Teo | 32 | 58, antenna included | 36 to 44 |
| Brun | none | 44, seated | 50 to 58 |
| Names | 46 to 51 | 62 to 68 | 36 to 48 |
| Light Noise (swarmer, volatile_husk, zigzag) | 31 to 41 | 40 to 46 | 48 to 58 |
| Standard Noise | 35 to 51 | 50 to 58 | 56 to 70 |
| Heavy Noise (bulwark) | 54 | 70 to 76 | 80 to 90 |

- **Hit radii do not change.** They are balance numbers. Bodies grow upwards from the feet.
- The feet stay at `y + radius × 0.9`, where the contact shadow is drawn now.
- Bars and plates sit at `radius + 15` above the centre. M5 must move them above the new head, and update `bodyTopPx` in `act1Cast.ts`.

## 7. Animation (M5)

| State | Frames | Length | Must read as |
|---|---|---|---|
| Idle | 4 | 0.8 s loop | Breathing. Noise twitches instead: it does not breathe. |
| Move | 6 | 0.5 s loop | Lean and steps, not a sliding body |
| Charge | 4 | stretched to `telegraphDuration` | Outline changes by 15 % or more in width or height |
| Hit | 2 | 0.09 s enemies, 0.16 s hero | White, then recoil |
| Hurt | 4 | 0.8 s loop, below 35 % HP | Lower posture. Noise loses pieces. |
| Fall | 6 | 0.3 s enemies | Each character falls in its own way. A Name that rests fades; it does not break. |

Frame changes follow the existing simulation timers and never alter them.

## 8. Atlas (M4)

- **Cell.** 96×96 world px with the origin at (48, 60). Heavy Noise uses 128×128 with the origin at (64, 80). What turns around the origin uses 96×96 with the origin in the centre, or 136×136 for lances. The stored picture is trimmed to the painted pixels, so a roomy cell costs no memory.
- **Resolution.** Bake at the camera zoom times the device pixel ratio, rounded up, with a maximum of 3.
- **Channels.** Colour; normals; emission; hit flash (a white mask without the ink). Each frame is one small sheet with its four channels. The contact shadow is drawn separately on the floor because it shrinks with height (`computeShadowMetrics`).
- **Normals** follow the body shape: the whole outline bulges, and so does each plate between ink lines. An ink line is therefore also an edge for the light. Only live actors keep the round dome.
- **Emission** holds only eyes, visors, weapon cores and the cuts of the Names: at most 8 % of the body. It is chosen by colour: every pixel painted in a colour of the `glow` list of the body gives off light, so do not use that colour in the outline or the fill.
- **Memory.** Everything but colour is at half resolution. A trimmed frame at 2× takes about 64 KB. Frames are baked when first needed and the least recently used ones leave at 64 MB.
- **Facings.** A body that turns as a whole needs 8 pictures and a weapon 12: the rest of the angle is applied when drawing. Bake a turning weapon as its own part. An upright body that only moves its eyes needs 6 to 8; frames × facings above 100 per body is too much.
- **Same entry points.** Keep `drawSinglePlayer`, `drawSingleEnemy` and `drawSquadAlly` as the way in, so the lineup shows the baked result with no change.
- The M4 bake must not change the art: the sheet before and after must match by eye, and each mean L within 2.

## 9. M5 acceptance

1. In greyscale at default zoom, a person who has not seen the sheet names the role of each character within 2 seconds. This needs a human; code cannot prove it.
2. Every mean L is inside its band (section 3) and every size inside its target (section 6).
3. The six poses are different pictures for each character, including the hero's fall.
4. No body fill is in the threat family.
5. The same holds in a real fight in both backends, on desktop and on a phone.
