# Progress: Atem: Echoes

## Retomar aquí

- **Dirección vigente:** `docs/design/DIRECCION.md` (terror militar crudo). El dueño aprobó el plan entero el 30-12-2026. Entregas A a G, en orden.
- **Hecho (`feat/descenso-y-horno`): el Descenso y el horno del Acto 2.** Contrato en `docs/design/ENTREGA_DESCENSO.md`. Sustituye al esqueleto (`act2DescentSystem.ts`, borrado).
  - **El pozo de carga** cuelga de la trampilla de la Galería Nueve (`core/worldRegion/descentRegion.ts`): cuatro pisos con tres plantas cada uno y el fogón, que sale al Santuario. Solo se baja. Datos, números y frases en `data/descent.ts`; reglas en `systems/descent.ts`; quien pregunta algo lee `systems/descentState.ts`.
  - **Una regla:** la puerta no abre con uno de ellos de pie al lado. Piso 2, dos frenos; piso 3, el montacargas y la tolva; piso 4, la cola que oye el aliento de Tres (`descentSound.ts`, vaho en `layers/descentLayer.ts`). Abajo se acaban munición, radio, linterna y música.
  - **La puerta de Olmedo** (`act2_fuego`) no abre hasta decidir el fuego, y el fuego se decide al salir del pozo. Son marcas `abre:*` de la salida, no atajos permanentes. Escribe `act2.descent.done`.
  - **El horno se paga** (`data/furnace.ts`, `systems/furnace.ts`): ardiendo, el arma pega un 10 % más y desde el Acto 3 a veces dice un nombre que atrae; apagado, reforzar cuesta la mitad más, se levantan muertos en más salas de los Actos 3 a 5 y tres calles de Amarra quedan a oscuras; con salmuera, un 14 % más y luz pálida (`depth/hubFurnaceLight.ts`).
  - **Protocolo `1.10`.** Los guardados anteriores cargan. Máquina que juega el pozo: `systems/descentBot.testkit.ts`; si cambias un número del Descenso, pásala.
  - **Falta que el dueño lo juegue:** dureza real a mano, sonido, mando, táctil y cooperativo entre dos equipos.
