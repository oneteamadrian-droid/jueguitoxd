# Progress: Atem: Echoes

## Retomar aquí

- **Hecho, pendiente de que el dueño lo juegue (`feat/combate-en-toda-la-sala`):**
  - **Combates de sala entera:** en los mapas conectados el combate empieza al entrar, usa todo el suelo y las puertas se cierran hasta acabar (`regionRoomFight.ts`). Se borró el cordón. Las salas de jefe conservan su umbral. Los enemigos rodean muros, cobertura y fosos (`regionSolids.ts`).
  - **Objetos pintados en todos los mapas:** campamentos, radios, palancas, lámparas y puertas son figuras (`regionObjectsLayer.ts`, `figures/props/`). Un nodo nuevo se dibuja con `data/regionObjects.ts`; no se vuelve a pintar un círculo ni una luz sin objeto.
  - **Perdonar a un jefe ya no se rompe solo:** mientras se mantiene la tecla, un efecto del equipo no puede matar a Montes, Olmedo ni Ada.
  - **Patio de munición, sala de muestra:** suelo por zonas, muros con fachada, grúa, barriles y un vagón que se mueve con palanca y transporta a quien va encima. Datos en `data/regionYards.ts`; añadir otra sala ahí la pinta entera.
- **Hecho antes:** **PR 1–PR 9 (#159) en `main`** y **Fase 5 — PR 10 (Acto 5: El Trono del Fin)** completa:
  - **PR 10 (Acto 5: El Trono del Fin):** nuevo mapa LDtk conectado `tronoAct5.ldtk.json` (6 sectores blanco cálido, Antesala de supervivientes con `resolveAntesalaSurvivors`, 2 atajos permanentes) y despachador unificado de entrada de campaña de los 5 Actos (`controllerActCampaignEntry.ts`, sacando `controllerWorldRegion.ts` y `controllerHubActions.ts` de la zona roja); **Orrem Dal**, rescate de Ishune (`act5.ishune.freed`), puerta de Marga Soler, cinta de Voss vivo (`act5.tape.found`), **La Mesa dinámica** (`buildLaMesaChairRoster`), **Ilyan Voss** reactivo de 3 fases (*La cena*, *Las sillas* reconocibles en combate, *Solo* con pausa de la cinta) y turno del **Primer Eco** (`triggerFirstEchoTurn`, retirando sin pérdida `crossroads_act_5`); **100 % de cobertura de arte pintado** (12/12 jefes de `BOSS_CATALOG` + 3/3 `ARENA_BOSS_CATALOG` + 100 % arquetipos de enemigos, `clipped = 0`).
  - **Final del Acto 1 corregido (`fix/acto1-final-del-centinela`):** el Núcleo hace aparecer al Centinela de Hierro real (3 fases, barra de jefe, sin escuadra ni mini-jefe); los dos cierres despejan la zona, completan el Acto 1 y abren el Acto 2 y el regreso a Amarra; la placa ORDEN 9 se ve y se lee en su nodo; guardar y reanudar reinicia el combate limpio (`bastionCentinelaZone.ts`).
  - **En `main` (#150, #158, #159):** Actos 1–4 conectados completos (Bastión Quebrado, Crisol Profano, Ciudadela del Velo, Territorio de las Cenizas), combate visceral + audio 6 estados, Amarra viva + Cama 7 + 3 Rutas y co-op narrativo Acto 1 + C3.
- **Sigue:** el dueño juega esta entrega y **él hace los playtests** (Claude no juega partidas de principio a fin). Después, foco solo visual: inmersión unida a la historia, con referencias, antes de la Fase 6.
- **En espera:** **Fase 6 — PR 11 (Cinco Finales + Epílogos, test exhaustivo de alcanzabilidad de rutas y Ensayos de la Grieta post-campaña)**.
- **Sin comprobar jugando:**
  - Vagón y combates de sala entera en cooperativo con dos equipos.
  - Final del Acto 1: sensación del combate en el Núcleo conectado, placa ORDEN 9 en los tres renderers y sonido de los dos cierres.
  - PR 10 (Acto 5: El Trono del Fin): `tronoAct5`, Antesala con supervivientes, Orrem Dal, La Mesa dinámica, Ilyan Voss reactivo de 3 fases, turno del Primer Eco y las figuras pintadas finales.
  - Actos 1–4 en `main` en solitario y cooperativo (protocolo `1.4`), más medición de `?renderer=gpu` en la Radeon 780M (< 16,6 ms).
- **Avisos del dueño sin resolver:** ninguno.
- **Contador de consolidación:** 3 de 3 entregas (próxima consolidación C4 en PR 12).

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
