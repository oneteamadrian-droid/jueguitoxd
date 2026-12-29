# Progress: Atem: Echoes

## Retomar aquí

- **Hecho:** **PR 1 (#150)** y **PR 2 de Fase 1 («El Acto que no se Olvida»)**: 3 ranuras de campaña + «Nueva campaña» real, `Capataz de Brecha` y arreglo de la Tregua, caché `worldRegion` + `GpuWorld` en Hub y regiones; figuras pintadas de los 4 rangos sahri vivos (`mareaSoldiers.ts`), `El Centinela de Hierro` (`centinelaBody.ts`) y superposición + gesto al cuello de Levantados (`levantadoOverlay.ts`, `corpseRisingLayer.ts`); botiquín manual lento (`KeyH`), goteo por parry/remate, 3.er dash expuesto, hábitos copiados de Levantados, miedo somático de Tres, 3 dificultades (`Relevo`, `Asedio`, `Sin relevo`) y director de audio reactivo de 6 estados con límite de 2 silencios y eco de radio «Memoria del Barro».
- **Sigue:** **PR 3 de Fase 1 (*El Bastión Quebrado Conectado*)** — esqueleto fijo y tramos variables del Acto 1, frente, refugios, puertas persistentes y conexión con la Compuerta del Centinela.
- **Sin comprobar jugando:**
  - PR 2 de Fase 1: figuras de los 4 rangos de la Marea viva, `El Centinela de Hierro` y gesto al cuello en todos los cadáveres que laten; botiquín manual (`KeyH`), goteo parry/remate, 3.er dash con aguante, miedo somático, cambio entre `Relevo`/`Asedio`/`Sin relevo` y audio de 6 estados + eco de radio tras morir.
  - PR 1 de Fase 1 (#150): 3 ranuras de campaña y «Nueva campaña» real en la mesa de Mara, `Capataz de Brecha` en Acto 1 1-3, llegada de exploradores en la Tregua al limpiar rápido, y caché de `worldRegion` + `?renderer=gpu` en Hub y regiones sobre la Radeon 780M (< 16,6 ms).
  - Salas de historia del Acto 1 en ruta crítica y segundas interacciones, duelos, acecho a oscuras, luz por sala/lámparas cortables, voces de radio, Yhara, Reyes, aliados heridos y partida cooperativa real (protocolo `1.4`).
- **Avisos del dueño sin resolver:** ninguno.
- **Contador de consolidación:** 0 de 3 entregas (tras C2; la próxima consolidación toca tras cerrar las entregas 7, 8 y 9).

Al cerrar un PR se reescribe esta sección, no se amplía.

## Historial de hitos anteriores

| # | Milestone | Status | PR | Result |
|---|---|---|---|---|
| 1 | (earlier milestone) | Done | not recorded here | Finished before this file existed |
| 2 | Identity and Act 1 recorded events | Done | #101 | Title, single Architect, recorded room events |
| 3 | Visual bible | Done | #102 (359e0f3) | `docs/art/VISUAL_BIBLE.md` and the `?lineup=act1` sheet |
| 3b | Narrative bible | Done | #103 (6aa7301) | `docs/lore/BIBLE.md` and its sibling files; second Architect renamed to el Maestro de Hornada |
| 3c | Game audit against the bible, plus `docs/ROADMAP.md` | Done | #104 (a7b976f) | Text that broke canon fixed; `src/data/canonText.test.ts` guards it; open rows stay in section 3 of `docs/lore/MECHANICS.md` |
| 4 | Renderer fix and atlas bake | Done | #105 (50879d6) | Default renderer visible again, automatic canvas fallback, actors on an atlas with normals from their own shape |
| 5 | Act 1 character redesign | Done | #106 | Painted figures with their own poses and falls for the whole Act 1 cast; Brun has a body in his storeroom and in Amarra |
| 5b | Act 1 rooms persistence, context-loss freeze & renderer switch | Done | #107 | Per-room Act 1 props & save migration, 7 s letter card + 2.8 s Lía callout, solo WebGL context-loss pause, new-run cache clear, hybrid default + live switch & diagnostics |
| 5c | Compact actors and clean combat | Done | #108 (`b4441c6`) | One scale (0.88 × 0.78) for everybody but the bosses; combat mask in hybrid (ceiling of light on the hero, floor and contour on enemies, no glow over threats); quieter floor decoration; colour split of a hit only at the edges; one row of build chips and banners in the top strip |
| 5d | Hybrid GPU upload reduction & adaptive quality | Done | #109 | Normals at 0.5×, emissive & combat mask at 0.35× (`20.74 -> 12.40 MB/frame`, `-40.2%` at 1920×1080 High, DPR 1, verified on AMD Radeon 780M hardware GPU with 0 WebGL errors & 0 per-frame allocs); "Automático" default quality with 3-tier adaptive controller (vsync-safe step-up, 20 s oscillation lock, unified with `atmosphereWeather` `degradeTier`); clean filter/texture teardown eliminating all 3 Pixi bound-texture warnings on canvas fallback |
| 5e | Smaller actors | Done | #110 | Shared actor scale 0.88 × 0.78 → 0.7 × 0.66 after the owner still found the cast too big; hit radii and balance unchanged; protagonist redesign proposals waiting on the owner |
| 5f | New hero body | Done | #111 | Compact line soldier replaces the old hero (big helmet, heavy boots and gauntlet, no thin limbs); same saved ids for helmets, back gear, shoulders and colours; armoury menu, sets and perk slots come next |
| E1 | Clean screen | Done | #113 | Near-empty combat HUD with a full setting, one mark per attack, subtitles for every voice, Mara's table as the title, class, gear and looks in the Hub locker |

Lo que sigue ya no usa esta numeración: ver las entregas de [ROADMAP.md](ROADMAP.md).

## Open notes

- **The hybrid renderer has now been verified on a real hardware GPU** (`ANGLE (AMD, AMD Radeon 780M Graphics, D3D11)`): 0 WebGL errors across rooms 1, 4, 7, 10, 13, quality toggles, resizes, and canvas fallback; 0 per-frame texture/framebuffer allocations; 1920×1080 High upload reduced from 20.74 to 12.40 MB/frame (`-40.2%`). Room 1/4/13 2D canvas draw time remains the dominant CPU cost (`14–31 ms` at 1080p High) and is mitigated by `Automático` stepping down to Tier 1/2.
- **The full-screen filters of the hybrid backend run at resolution 1**, so on a high-density screen the picture is softer than in canvas. Changing it costs GPU time: measure on a phone first.
- **Baking costs time while a room warms up.** Worst warm-up frame about 10 to 13 ms of script in software GL, similar to before M5. Measure on a phone.
- **The fall of a solo hero is dim.** The room loses his lamp on defeat, and the panel waits about 0.9 s for him.
- **Acts 2 to 5 still use the old live art** (`enemyArticulated*`): blinker, mortar, censor, aegis_warden, rift_weaver, harrier, arc_weaver, chrono_bulwark and the bosses.

## Facts for the next acts: how to add a painted figure

1. Write a `body(pen, motion, look)` with the kit in `src/renderer/figures/`: `figureKit.ts` (materials, plates, limbs, wires, occlusion), `figureParts.ts` (legs, arms, faces, shields) and, for the Noise, `noiseKit.ts` (slit, lens, tape, stutter). Feet at y = 0, up is negative, looking right.
2. Add the row to `noiseRoster.ts`. Poses, atlas, bars, shadow, light and warming then work with no more code.
3. A weapon or shield that follows the look is a `parts` entry: `turns` when it rotates, otherwise it is painted for each facing.
4. Every input that changes the picture goes in `look` and in `lookKey`. The paint function must not read any clock but `motion`.
5. The figure is painted twice (contour, then volumes), always on an empty surface. Never call it on the scene: use `drawFigure`, or `composeFigure` in a menu.
6. Do not use a `glow` colour in the fill, and keep `getActorAtlasStats().clipped` at 0.
7. Look at `?lineup=act1`, then at a real fight in hybrid: its light is much stronger.