- **En `main` (#181): el mapa [M] y el Juez Voltaico.**
  - **El mapa enseña el acto que se juega** (`core/worldRegion/regionMapView.ts`, `ui/RegionWorldMapModal.tsx`): sus salas, la de la ruta y dónde estás. Antes solo conocía dos regiones y los actos 1, 4 y 5 abrían la primera. Las pestañas de las dos regiones con viaje rápido salen solo en un Punto de Viaje o en Amarra.
  - **El Juez ya no se puede volver invencible.** Su pulso recarga el 35 % del escudo; romperle el plato le quitaba el otro ataque de la fase 1 y lo recargaba el doble. Ahora sin plato el pulso sigue saliendo, pero no recarga (`BossPartLoss` `drained`). Nada más cambia en él.
- **En `main` (#180): la radio de Tres**, fuera de la cadena 12a a 12e. Contrato en `docs/design/ENTREGA_RADIO.md`. La 12d, finales y epílogo, va aparte y no se toca desde aquí.
  - **[T] mantenido es el dial** (`systems/radioDial.ts`, `controllerRadioDial.ts`): Tres anda despacio y sin arma, la aguja es hacia donde mira. Es de quien lo sujeta y no viaja por la red; bajar el arma y frenar se aplica a la entrada (`InputManager.raiseRadio`), así vale igual para el invitado. Lo que espera dos golpes (radio, Centinela, escenas) los recibe al pulsar, como siempre; a una voz se le contesta con un toque corto.
  - **Quince voces** (`data/radioVoices.ts`, números en `data/radioVoiceRules.ts`): dos por salida, alguien vivo y alguien que ya no. Lo que pasa son marcas `voz:*` de la salida; lo que dura toda la campaña va en `NarrativeMemory.voices` (`voiceLedger.ts`, opcional). Sin cambio de protocolo.
  - **Las llegadas** son escenas de sala (`systems/story/voiceBeats.ts`): rescate, quedarse, llegar tarde, trampa y descanso con un recuerdo entre tres. Quien se pierde vuelve dos salidas después como eco.
  - **Mesa de escucha en Amarra** (`systems/listeningTable.ts`): quien salvas trabaja allí, cuenta el recuerdo de un eco y dice si se oye a alguien en el acto elegido. Figuras en `figures/survivorFigures.ts` y `props/callerProps.ts`.
- **En `main` (#179): entrega 12c, las salas.** Contrato en `docs/design/ENTREGA_3_SALAS.md`.
  - **La ruta viaja dentro de la semilla** (`K7M2QX@la_orilla`, `core/worldRegion/routeSeed.ts`): decide cuál de sus plantas toca a cada sala, cómo acaba y cuánta infección tiene. El suelo, las paredes y las cosas de cada sala son los de siempre. Una salida guardada antes conserva sus salas.
  - **Doce salas de ruta** (`data/routeRooms.ts`, `data/routeRoomScenes.ts`): posiciones de La línea, casas de La orilla y escuchas de El umbral. Ninguna es obligatoria.
  - **Cinco máquinas** con [E] y un solo uso (`data/roomMachines.ts`, `systems/roomMachines.ts`): carga, reflector, compuerta, campana y gas. No hay máquina en la sala donde espera un jefe.
  - **Señales en las puertas** (`systems/gateSigns.ts`) en lugar de las flechas; el nombre sale al acercarse. **Cinco rastros**, uno por acto (`data/roomTrails.ts`, `systems/roomTrail.ts`).
  - **Detalle sobre las salas que ya había:** tres cosas de la gente de cada ruta (`data/roomTraces.ts`, `regionArt/roomTraces.ts`) y vida pequeña en todas: ratas, cuervos, polillas, goteras y polvo (`layers/roomLifeLayer.ts`). El dueño pidió añadir y no rehacer.
  - Todo lo que pasa en una sala son marcas de la salida (`regionMarks.ts`), que ya iban en el guardado y en la red. Protocolo `1.9`.
- **En `main` (#178): entrega 12b, enemigos, jefes y combate.** Contrato en `docs/design/ENTREGA_2_COMBATE.md`.
  - **Los 16 jefes se rompen por piezas** (`data/bossParts.ts`, `systems/bossBreaking.ts`, `figures/bosses/`): tres piezas cada uno, se rompen por donde pega el golpe, quitan ataques, lo arrodillan y se quedan en el suelo.
  - **Heridas** (`data/woundRules.ts`, `systems/wounds.ts`, `figures/woundOverlay.ts`): sin arma, sin piernas o sin cabeza, un enemigo pelea de otra manera. Todo herido se desangra a los 18 s, así ninguna sala se queda abierta.
  - **Remate** con [F] a quien está de rodillas o en el suelo: devuelve munición.
  - **Cinco enemigos con regla propia**, uno por acto (`data/oddRules.ts`, `data/oddEntities.ts`, `systems/enemyAI/oddArchetypesAI.ts`): Camillero, Vertido, Zurdo, Quieto y Comensal.
  - Cooperativo: protocolo `1.8` (`core/net/woundNetCodec.ts`). Los guardados no cambian.
- **En `main` (#177): entrega 12a, Tres, su equipo, los oficios y las armas.** Contrato en `docs/design/ENTREGA_1_TRES.md`.
  - **Ropa por capas** (`data/heroKit.ts`, `core/heroKit.ts`): cabeza, espalda, hombros, pecho, piernas, cinturón, segundo color, camuflaje, marca y desgaste. Va en `appearance.kit`, opcional: un aspecto antiguo carga igual. Cuatro ganchos para guardar conjuntos (`core/outfits.ts`).
  - **32 armas dibujadas de nuevo** (`figures/weaponArt*.ts`), con refuerzos de forja y una muesca cada 25 bajas. **Nueve piezas** que cambian cómo se juega (`systems/weapons/weaponMounts.ts`); sin piezas, los números aprobados no cambian.
  - **Oficios** Zapa, Radio, Rastreo, Sanidad y Relojería, con nombres nuevos en sus 60 mejoras. [Q] deja una herramienta que sigue trabajando: parapeto, baliza, cepo, cal o carga (`systems/skills/tradeTools.ts`, `layers/tradeToolsLayer.ts`).
  - Pantalla «Vestir a Tres» (`ui/CharacterCustomizer.tsx`, `ui/wardrobe/`). El humo ya no es un círculo (`layers/smokePuff.ts`).
- **En `main` (#168 a #175), entregas A a G.** Los «Hecho, pendiente» de abajo ya están fusionados; falta que el dueño los juegue.
- **En `main` (#168), pendiente de que el dueño lo juegue: entrega A, ninguna partida igual:**
  - Al volver a Amarra la mesa trae otra semilla; se puede cambiar o repetir a mano. Al morir en una región cambian las salas de esa región.
  - Las salas cambian de forma (`src/data/regionLayouts.ts`, `regionVariation.ts`), de enemigos y de lámparas. La semilla de salas va en el guardado y en el cooperativo (protocolo `1.5`); una partida antigua conserva las salas del mapa.
  - Los siete enemigos que no salían vuelven en seis escuadras de acto (`actSquads.ts`, `actCompositions.ts`).
- **Hecho, pendiente de que el dueño lo juegue: entrega B, crudo y a oscuras (`feat/crudo-y-a-oscuras`):**
  - Cuerpos y piezas dibujados (`remainsArt.ts`): la herida depende del arma, y cada sala guarda a sus muertos durante la salida. La sangre es sangre, sin colores de enemigo.
  - Heridos vivos de los dos bandos (`woundedSystem.ts`, `data/wounded.ts`): vendar gasta una cura, quedarse gasta tiempo, irse los mata. Sin aviso ni premio.
  - La linterna tiene un haz suave y falla en cinco salas escritas (`data/flashlightBeats.ts`), una vez por salida, con sonido antes y sin enemigos.
- **Hecho, pendiente de que el dueño lo juegue: entrega A2 (`feat/todas-las-salas`):** las 41 salas conectadas tienen cuatro formas, también refugios y jefes (`regionLayouts.ts`). El Patio de munición conserva su foso, su vagón y su grúa.
- **Hecho, pendiente de que el dueño lo juegue: entrega C (`feat/cada-lugar-su-material`):**
  - La distancia al frente decide el material: blindaje, chapa, azulejo de hospital, casco de barco, piedra negra y hueso, con sus coberturas, lámparas y restos (`texelsFront.ts`, `frontCovers.ts`).
  - Un lugar se mete en otro (`regionRooms.ts`, `roomLook.ts`): cada forma nueva de una sala trae otro material a un lado. El Patio de munición no se mezcla.
  - Madera y ladrillo solo donde vivió alguien o con motivo escrito; lo vigila `regionRooms.test.ts`.
- **Hecho, pendiente de que el dueño lo juegue: entrega D (`feat/la-infeccion-avanza`):**
  - Cuatro fases por acto (`data/infection.ts`, `infectionState.ts`): cada sala y sus cuerpos salen de la región, la sala y la salida, igual para anfitrión, invitado y dibujo. Los refugios quedan limpios.
  - **Los actos 2 a 5 tienen Levantados.** Antes casi no salían, porque la regla miraba el número de sala y en las salas conectadas siempre es 1. Los cuerpos que laten juntos se levantan juntos (`corpseRising.ts`); cortarlos a tiempo lo evita.
  - Las salas se pintan según su fase (`infectedGround.ts`, `infectionPlan.ts`, `infectedProps.ts`), sin colisión y lejos de puertas, palancas y lámparas.
  - Amarra (`hubVisitor.ts`): cama seis que late, pasillo clavado y, tras el Acto 4, alguien vuelve a su cama una sola vez. Escribe `amarra.visitor.*`. El aviso de la enfermería estaba al otro lado del mapa; ya está junto a las camas.
- **Hecho, pendiente de que el dueño lo juegue: entrega E (`feat/los-jefes-que-faltan`):**
  - La semilla de la salida decide cómo acaba cada sala (`data/roomClimax.ts`, `climaxPlan.ts`, `roomClimax.ts`): jefe, asedio, huida, acecho, duelo, rescate, decisión o silencio.
  - Vuelven diez jefes a su sala y Marga Soler estrena cuerpo y seis ataques (`margaSolerPatterns.ts`, `margaBossBody.ts`). Uno o dos por acto; no cierran el acto ni lo conquistan.
  - El que no sale deja un objeto y una frase (`bossTrace.ts`, `bossTraceProps.ts`).
  - La guardia ya no es una burbuja brillante: son planchas a sus pies (`enemiesLayer.ts`).
- **Hecho, pendiente de que el dueño lo juegue: entrega F (`feat/lo-que-te-sigue`):**
  - Tu ensayo aparece una vez en el Acto 1 y otra en el 2 (`data/follower.ts`, `systems/follower.ts`, `followerLayer.ts`): pasos con retraso, huellas que llegan solas y tu cuerpo, quieto. Solo en solitario; no hace daño y no se le puede matar. Escribe `follower.seen` y `follower.shot`, que el Soberano de Vidrio lee.
  - En los Actos 4 y 5, uno de cada tres Levantados esquiva como tú (`levantadoBehavior.ts`).
- **Hecho, pendiente de que el dueño lo juegue: entrega G (`feat/tres-interludios`):**
  - Tres lugares entre actos, 15 salas con cuatro formas (`data/interludes.ts`, `core/worldRegion/interludeRegions.ts`). Se juegan una vez, al salir hacia los Actos 3, 4 y 5, y la salida sigue con lo que llevas. Ninguno termina con un jefe.
  - **Los Diques:** once nombres, una lavandería al acecho y una huida con el agua detrás y tres compuertas que cerrar (`brineFlight.ts`). **Puerto Cal:** tres noches en la plaza; tu voto decide cómo es la última (`interludeRules.ts`). **Pozo Once:** un descenso sin combates; la gente de las paredes se vuelve cuando no la miras (`pozoWitnesses.ts`).
  - Escenas en `story/interludeBeats.ts` y textos en `data/interludeScenes.ts`. Las marcas de la salida (`regionMarks`) van en el guardado y en el cooperativo (protocolo `1.6`). Hechos `inter.*`: los leen la antesala y La Mesa, y quien ardió en Puerto Cal ocupa una silla.
- **Plan de terror militar completo (A a G).** Faltan los cinco finales (Fase 6), que leerán los hechos `inter.*`.
- **Hecho, pendiente de que el dueño lo juegue (`feat/biomas-de-verdad`):**
  - **Cada lugar con lo suyo, todo el juego a la vez:** suelos, muros, cobertura, lámparas, puertas y trampas propias en los cinco actos, en las 21 variantes de sala de carrera (`arenaLooks.ts`) y en las salas conectadas (`regionThemes.ts`, `regionRooms.ts`). Reglas y lista de lo que no se puede perder: `docs/art/PLACES.md`.
  - **Amarra es un puerto de barcos tumbados** (`hubGround.ts`, `amarraProps.ts`): sus estaciones, camas y casas son figuras.
  - **La luz de una lámpara tiene su color** (`LAMP_LIGHT_HEX`), y el fuego del suelo son llamas.
  - **Tirones en Brave:** el navegador altera píxeles sueltos al leer un lienzo, el recorte del atlas los contaba como pintura y se horneaba sin parar. `findPaintedBox` ya los ignora.
- **En `main` (#165):** combates de sala entera, objetos pintados y Patio de munición.
- **Hecho antes:** **PR 1–PR 9 (#159) en `main`** y **Fase 5 — PR 10 (Acto 5: El Trono del Fin)** completa:
  - **PR 10 (Acto 5: El Trono del Fin):** nuevo mapa LDtk conectado `tronoAct5.ldtk.json` (6 sectores blanco cálido, Antesala de supervivientes con `resolveAntesalaSurvivors`, 2 atajos permanentes) y despachador unificado de entrada de campaña de los 5 Actos (`controllerActCampaignEntry.ts`, sacando `controllerWorldRegion.ts` y `controllerHubActions.ts` de la zona roja); **Orrem Dal**, rescate de Ishune (`act5.ishune.freed`), puerta de Marga Soler, cinta de Voss vivo (`act5.tape.found`), **La Mesa dinámica** (`buildLaMesaChairRoster`), **Ilyan Voss** reactivo de 3 fases (*La cena*, *Las sillas* reconocibles en combate, *Solo* con pausa de la cinta) y turno del **Primer Eco** (`triggerFirstEchoTurn`, retirando sin pérdida `crossroads_act_5`); **100 % de cobertura de arte pintado** (12/12 jefes de `BOSS_CATALOG` + 3/3 `ARENA_BOSS_CATALOG` + 100 % arquetipos de enemigos, `clipped = 0`).
  - **Final del Acto 1 corregido (`fix/acto1-final-del-centinela`):** el Núcleo hace aparecer al Centinela de Hierro real (3 fases, barra de jefe, sin escuadra ni mini-jefe); los dos cierres despejan la zona, completan el Acto 1 y abren el Acto 2 y el regreso a Amarra; la placa ORDEN 9 se ve y se lee en su nodo; guardar y reanudar reinicia el combate limpio (`bastionCentinelaZone.ts`).
  - **En `main` (#150, #158, #159):** Actos 1–4 conectados completos (Bastión Quebrado, Crisol Profano, Ciudadela del Velo, Territorio de las Cenizas), combate visceral + audio 6 estados, Amarra viva + Cama 7 + 3 Rutas y co-op narrativo Acto 1 + C3.
- **Flujo de trabajo:** [FLUJO](FLUJO.md). El dueño hace los playtests cuando quiere; no se le espera para fusionar.
- **Siguiente:** 12d (cinco finales y epílogo) de [ROADMAP](ROADMAP.md); después 12e, Amarra, menú y sonido.
- **Sin comprobar jugando:**
  - La radio de Tres: su sonido, el dial con mando y en táctil, si los plazos aprietan lo justo, y el invitado con dos equipos.
  - La entrega 12a: si alguna pieza de arma o herramienta de oficio desequilibra, y las cinco herramientas en cooperativo con dos equipos.
  - La entrega G entera: dificultad de la huida y de las tres noches, sonidos nuevos y los interludios en cooperativo con dos equipos.
  - Dificultad de los jefes de mitad de acto, de la huida y del asedio, y la entrega E en cooperativo.
  - Dificultad de los actos 2 a 5 con Levantados, sonido de las voces juntas y la visita a Amarra en cooperativo.
  - Vagón y combates de sala entera en cooperativo con dos equipos.
  - Final del Acto 1: sensación del combate en el Núcleo conectado, placa ORDEN 9 en los tres renderers y sonido de los dos cierres.
  - PR 10 (Acto 5: El Trono del Fin): `tronoAct5`, Antesala con supervivientes, Orrem Dal, La Mesa dinámica, Ilyan Voss reactivo de 3 fases, turno del Primer Eco y las figuras pintadas finales.
  - Actos 1–4 en `main` en solitario y cooperativo (protocolo `1.4`), más medición de `?renderer=gpu` en la Radeon 780M (< 16,6 ms).
- **Avisos del dueño sin resolver:** ninguno.
- **Contador de consolidación:** la consolidación C4 va dentro de 12e.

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
