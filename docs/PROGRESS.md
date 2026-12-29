# Progress: Atem: Echoes

## Retomar aquí

- **Hecho:** **Fase 1 (PR 1–PR 5: #150–#154)** y **Fase 1.5 — PR 6 (Cooperativo narrativo Acto 1 + Consolidación C3)** completas:
  - **PR 6 (Co-op narrativo Acto 1 + C3):** sincronización autoritativa de host a invitados (`narrativeNetSync.ts`, `encounterNetCodec.ts`) para escenas activas, lámparas/acecho/duelo, Tregua (actores retenidos, Reyes/Yhara), La Compuerta en vivo (vista de solo lectura «El mando decide...» en invitados) y Antesala ORDEN 9 / Centinela / silencio militar sin que los invitados escriban nunca `NarrativeMemory` ni `StoryFactId`; limpieza C3 de los 18 duplicados muertos confirmados en `docs/integration-ledger.md` (+ eliminación del módulo huérfano `surfaceCache.ts`) y sincronización de `ARCHITECTURE.md` con rutas verificadas en disco.
  - **Fase 1 (#150–#154):** 3 ranuras de campaña, `Capataz de Brecha`, Tregua sin aborto silencioso, caché `worldRegion` + `GpuWorld` en Hub/regiones; figuras pintadas sahri/Centinela/Levantados, botiquín lento + 3.er dash + miedo somático + 3 dificultades + audio 6 estados; Bastión Quebrado LDtk conectado con frente dinámico, escuadra completa y Oído en la Puerta; La Compuerta en vivo, ORDEN 9, Centinela reactivo 3 fases + Relevo/Remate + silencio militar; Amarra viva con los 12 residentes pintados, Cama 7 y semillas de 3 Rutas.
- **Sigue:** **Fase 2 — PR 7 (Acto 2: Crisol Profano, 3 aperturas de ruta, Galería Nueve, El Descenso, decisión del fuego y Berta Olmedo)**.
- **Sin comprobar jugando:**
  - Fase 1 completa (PR 1–PR 5) en solitario y partida cooperativa real (protocolo `1.4`) con escenas del Acto 1, Tregua, La Compuerta y Centinela sincronizados de host a invitados (PR 6).
  - Medición de `?renderer=gpu` en Hub, regiones y combate sobre la Radeon 780M (< 16,6 ms).
- **Avisos del dueño sin resolver:** ninguno.
- **Contador de consolidación:** 0 de 3 entregas (tras Consolidación C3 cerrada en PR 6).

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
