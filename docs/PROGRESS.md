# Progress: Atem: Echoes

## Retomar aquí

- **Hecho:** entrega 1 (pantalla limpia), entrega 2 (medida GPU en [DIBUJO_GPU.md](design/DIBUJO_GPU.md)), entrega 2b parcial (`?renderer=gpu` en combate y `?medir=sala` comparando `hybrid` frente a GPU; `hybrid` sigue siendo el predeterminado), y **entrega 3 («Todo pesa»)**:
  - Tabla única de impacto para las 32 armas (`weaponImpactTable.ts`): fogonazo blanco cálido que ilumina la sala, retroceso direccional en cuerpo y cámara, golpe de congelación reservado a escopeta, cuerpo a cuerpo, parry y remates, y familias Balística (Ligera/Pesada/Explosiva) frente a Energía y Filo.
  - Restos en el suelo con tope fijo y desgaste de cobertura (`combatRemainsLayer.ts` + `combatPhysicsDebrisLayer.ts`): casquillos/astillas que caen en ~0,5 s, sangre oscura con anillo fijo, siluetas caídas planas, equipo soltado y desconchones en muros y pilares, más ajuste de «Reducir sangre» en Ajustes.
  - Movimiento con peso (`movementFeel.ts`) y recarga con decisión `[R]` (`activeReload.ts`): frenada con inercia, aterrizaje de dash y barra diegética sobre Tres que acorta/refuerza en el punto justo, alarga al fallar y sincroniza el latido en dos golpes en zonas con Grieta.
  - Cámara por momento (`cameraMood.ts`: exploración, terror, escuadra, horda y punto de quiebre, congelada durante ataques que haya que esquivar) y paleta del Acto 1 en hormigón mojado azul grisáceo con ámbar de lámpara como único color fuerte. Todo dibuja por las capas existentes (`hybrid` y `?renderer=gpu`).
  - Munición contada (`ammoTable.ts`, `ammo.ts`, `ammoDrops.ts`, `shotResources.ts`): las armas balísticas gastan una bala por disparo y ningún MP, recargan de una reserva por calibre y se quedan secas; las de energía siguen con MP y calor. Enemigos y cajas sueltan solo los calibres que llevas, con rescate si te quedas a menos de un cargador. En cooperativo la cuenta la lleva el anfitrión (`ammoNetSync.ts`, protocolo 1.1). Los dos primeros golpes cuerpo a cuerpo no cuestan MP. Las partidas guardadas antes del #118 vuelven a cargar.
- **Sigue:** consolidación C1 (unificar duplicados, borrar código muerto, cerrar avisos del dueño y ajustar documentos) y completar el cierre de 2b tras medir en la Radeon 780M.
- **Sin comprobar jugando:** el dueño aún no ha probado en partida real la pantalla limpia, el peso del disparo/recarga `[R]`, si la munición alcanza en una sala larga, la paleta ámbar del Acto 1 ni `?renderer=gpu` en la Radeon 780M. Falta una partida cooperativa con las marcas nuevas y con la recarga del invitado.
- **Avisos del dueño sin resolver:** ninguno.
- **Contador de consolidación:** 3 de 3 entregas (toca C1).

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
| E1 | Clean screen | In review | #113 | Near-empty combat HUD with a full setting, one mark per attack, subtitles for every voice, Mara's table as the title, class, gear and looks in the Hub locker |

Lo que sigue ya no usa esta numeración: ver las entregas de [ROADMAP.md](ROADMAP.md).

## Open notes

- **The hybrid renderer has now been verified on a real hardware GPU** (`ANGLE (AMD, AMD Radeon 780M Graphics, D3D11)`): 0 WebGL errors across rooms 1, 4, 7, 10, 13, quality toggles, resizes, and canvas fallback; 0 per-frame texture/framebuffer allocations; 1920×1080 High upload reduced from 20.74 to 12.40 MB/frame (`-40.2%`). Room 1/4/13 2D canvas draw time remains the dominant CPU cost (`14–31 ms` at 1080p High) and is mitigated by `Automático` stepping down to Tier 1/2.
- **The full-screen filters of the hybrid backend run at resolution 1**, so on a high-density screen the picture is softer than in canvas. Changing it costs GPU time: measure on a phone first.
- **Baking costs time while a room warms up.** Worst warm-up frame about 10 to 13 ms of script in software GL, similar to before M5. Measure on a phone.
- **The fall of a solo hero is dim.** The room loses his lamp on defeat, and the panel waits about 0.9 s for him.
- **Nothing hurts an ally yet.** Their hit, hurt and fall poses exist, but only the lineup shows them.
- **Acts 2 to 5 still use the old live art** (`enemyArticulated*`): blinker, mortar, censor, aegis_warden, rift_weaver, harrier, arc_weaver, chrono_bulwark and the bosses.

## Facts for the next acts: how to add a painted figure

1. Write a `body(pen, motion, look)` with the kit in `src/renderer/figures/`: `figureKit.ts` (materials, plates, limbs, wires, occlusion), `figureParts.ts` (legs, arms, faces, shields) and, for the Noise, `noiseKit.ts` (slit, lens, tape, stutter). Feet at y = 0, up is negative, looking right.
2. Add the row to `noiseRoster.ts`. Poses, atlas, bars, shadow, light and warming then work with no more code.
3. A weapon or shield that follows the look is a `parts` entry: `turns` when it rotates, otherwise it is painted for each facing.
4. Every input that changes the picture goes in `look` and in `lookKey`. The paint function must not read any clock but `motion`.
5. The figure is painted twice (contour, then volumes), always on an empty surface. Never call it on the scene: use `drawFigure`, or `composeFigure` in a menu.
6. Do not use a `glow` colour in the fill, and keep `getActorAtlasStats().clipped` at 0.
7. Look at `?lineup=act1`, then at a real fight in hybrid: its light is much stronger.
