# Progress: Atem: Echoes

## Retomar aquí

- **Hecho:** entregas 1 a 5 (la 2b, parcial: `?renderer=gpu` existe y `hybrid` sigue siendo el predeterminado). La **entrega 5 queda cerrada** tras la tregua (#128), Reyes (#129), el minuto juntos (#130), el cuaderno (#131), Yhara (#132), el sonido de la tregua (#133) y la **parte 3c, las voces de radio con carácter** (este PR):
  - Los pitidos de `RADIO_VOICES` desaparecen y los 8 interlocutores de radio (`kael`, `mara`, `ilsa`, `teo`, `orin`, `brun`, `reyes`, `echo`) usan síntesis procedural de radio militar (doble formante en paralelo, contorno tonal, cadencia propia, saturación suave y paso de banda `350–2800 Hz`, con chasquido de micro al abrir y cerrar).
  - Los 7 vivos conservan su inhalación y el Eco mantiene su hueco en silencio (sin respiración copiada aún); cuando el Eco imita una voz (`posesAs`), toma el 100 % del perfil imitado y solo lo delata la ausencia de aire.
  - `stopRadioAudio()` cancela los temporizadores pendientes y corta al instante las voces activas de radio.
- **Sigue:** la **entrega 6** («Los soldados enemigos son alguien»: rangos de la Marea, respiración al unísono, duda y rendición, siete tipos de sala). Queda completar el cierre de 2b del renderer tras medir en la Radeon 780M.
- **Sin comprobar jugando:**
  - Las voces de radio: si los 8 personajes se distinguen a ciegas, si el Eco suena hueco y monótono, si al imitar a Brun solo delata la falta de aliento y si el volumen respeta los avisos de peligro en combate.
  - El sonido de la tregua: si la respiración se oye por encima de la lluvia y se entiende que es suya, si los tambores se distinguen de los golpes de los cuerpos, si el tema se reconoce y si se nota la nota que falta.
  - Yhara: si se reconoce que es quien manda, si se ve que se arrodilla, si su capa se distingue de los soldados y si da tiempo a leer las dos frases nuevas. En salas con muchos obstáculos el rodeo no le cabe en los 5 s y se arrodilla lejos de Teru: ver si se nota.
  - El cuaderno: si se ve en la columna, si una hoja por expedición se hace lento y si se entiende el lápiz rojo.
  - El minuto: si se entiende que la Marea pelea contigo, si da pena cuando un Levantado abraza a uno, si sorprende que se vayan, si los disparos del anillo se distinguen de los enemigos y si 60 s se hacen largos o fáciles.
  - Reyes: si se le coge cariño en las primeras salas, si su silueta se distingue de Ilsa y Teo, si se entiende que cae a la izquierda, si el grito se ve antes que la radio y si cuesta dispararle al levantarse.
  - La tregua: si se entiende que los fusiles callan, quién es Ithe y que se puede disparar a Teru, no hacer nada o disparar a la Marea; si el silencio y el abrazo se ven y se oyen bien, y si los tiempos se hacen largos.
  - Los aliados heridos: si se ve a tiempo que han caído, si 8 s dan margen, si el anillo y la venda se distinguen y si 6 de aguante es poco o mucho.
  - Los cuerpos que laten: si se ven y se oyen a tiempo, si 4,11 s dan margen, si se distingue a un Levantado y las lámparas al entrar.
  - La pantalla limpia, el peso del disparo y la recarga `[R]`, la munición en una sala larga, la paleta ámbar del Acto 1 y `?renderer=gpu` en la Radeon 780M.
  - Una partida cooperativa real con las marcas nuevas, la recarga del invitado, los cuerpos y los aliados heridos.
- **Avisos del dueño sin resolver:** ninguno.
- **Contador de consolidación:** 2 de 3 entregas (tras C1: entregas 4 y 5 cerradas; sigue la entrega 6 antes de C2).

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
