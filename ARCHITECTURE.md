# ARCHITECTURE.md — jueguitoxd

Mapa técnico del proyecto. Verificado contra la rama de consolidación C3 (`feat/p15-pr6-coop-act1-and-c3`, Fase 1 + C3). El código, los tests y la configuración activos prevalecen sobre este documento; vuelve a comprobarlos antes de tomar decisiones de implementación.

## A. Arquitectura General y Fronteras de Capas

- **Runtime**: Node.js `>= 22.18` (`"type": "module"`), TypeScript `^7.0.2` (`"strict": true`).
- **Frontend / Render**: React `^19.0.1`, Vite `^8.3.0`, Tailwind CSS `^4.3.3`, `lucide-react`, `motion`, `vite-plugin-pwa` `^2.0.0`. PixiJS `^8.23.0` impulsa el backend predeterminado `HybridRenderer` (composición WebGL, iluminación diferida 2D, paralaje GPU y post-FX); ya no existe un backend Pixi de dibujo independiente.
- **Backend / Co-op / LAN**: Express `^4.21.2`, `ws` `^8.23.1`, `dotenv` (`server.ts`, `serverMultiplayer.ts`, `serverReconnect.ts`, `serverRelay.ts`, `serverSanitizers.ts`, `serverSecurity.ts`).
- **Tests / Desktop**: `tsx` `^4.21.0` (`node:test`, descubrimiento automático vía `scripts/run-tests.mjs`), `esbuild` `^0.25.0`, Electron `^35` (`electron/`).

```text
src/data/*         → Catálogos estáticos puros (solo importan tipos de src/core/types.ts u otros src/data/*)
                     campaignActs, campaignWorldLore, factionCatalog, factionContracts, rpgCore, runes,
                     doctrines, weapons*, relics*, bosses*, encounters, classes, skills*, balance, biomes,
                     equipment, difficultyModes, maps/bastionAct1.ldtk.json
   ▲
src/core/*         → Simulación determinista headless (SeededRng / RngStreamRegistry, cero DOM)
   ├── Tipos base: types.ts, entityTypes.ts (+ enemyEntityTypes.ts, gameEventTypes.ts, floatingTextTypes.ts),
   │               roomTypes.ts (+ roomEffectsTypes.ts), factionTypes.ts, enemyVerbTypes.ts
   ├── GameController.ts → controller/{GameControllerBase, controllerBootstrap, controllerActions,
   │                                   controllerRoomInteractions, controllerPreferences, controllerHubActions,
   │                                   controllerRpgActions, controllerLoop, controllerFeedback, controllerModals,
   │                                   controllerCoopHost, controllerCoopClient, coopClientInput, controllerState,
   │                                   controllerRenderer, controllerContextLoss, controllerSaveActions,
   │                                   controllerRadioComms, controllerScenes, controllerSpectacleBridge, ...}.ts
   ├── RunStateMachine.ts (title | hub | boss_intro | playing | paused | upgrade | gameover)
   ├── World.ts + world/{runStateStore, balanceScaling, worldSquad, worldCombat, worldEnemyDeath,
   │                     worldSpawning, worldRoomLifecycle, worldInteractions, worldHudSnapshot,
   │                     worldHudSnapshotSections, riftRoom, floatingTexts, tacticalRoomProps,
   │                     tacticalPropResolvers, ...}.ts
   │   └── RunStateStore (world.runtime): estado vivo JSON-serializable (campaignCtx, cityHub,
   │       tacticalProps, squadBrain, parryRuntime, procContext, standaloneClock, risingCorpses,
   │       squadAlly, truce, reyes, yhara, mareaMorale, stalkRoom, duelRoom, storyRooms)
   ├── save/{campaignSlots, worldSaveStore, worldSaveTypes, runSaveStorage, runSaveTypes}.ts
   │   └── 3 ranuras de campaña (`slot-1`..`slot-3`) envolviendo `RpgProfileV4`, `WorldSaveV2` y `RunSuspendSaveV1`
   ├── combat/{combatCaps, combatDamagePipeline, playerStatCache, procExecutionContext}.ts
   │   ├── Pipeline de daño en 4 capas (Base → Aditiva [PlayerStatCache] → Multiplicativa/Skills → Crítico + Caps)
   │   └── ProcExecutionContext (presupuesto unificado por tick, límite de re-entrancia e ICDs por slot)
   ├── hub/{cityHubState, cityHubSimulation, trainingDummySim, cityHubSnapshot, hubInternalTypes}.ts
   ├── narrative/{storyFacts, narrativeMemory, campaignRoutes, sceneDirector, reyesNotebook, echoNameTypes,
   │              echoNamesCues, corpseCues, truceCues, lampCues, stalkCues, storyRoomCues}.ts
   ├── worldRegion/{regionRegistry, ldtkLoader, ldtkEntityParser, bastionAct1Loader, worldRegionTypes,
   │                worldRegionNetSync}.ts
   ├── rpg/{campaignAndContracts, campaignMapGenerator, campaignSanitizer, contractTracker,
   │        blacksmithCrafting, buildSynergyMatrix, rpgPersistence, rpgCharacter, rpgClasses,
   │        rpgEquipment, rpgBuilds, rpgHudBuilder, rpgEncounterDirector,
   │        rpgItemization, squadLoadout}.ts
   └── net/{netTypes, snapshotSerializer, snapshotApplier, snapshotEncounterApplier, netFxPipeline,
            combatPresentationFx, ammoNetSync, mareaRankNetCodec}.ts
   ▲
src/systems/*      → Sistemas a 60 Hz y registros modulares exhaustivos (sin importar estado cliente UI/HUD)
   ├── Weapons: WeaponSystem.ts + weapons/{weaponDispatchRegistry, weaponCoreHandlers, weaponExoticMechanics,
   │            weaponChargeAndBeam, weaponPrimaryMelee, weaponFiring, weaponBallistics,
   │            shotResources, combatCommitmentAndParry, weaponStats, ...}.ts
   ├── Relics:  RelicSystem.ts + relics/{relicHookRegistry, relicHookTypes, relicPrimitives,
   │            relicElementalAndKillHooks, relicMobilityAndOrbitHooks, relicProjectileHooks,
   │            relicExpandedBridge, relicDraft}.ts
   ├── Skills:  skills/{classActiveSkills, classSkillRuntime, skillCombatHooks}.ts
   │            + skills/classes/{classSkillRegistry, ironVanguardSkill, sigilAcolyteSkill,
   │                              abyssStalkerSkill, plagueAlchemistSkill, chronoWardenSkill, classSkillShared}.ts
   ├── Bosses & AI: EnemyAISystem.ts + enemyAI/{stageEscalation, eliteActiveAffixes, antiStaticPressure,
   │                squadTacticsBrain, bossPatterns, bosses/bossPatternRegistry, bosses/centinelaNarrativeAI,
   │                bosses/*Patterns}.ts
   ├── Acto 1, Bastión y Amarra: corpseRising, levantadoBehavior, medkitSystem, somaticFearSystem,
   │                bastionVariableStretches, frontStateSystem, encounterPacingDirector, bastionStoryBridge,
   │                doorListenSystem, gateSceneSystem, act1MontesSystem, amarraLivingHub,
   │                squadAllySystem, squadAllyWounds, truceSystem, truceState, truceTogether, truceActors,
   │                reyesSystem, reyesState, yharaSystem, yharaState, mareaMorale, mareaMudoPunish,
   │                roomLamps, stalkRoom, duelRoom, duelState, storyRoomSystem, storyRoomPlacement,
   │                storyRoomPersistence, screenClarity (solo cliente)
   └── Core/RPG: MovementSystem, CollisionSystem, PetSystem, ProgressionSystem,
                 rpg/{equipmentCombatHooks, runeAndDoctrineHooks, runeEffectExecutor}.ts
   ▲
src/engine/*       → Infraestructura determinista/headless (GameLoop, SeededRng, rngStreams [RngStreamRegistry],
                     EventBus, Camera, InputManager, RemoteInput, MultiplayerClient, SpatialHashGrid, ObjectPool,
                     net/{netProtocol, netSnapshotCodec, netTacticalCodec, netPrediction, netInterpolation,
                          netReconnect, netMessageDispatch, netLanApi, netTelemetry, encounterNetCodec,
                          echoNamesNetCodec, corpseNetCodec}.ts,
                     assets/{assetManifestTypes, assetManifestValidator, assetRegistry}.ts,
                     audio/{audioEngineCore, audioMixer, ambientBiomeBed, musicSequencer, musicProfiles,
                            radioVoiceProfiles, sfxRadioComms, sfxMareaBreath, sfxTruce, sfxNotebook, sfx*}.ts)
   ▲
src/audio/*        → Presentación sonora comercial Web Audio API (no-op seguro en headless, nunca muta simulación)
                     {audioMixBus, ambienceProfiles, biomeAmbienceEngine, adaptiveMusicLayers,
                      combatFoleyAndSpatial, commercialAudioDirector, audioStateDirector, bastionAudioSynth}.ts
                     Grafo: sfxBus sin filtrar ni duck; musicBus + ambienceBus → duck de impacto → LPF baja vida → limitador maestro
   ▲
src/renderer/*     → Capa de presentación desacoplada vía contrato IGameRenderer (rendererContract.ts)
                     ├── hybrid/ (backend predeterminado: Canvas offscreen + iluminación diferida 2D, abismo GPU y post-FX PixiJS v8)
                     │   {HybridRenderer, hybridFramePipeline, hybridFallbackHelper, adaptiveQualityController,
                     │    hybridChannels, combatMaskPass, worldSwitch, deferredLightingFilter, roomNormalMapBake,
                     │    emissiveBufferPass, parallaxAbyssLayer, postFxFilters, cinematicAtmosphereFilter,
                     │    shockwaveFilter, glowGuardFilter, damageFringe, hybridContract.test}.ts
                     ├── gpu/ (dibujo GPU vía ?renderer=gpu dentro de HybridRenderer para combate, Hub y WorldRegion)
                     │   {gpuWorld, gpuPen, gpuBatch, gpuTextures, penPath, penShapes, penColor}.ts
                     ├── CanvasRenderer.ts (+ canvasRendererPassState.ts; opt-out con ?renderer=canvas y fallback automático sin WebGL)
                     ├── pixi/pixiColorAndTextureUtils.ts (utilidades retenidas; no es un backend)
                     ├── Selector ?renderer=canvas|hybrid|gpu (default: hybrid pendiente de medición p95 en Radeon 780M; ?renderer=canvas opt-out; ?renderer=gpu habilita GpuWorld en combate/Hub/regiones; ?renderer=pixi alias legado de hybrid)
                     ├── depth/{depth25DMetrics, biomeArchitectureBake, cityHubDepth25D, amarraPropsLayer,
                     │          ySortedWorldLayer, ...}.ts
                     ├── figures/{figureKit, figureParts, figurePose, hubResidents, ...}.ts
                     └── layers/{cityHubLayer, actorsLayer, arenaFloorLayer, enemiesLayer, lightingLayer,
                                 dynamicLightPool, worldRegionTileCache, mareaRankLayer, lampPanelLayer,
                                 duelShieldLayer, storyRoomLayer, reyesLayer, yharaLayer, truceLayer, ...}.ts
   ▲
src/ui/*           → React HUD, Modales, Lobby, LAN/Reconexión y Móvil (jamás mutan simulación; pasan por GameController)
                     ├── ui/hub/{HubOverlayHud, HubCampDrawer, HubStationModals, LockerPanel,
                     │           ReyesNotebookPanel, CampaignMapPanel, SeedDeskPanel, FactionContractsPanel}.tsx
                     ├── ui/rpg/{BlacksmithForgeModal, BlacksmithForgePanels, BuildSynergyPanel, ...}.tsx
                     ├── ui/{MultiplayerLobby, LanServerPanel, ReconnectBanner, CoopOverlays, ...}.tsx
                     └── ui/mobile/{mobileLayout.css, viewportLayout.ts, useMobileViewport.ts, TouchActionCluster.tsx}
   ▲
server*.ts / electron/* → Servidor autoritativo HTTP/WS + LAN offline + empaquetado Desktop Windows
                     ├── server.ts, serverMultiplayer.ts, serverReconnect.ts, serverRelay.ts,
                     │   serverSanitizers.ts, serverSecurity.ts
                     └── electron/{main.cjs, preload.cjs, package.json, build-exe.bat} + scripts/{bundle-server, prepare-electron}.mjs
```

### Comunicación por `EventBus` y PRNG Particionado
- `EventBus<GameEvents>` conecta simulación → audio/juice (`controllerFeedback.ts`), FX co-op (`netFxPipeline.ts`), runas/doctrinas (`runeAndDoctrineHooks.ts`) y el tracker de contratos de campaña (`bindCampaignCombatTracker` en `campaignAndContracts.ts` escuchando `enemyKilled`, `enemyHit`, `playerDamaged`, `roomCleared` estrictamente fuera del Hub).
- `RngStreamRegistry` (`src/engine/rngStreams.ts`) aísla `SeededRng` en 5 streams deterministas (`combat`, `ai`, `loot`, `props`, `vfx`) con captura y restauración de estado sin pérdida para que VFX o críticos no alteren secuencias de IA ni loot.

---

## B. Ciclo de Vida Completo (Hub ↔ Expedición)

1. **Entrada al Hub**: El título (`TitleOverlay.tsx`) ofrece cuatro opciones que decide `ui/title/titleMenu.ts` a partir del guardado. **Continuar** reanuda la expedición suspendida o entra al Hub, y **Nueva campaña** entra al Hub con el Acto 1 elegido. Al entrar así (Solo) o al iniciar sala Co-op (`handleGameStarted` en `controllerCoopClient.ts`), `GameController.enterCityHub()` transiciona `RunStateMachine` a `'hub'`, inicializa `CityHubState` dentro de `world.runtime` (`RunStateStore`) y posiciona a los `1–4` jugadores (`MAX_PLAYERS = 4`) en la plaza central (`660, 445`). **Reto de hoy** (`startDailyChallenge`, en la mesa del cartógrafo) y `startNewRun()` / `new World(...)` conservan entrada directa a run para retrocompatibilidad.
2. **Navegación en Ciudad-Hub**: `runHubSquadSystems` → `updateCityHubSimulation` ejecuta movimiento ágil (`HUB_MOVE_SPEED_MULT = 1.28`), dash, colisiones contra muros/pilares/estaciones, proximidad `[E]` y combate en vivo sobre el **Maniquí de Pruebas** (`normal` / `armored` / `boss` 14% clamp) aplicando equipo, runas y Doctrinas sin gastar recursos ni otorgar oro/XP/contratos. En la **Taquilla** (`LockerPanel.tsx`) se eligen clase, equipo y aspecto; en cooperativo la clase se elige en la sala de espera, porque viaja con el mensaje de entrada. El cuaderno de Reyes va en `hub.notebook` y no en `hub.stations`, porque todo lo que entra ahí recibe además conducto en el suelo, marca luminosa y cuerpo sólido, y el cuaderno cuelga de una columna que ya es sólida; solo existe en solitario o en el anfitrión y con `act1.reyes.fallen` (reglas en `core/narrative/reyesNotebook.ts`).
3. **Selección de Acto y Ruta**: En la **Mesa del Cartógrafo** (`CampaignMapPanel.tsx`), el jugador inspecciona los 5 Actos, elige estrategia de ruta y opcionalmente activa modificadores de Maestría (post-Acto V).
4. **Inicio de Expedición**: Al interactuar con el **Portal de Expedición** (inmediato en Solo; votación/listo en Co-op) o lanzar desde la Mesa, `launchExpeditionFromHub` limpia el estado transitorio del Hub, activa el contexto de campaña (`beginWorldCampaignExpedition`), fija el bioma/etapa del Acto y transiciona a `'playing'` / `'boss_intro'`.
5. **Progresión de Salas**: `worldSpawning.ts` y `stageEscalation.ts` aplican escalado hostil del Acto (HP moderado, tokens dinámicos de ataque, élites con afijos activos, jefe de cierre del Acto). `systems/riftPressureRuntime.ts` suma las reglas acumulativas de Presión de Grieta P1–P4 (tokens, afijos apilados, detonaciones, refuerzos) en campaña, región y diaria, sin tocar el HP enemigo; el anfitrión es la autoridad y los números viven en `data/riftPressureRules.ts`.
6. **Derrota o Victoria de Jefe**:
   - En **derrota** (`gameover`): `StatusModal` y `CoopEndModal` ofrecen retorno directo a la Ciudad-Hub (`returnToCityHub`), registrando la expedición en `expeditionLog` y conservando materiales, runas, progreso de contratos y reputación.
   - En **victoria de Jefe de Acto**: `campaignAndContracts.ts` marca el Acto completado (`recordCampaignActCompletion`), desbloquea secuencialmente el siguiente Acto, encola la Encrucijada (`pendingCrossroadsActId`), evoluciona la Ciudad-Hub y retorna al Hub.
7. **Radio reactiva**: `controllerRadioComms.ts` traduce eventos reales (inicio de run, jefe, derrota, retorno al Hub, juramento) en transmisiones de `data/radioCommsCatalog.ts` elegidas por `selectRadioComm` (`systems/radioComms.ts`) y actualiza `WorldSaveV2.narrativeMemory`. `core/narrative/storyFacts.ts` anota en `narrativeMemory.facts` lo que hizo el jugador (compuerta y jefe del Acto 1; nunca desde un invitado) y las líneas lo leen con `requiresFacts`/`forbidsFacts`. `RadioCommsOverlay.tsx` las muestra sin pausar ni capturar entrada, espera mientras haya un modal o intro de jefe y avisa con `presentRadioComm`: solo entonces la línea suena y cuenta como oída. No toca la simulación. En co-op el anfitrión reenvía por `netFxPipeline.ts` (`forwardRadioFx`) cada línea que sale al aire y cada vaciado de cola; el invitado los entrega a su overlay (`receiveRadioFx`) y solo los muestra y reproduce, sin elegir líneas ni tocar su `narrativeMemory`.
8. **Nombres de los ecos**: `data/echoNames.ts` (catálogo) y `systems/echoNamesSystem.ts` (placas y qué Resonante lleva nombre) leen y escriben `narrativeMemory.knownNames`/`restedNames` solo en solitario o en el anfitrión. `finalizeEnemyDeath` pregunta antes de matar a `tryHoldEchoDeath` (`systems/echoWavering.ts`): un eco con nombre titubea 4 s con 1 HP y `dying === false`, así que la sala sigue sin despejar y quien llame a `finalizeEnemyDeath` o `damageEnemy` debe mirar `dying`/`killed`. Reconocerlo lo retira sin `enemyKilled` ni botín y emite `echoNameRested`. Toda fuente nueva de daño continuo o ataque automático debe respetar `isEchoWavering`.
9. **Pantalla limpia**: `systems/screenClarity.ts` guarda, solo en el cliente, cuánto se ve (`clean` por defecto, `full` en Ajustes) y quién tiene la única línea de texto del combate (`claimScreenText`, con prioridad escena, carta, radio, burla, acción, objetivo, guía y aviso). En `clean`, `GameHud` monta `ui/hud/CleanHud.tsx`; vida, MP y parry se leen junto al héroe (`heroGaugeLayer.ts`) y la tecla O dice el objetivo. Cada ataque tiene una sola marca, que decide `telegraphVisualCollector.ts` y pinta `unifiedTelegraphLayer.ts`: ningún otro layer dibuja avisos de ataque.
10. **Cuerpos que se levantan**: `data/levantados.ts` (reglas y arquetipos humanoides), `core/factionTypes.ts` (bandos `pacto`/`marea`/`levantado`), `core/world/riftRoom.ts` (única función que dice si hay Grieta en la sala; también la usa la recarga) y `systems/corpseRising.ts`. En una sala con Grieta, `finalizeEnemyDeath` deja un cuerpo en `world.runtime.risingCorpses`; a los 4,11 s sale un Levantado, que es un enemigo con `risenFromCorpseId`. Para saber si la sala está en calma se usa `isRoomPacified`, no `livingEnemyCount() === 0`. Toda explosión nueva llama a `cutCorpsesInBlast`. Un Levantado muere sin `enemyKilled`, botín ni recompensa. Los invitados solo leen los cuerpos que envía el anfitrión.
11. **La tregua**: `data/truce.ts` (tiempos, textos y hechos), `systems/truceState.ts` (estado y consultas puras), `systems/truceSystem.ts` (escena hasta la decisión y retirada), `systems/truceTogether.ts` (el minuto) y `systems/truceActors.ts` (lo que comparten: andar, hablar, soltar y morir sin ruido), solo en solitario y en la sala de salida de la etapa 1-1. El estado vive en `world.runtime.truce` y se guarda con la partida. Un enemigo con `truceHold` no usa la IA normal: solo lo mueve `stepTruceActor`. El daño pasa por `absorbTruceHit`; toda fuente nueva de daño automático o de puntería automática debe respetar `isTruceHeld`. En la fase `together` los soldados sujetos (`isTruceFighter`) forman un anillo y disparan directo a la vida de los Levantados, sin ganchos ni puntuación; `huntTruceSoldier`, en el bucle de enemigos, sustituye la IA del Levantado que va a por uno de ellos, y `isTruceComrade` dice a quién atraviesan las balas del jugador. Los cuerpos del minuto son `risingCorpses` corrientes. **Amparo Reyes** va aparte y depende de la tregua, nunca al revés: `data/reyes.ts` (números y textos), `systems/reyesState.ts` (estado `world.runtime.reyes`, saneado y consultas), `systems/reyesSystem.ts` (camina, dispara, cae y se levanta) y `renderer/layers/reyesLayer.ts`. No es un `SquadAllyId` y no viaja por la red. `risenAs: 'reyes'`, en un cuerpo o en un Levantado, dice que es alguien conocido: conserva su figura, no se puede cortar mientras late y no cuenta para el tope de cuerpos. El silencio de la escena se pregunta con `isSceneSilent`, no con `isTruceSilent`. **Yhara Dal** (`data/yhara.ts`, `systems/yharaState.ts`, `systems/yharaSystem.ts`, `renderer/layers/yharaLayer.ts`) vive en `world.runtime.yhara` desde que Teru se levanta hasta que se va; también depende de la tregua, nunca al revés, y no es un `EnemyEntity`. No hay gancho de daño para ella: un ataque contra ella se lee de la puntería del jugador en el tick en que ataca y se escribe en `pendingHit`. `part` solo hace hablar a un soldado anónimo cuando ella no está, como en las partidas guardadas antes. **El sonido de la escena** sale de `core/narrative/truceCues.ts` (cuándo) y `data/truceScore.ts` (qué): la respiración de la Marea, los tambores del minuto y el tema de Yhara. Lleva su propio reloj con tiempo real, porque el de la simulación se entrecorta con cada hitstop, y solo lee el estado. Mientras suena, `MusicMode` vale `'scene'` y el secuenciador calla: la música la ponen las señales.
12. **Rangos de la Marea y siete tipos de sala del Acto 1 (Entrega 6)**: `data/mareaRanks.ts`, `systems/mareaMorale.ts`, `systems/mareaMudoPunish.ts`, `engine/audio/sfxMareaBreath.ts`, `core/net/mareaRankNetCodec.ts` y `renderer/layers/mareaRankLayer.ts` modelan la jerarquía viva de la Marea (`orillero`, `acompasador`, `anudado`, `mudo`), respiración al unísono, duda/rendición al caer quien marca el ritmo y castigo silencioso del Mudo. Las variantes de sala se orquestan con `systems/roomLamps.ts` + `core/narrative/lampCues.ts` + `renderer/layers/lampPanelLayer.ts` (luz por sala y lámparas cortables/reencendibles), `systems/stalkRoom.ts` + `core/narrative/stalkCues.ts` (acecho a oscuras), `systems/duelRoom.ts` + `systems/duelState.ts` + `renderer/layers/duelShieldLayer.ts` (duelos con Anudado que suelta su escudo a mitad), y `data/act1StoryRooms.ts` + `systems/storyRoomPlacement.ts` + `systems/storyRoomSystem.ts` + `systems/storyRoomPersistence.ts` + `renderer/layers/storyRoomLayer.ts` + `core/narrative/storyRoomCues.ts` (salas `historia` sin enemigos: ensayo de Teo, puesto cerrado por dentro y Orillero herido). Los módulos de simulación bajo `src/systems/` nunca leen `screenClarity.ts` ni estado de UI cliente.
13. **Bastión Conectado del Acto 1 (`WorldRegionIR` / LDtk)**: `src/data/maps/bastionAct1.ldtk.json` y `src/core/worldRegion/bastionAct1Loader.ts` modelan el Bastión Quebrado en 10 sectores conectados (4 hitos, 2 refugios cálidos sin encuentros y 3 tramos variables con atajos permanentes). `src/systems/bastionVariableStretches.ts` reconfigura los tramos entre incursiones, `src/systems/frontStateSystem.ts` sigue el estado vivo del frente, `src/systems/encounterPacingDirector.ts` modula el ritmo de encuentros, `src/systems/bastionStoryBridge.ts` enlaza los hitos narrativos del Acto 1 sobre la región y `src/systems/doorListenSystem.ts` permite escuchar tras compuertas antes de abrir.
14. **Combate visceral y audio reactivo de 6 estados**: `src/systems/medkitSystem.ts` (cura manual lenta), `src/systems/levantadoBehavior.ts` (cadencia y comportamiento propio de los Levantados), `src/systems/somaticFearSystem.ts` (pulsos somáticos de miedo/tensión) y `src/data/difficultyModes.ts` ajustan el tacto del combate sin inflar HP. En audio, `src/audio/audioStateDirector.ts` gestiona la máquina de 6 estados (`exploration`, `squad`, `horde`, `terror`, `refuge`, `loss`), el presupuesto estricto de 2 silencios por acto y el buffer rodante de 2 s de *Memoria del Barro*; `src/audio/bastionAudioSynth.ts` sintetiza de forma determinista el impulso de hormigón, la campana de Amarra, el pulso invertido de Grieta, respiraciones y la radio de cabecera.
15. **Clímax del Acto 1 y Amarra Viva**: `src/systems/gateSceneSystem.ts`, `src/systems/act1MontesSystem.ts` y `src/systems/enemyAI/bosses/centinelaNarrativeAI.ts` resuelven la compuerta final, el arco de Montes y la IA narrativa del Centinela de Hierro. Tras derrotar al Centinela, `src/systems/amarraLivingHub.ts` coordina el estado vivo de Amarra (campana de hierro de un solo toque, la secuencia de Cama 7 `bedCount: 7 -> 6` sin escribir en `narrativeMemory.facts` y líneas reactivas) y `src/core/narrative/campaignRoutes.ts` abre las tres rutas hacia el Acto 2 (`la_linea`, `la_orilla`, `el_umbral`). La presentación diegética de Amarra vive en `src/renderer/figures/hubResidents.ts`, `src/renderer/depth/amarraPropsLayer.ts` y `src/ui/hub/HubCampDrawer.tsx`.

---

## C. Campaña Multi-Acto (5 Actos Extensibles)

Definida declarativamente en `src/data/campaignActs.ts` y `src/data/campaignWorldLore.ts`:

| Orden | ID Estable | Nombre | Bioma | Guardián | Jefe de Cierre | Encrucijada |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| I | `act_1_bastion` | Bastión Quebrado | `tech` | Capataz de Brecha | `iron_warden` (Centinela de Hierro) | `crossroads_act_1` |
| II | `act_2_crucible` | Crisol Profano | `lava` | Certificador del Horno | `sigil_oracle` (Oráculo Sigilista) | `crossroads_act_2` |
| III | `act_3_veil` | Ciudadela del Velo | `ice` | Centinela Refractario | `glass_monarch` (Monarca de Cristal) | `crossroads_act_3` |
| IV | `act_4_ashes` | Territorio de las Cenizas | `toxic` | Mariscal de Ceniza | `ash_seraph` (Serafín de Ceniza) | `crossroads_act_4` |
| V | `act_5_throne` | El Trono del Fin | `void` | La Silla Vacía | `abyss_architect` (Arquitecto del Abismo) | `crossroads_act_5` |

- **Eventos de sala por Acto**: `getNarrativeEventsForAct` (`src/data/narrativeEvents.ts`) da a cada santuario solo los eventos propios de su Acto. El Acto 1 tiene tres; los Actos sin eventos propios y las runs directas usan los que no llevan `act`.
- **Desbloqueo secuencial estricto**: `isCampaignActUnlocked` y `selectCampaignAct` impiden saltar a un Acto sin completar su `prerequisiteActId`.
- **Decisiones / Juramentos**: cada cierre ofrece 2 juramentos excluyentes y persistentes (`campaignDecisions`) con consecuencias mecánicas reales (acotadas por `combatCaps.ts`), alteración de mapa, reacciones de NPCs (`HUB_NPCS`) y balance de facciones.
- **Endgame (Post-Acto V)**: al completar `act_5_throne`, se habilitan `ENDGAME_MODIFIERS` (`mastery_iron_pressure`, `mastery_twin_affixes`, `mastery_scarce_mercy`) que añaden exigencias tácticas reales.

---

## D. Mapa de Campaña (8 Tramos, 11 Tipos de Nodo)

Implementado en `src/core/rpg/campaignMapGenerator.ts` y visualizado en `src/ui/hub/CampaignMapPanel.tsx`:

- **Estructura determinista (`SeededRng`)**: grafo DAG de 8 profundidades (`0..7`): Entrada → Profundización → Territorio Hostil → Zona de Conflicto → Preámbulo del Jefe → Guardián/Miniboss → Antesala del Jefe → Jefe de Acto.
- **11 tipos de nodo**: `combat`, `elite`, `event`, `sanctuary`, `merchant`, `resources`, `secret`, `challenge`, `guardian`, `boss_antechamber`, `boss`.
- **Rutas alternativas**: `balanced_vanguard`, `high_risk_plunder`, `resource_prep`, `elite_hunt`, `lore_discovery`, `secret_breach` (condicionada por facción/juramento).
- **Validación automática**: `validateCampaignActMap` verifica 0 nodos huérfanos, 100% de caminos alcanzando al Jefe, Guardián y Antesala previos al Jefe y bifurcaciones activas.

---

## E. Facciones, Contratos Tácticos y Anti-Exploit

Definidos en `src/data/factionContracts.ts` y gestionados en `src/core/rpg/campaignAndContracts.ts`:

- **5 Facciones**: preserva las 3 originales (`iron_forge`, `sigil_conclave`, `abyss_scavengers`) y suma 2 órdenes de campaña (`veil_cartographers`, `ash_wardens`).
- **Cero relleno numérico**: los rangos (`0..3`) desbloquean planos de runas (`unlockedForgeRecipes`), rerolls de tablón, telemetría de élite, acceso a rutas secretas (`route_secret_breach`) y servicios de Hub (`hubUnlocks`).
- **18 Contratos Tácticos**: máximo `2` activos simultáneos (`MAX_ACTIVE_CONTRACTS = 2`), rotación determinista por `SeededRng`, cadenas conectadas (`prerequisiteContractId`) y contratos de reconciliación (`isReconciliation`) para recuperar reputación sin bloqueos permanentes.
- **Anti-Exploit**:
  - El Maniquí jamás otorga oro, XP, drops ni avanza contratos (`ctx.isHubMode` bloquea todo tracking en `EventBus`).
  - `claimCompletedContract` registra `${acceptedRotation}:${contractId}` en `claimedContractHistory` para impedir cobros duplicados.

---

## F. Combate en 4 Capas, `RunStateStore` y Persistencia (`RpgProfileV4`)

- **Pipeline de daño en 4 capas (`src/core/combat/combatDamagePipeline.ts`)**:
  1. **Base**: daño crudo saneado de arma, proyectil o proc.
  2. **Aditiva**: bonificadores cacheados por `PlayerStatCache` (`playerStatCache.ts`) de reliquias núcleo/expandidas y build RPG.
  3. **Multiplicativa**: multiplicadores de itemización y `computeClassSkillDamageMultiplier` evaluados antes del techo de daño.
  4. **Crítico y Caps**: soft-cap único `applyPlayerDamageSoftCap` (`<= 4.2x`), techo de crítico (`<= 3.25x`), límite de jefe (`clampIncomingBossDamage`, ~14% por golpe + DPS rodante) y mitigación por afijos.
- **`ProcExecutionContext` (`src/core/combat/procExecutionContext.ts`)**: contexto por mundo en `world.runtime.procContext` que unifica el presupuesto de procs por tick, el techo de re-entrancia (`depth <= 1`) y los cooldowns internos (`icdsBySlot`) entre reliquias, equipo, runas y doctrinas.
- **`RunStateStore` (`src/core/world/runStateStore.ts`)**: consolida el estado transitorio de simulación en `world.runtime` (plano y JSON-serializable: `risingCorpses`, `squadAlly`, `campaignCtx`, `cityHub`, `tacticalProps`, `squadBrain`, `parryRuntime`, `procContext`, `standaloneClock`).
- **`RpgProfileV4` (`src/data/rpgCore.ts`) y 3 Ranuras de Campaña (`src/core/save/campaignSlots.ts`)**:
  - **Ranuras (`slot-1` | `slot-2` | `slot-3`)**: `campaignSlots.ts` encapsula por ranura `RpgProfileV4`, `WorldSaveV2` (`src/core/save/worldSaveStore.ts`) y `RunSuspendSaveV1` (`src/core/save/runSaveStorage.ts`), con migración idempotente sin pérdida desde los guardados singleton heredados hacia `slot-1`; las preferencias de usuario permanecen globales fuera de ranura.
  - **Persistentes entre expediciones**: `campaignState`, `activeContracts`, `factionRanks`, `hubUnlocks`, `campaignDecisions`, `equippedGear`, `gearInventory`, `craftMaterials`, `runeInventory`, `unlockedForgeRecipes`, `level`, `attributes`, `factions`, `masteries`, `unlockedSkills`.
  - **Exclusivos de una run**: `world.enemies`, `world.pickups`, `world.shards`, `world.curses`, `world.route`, `world.appliedUpgrades`, `player.relics`, `world.runtime`.
  - **Saneamiento estricto**: `sanitizeCampaignProfileExtensions` (invocado desde `migrateProfileV3ToV4` y `sanitizeRpgProfile` en `rpgPersistence.ts`) sanea JSON corrupto, `NaN`, contratos duplicados o excedentes (`> 2`), Actos inválidos y reputaciones fuera de `[-100, 100]`.
- **Aliado del Acto 1 (Ilsa o Teo)**: `squadAllySystem.ts` lo recluta, lo mueve y resuelve la Puerta del Bastión; `squadAllyWounds.ts` lleva todo lo que le hace el enemigo (aguante, caída, cobertura, retirada y venda) y sus números están en `SQUAD_ALLY_WOUND_RULES` (`src/data/squadAllies.ts`).
  - **Ataque nuevo de un enemigo**: después de golpear a los jugadores, llama a `hitSquadAlly`, `hitSquadAllyInCircle` o `hitSquadAllyOnLine`. Solo `squadAllyHitCost` decide cuánto cuesta.
  - **Ataque nuevo de un jefe**: marca con `fromBoss` sus proyectiles, morteros y rayos. Un jefe no apunta a los aliados ni les hace daño.
  - **Entre partidas**: `NarrativeMemory.bandagedAllies` guarda quién se retiró herido. En combate nadie entra en `fallenAllies`.

---

## G. Cooperativo (1–4 Jugadores), Red y Servidor LAN/Electron

- **Capacidad canónica y protocolo**: `MAX_PLAYERS = 4` (`src/core/config.ts`); protocolo de red vigente `1.10` (`NET_PROTOCOL_VERSION` en `src/engine/net/netProtocol.ts` y `PROTOCOL_VERSION` en `serverMultiplayer.ts`).
- **Paridad host-guest y loadouts por asiento**: `src/core/rpg/squadLoadout.ts` y `src/core/controller/coopClientInput.ts` garantizan loadouts RPG independientes por slot, cursor remoto, paridad de combate y sincronización táctica.
- **Módulos de red (`src/core/net/` y `src/engine/net/`)**:
  - Contratos y snapshots: `netTypes.ts`, `snapshotSerializer.ts`, `snapshotApplier.ts`, `netSnapshotCodec.ts`, `netTacticalCodec.ts`, `netFxPipeline.ts`.
  - Encuentro (telegraphs de refuerzo, aliado de escuadra, Eco Caído, Nombres, cuerpos que laten, munición y rangos/moral de la Marea): `encounterNetCodec.ts`, `echoNamesNetCodec.ts`, `corpseNetCodec.ts`, `mareaRankNetCodec.ts` y `ammoNetSync.ts` (cable), `snapshotEncounterApplier.ts` (hidratación del guest) y `combatPresentationFx.ts` (FX compartidos host/guest, reenviados por `netFxPipeline.ts`).
  - Textos flotantes: `World.spawnFloatingText` se muestra en el host y viaja a los guests como evento `text` con su `category`; `spawnLocalFloatingText` no se reenvía (cues con FX propio y progreso del perfil local).
  - Predicción, interpolación y reconexión: `netPrediction.ts`, `netInterpolation.ts`, `netReconnect.ts`, `netProtocol.ts`, `netMessageDispatch.ts`, `netLanApi.ts`, `netTelemetry.ts`.
- **Hub compartido y Portal**: `handleGameStarted` (`controllerCoopClient.ts`) coloca a host y clientes en `phase: 'hub'`. El host corre `runHubSquadSystems`, sincroniza `NetHubSnapshot` vía `encodeHubStateWire` / `decodeHubStateWire` y gestiona la votación del portal (`hub_portal_ready` / `hub_interact`).
- **Servidor autoritativo y Electron**: `server.ts`, `serverMultiplayer.ts`, `serverReconnect.ts` (ventana de reconexión), `serverRelay.ts`, `serverSanitizers.ts` y `serverSecurity.ts` (CORS, límites de tasa y orígenes permitidos). Para distribución de escritorio offline/LAN en Windows, `scripts/bundle-server.mjs` y `scripts/prepare-electron.mjs` empaquetan servidor y frontend dentro de `electron/`.

---

## H. Extensibilidad (Registros Modulares Sin Reescribir el Motor)

- **Nueva Arma**: registrar definición en `src/data/weapons*.ts` y su manejador en `src/systems/weapons/weaponDispatchRegistry.ts`. El manejador paga el disparo con `beginCommittedShot` (`shotResources.ts`), que decide entre bala y MP según `getWeaponCalibre` (`src/data/ammoTable.ts`).
- **Nueva Reliquia**: añadir en `src/data/relics*.ts` y conectar sus hooks en `src/systems/relics/relicHookRegistry.ts`.
- **Nueva Skill `[Q]` de Clase**: registrar ejecutor en `src/systems/skills/classes/classSkillRegistry.ts`.
- **Nuevo Jefe**: añadir en `src/data/bosses*.ts` y registrar su módulo de patrones en `src/systems/enemyAI/bosses/bossPatternRegistry.ts`.
- **Nuevo Acto / Facción / Contrato / NPC**: declarar en `CAMPAIGN_ACTS` (`src/data/campaignActs.ts`), `HUB_FACTIONS` / `TACTICAL_CONTRACTS` (`src/data/factionContracts.ts`) o `HUB_NPCS` (`src/data/hubNpcs.ts`).

---

## I. Contrato de Renderizado, Canvas/Hybrid y `public/assets/`

1. **Contrato agnóstico `IGameRenderer` (`src/renderer/rendererContract.ts`)**:
   - Define el ciclo de vida unificado: `mount(canvas)`, `resize(width?, height?)`, `render(world, camera, pointer, phase, alpha, realDt)`, `getViewportMetrics()`, `clearRoomCaches()` y `dispose()`.
   - `GameController`, `controllerState.ts`, `controllerLoop.ts`, `controllerActions.ts` y `App.tsx` trabajan contra el contrato y la factory `createGameRenderer(...)`, no contra una implementación concreta.

2. **Backend Hybrid predeterminado (`src/renderer/hybrid/`)**:
   - Es el backend predeterminado (`'hybrid'` permanece por defecto pendiente de medición p95 en Radeon 780M): `parseRendererBackend` (`src/renderer/rendererContract.ts`) devuelve `'hybrid'` cuando no hay query o se omite `?renderer=`. El selector admite `?renderer=canvas|hybrid|gpu`: `?renderer=hybrid` lo selecciona explícitamente, `?renderer=gpu` activa `GpuWorld` dentro de `HybridRenderer` para combate, Ciudad-Hub y regiones `WorldRegion`, `?renderer=canvas` es el opt-out 2D y `?renderer=pixi` se mantiene como alias legado de `hybrid` (**no reactiva ni representa el renderer Pixi antiguo**).
   - `src/main.tsx` carga y registra `src/renderer/hybrid/HybridRenderer.ts` de forma lazy en `bootstrap()` cuando el backend elegido no es `'canvas'`.
   - Si el backend no está registrado, WebGL no está disponible, falla la inicialización (`pixi_init_failed`), un shader no enlaza (`shader_link_failed`), el render lanza un error (`webgl_render_failed`) o el contexto WebGL no vuelve en 1,5 s (`webgl_context_lost`), la selección o `HybridRenderer` pasan a `CanvasRenderer` en el mismo frame. La decisión sale solo de errores reales de WebGL (`src/renderer/hybrid/webglHealth.ts`), nunca de adivinar el hardware.
   - Archivos en `src/renderer/hybrid/`:
     - `src/renderer/hybrid/HybridRenderer.ts`: backend `IGameRenderer` que coordina ciclo de vida, inicialización WebGL, calidad adaptativa, listeners y fallback a Canvas.
     - `src/renderer/hybrid/hybridFramePipeline.ts`: grafo de escena PixiJS v8 (abismo, sprite base, brillos protegidos, mundo vivo, iluminación diferida, post-FX) y ejecución por frame extraída de `HybridRenderer.ts`.
     - `src/renderer/hybrid/hybridFallbackHelper.ts`: superficie de fallback a Canvas, diagnóstico de runtime, snapshots vacíos, listeners de ciclo de vida, desmontaje ordenado de recursos y temporizador EMA por frame.
     - `src/renderer/hybrid/hybridChannels.ts`: dueño de los buffers offscreen (normales a `0.5x`, emisión a `0.35x` y máscara de combate a `0.35x`): los dimensiona, pinta y sube a la GPU. `bufferCamera.ts` les da a todos la misma cámara.
     - `src/renderer/hybrid/combatMaskPass.ts`: máscara de combate a `0.35x` (`COMBAT_MASK_SCALE = 0.35`): rojo, proyectiles y telégrafos hostiles; verde, enemigos; azul, héroe y escuadra. Repite la cola de actores en el orden de la escena, así que la cobertura tapa a quien está detrás.
     - `src/renderer/hybrid/glowGuardFilter.ts`: último filtro del contenedor de brillos (rayos y los dos blooms). Quita el brillo sobre cuerpos y amenazas; las partículas van aparte, por encima.
     - `src/renderer/hybrid/damageFringe.ts`: pulso de separación de color al recibir daño, solo en los bordes de la pantalla.
     - `src/renderer/hybrid/deferredLightingFilter.ts` (shader en `deferredLightingShader.ts`): filtro GLSL de iluminación diferida 2D per-pixel (difuso + especular Blinn-Phong, aura/cono táctico del héroe y hasta 16 luces puntuales en `high` u 8 en `low`). Las ráfagas de combate, las luces de estados elementales (máx. 4 en `high`, 2 en `low`) y el realce `uSynergySurge` de los Peak Moments provienen de `src/renderer/layers/combatDynamicLights.ts`.
     - `src/renderer/hybrid/roomNormalMapBake.ts`: horneado cacheado por sala de normal maps en espacio tangente (`0.5x` en `high` y `low`, desactivado en `off`) más domos normales para props y para los actores sin hornear.
     - `src/renderer/hybrid/emissiveBufferPass.ts`: pase offscreen a escala `0.35x` (`EMISSIVE_BUFFER_SCALE = 0.35`) que renderiza únicamente fuentes emisivas reales (máscaras de sala, visores/ojos, disparos, proyectiles, explosiones, portales y telégrafos Pass-B). La sala emite a menos fuerza que el combate.
     - `src/renderer/hybrid/parallaxAbyssLayer.ts`: fondo nativo PixiJS v8 de abismo en 3 capas con paralaje y niebla `fbm` GLSL por bioma montado detrás de la escena.
     - `src/renderer/hybrid/postFxFilters.ts`: pipeline de post-FX híbrido con bright-pass, bloom selectivo HDR de doble escala sobre el buffer emisivo y orquestación de filtros de atmósfera y ondas de choque.
     - `src/renderer/hybrid/cinematicAtmosphereFilter.ts`: filtro GLSL de pase único con gradación cromática por bioma, grano fílmico, aberración cromática por daño (solo en los bordes), viñeta reactiva, tensión de baja vida y shimmer.
     - `src/renderer/hybrid/shockwaveFilter.ts`: filtro GLSL de ondas de choque radiales y ring buffer de capacidad fija (`MAX_SHOCKWAVES = 4`) con tasa limitada y bypass automático en reposo.
     - `src/renderer/hybrid/hybridGlProgram.ts`: crea los programas GL de los filtros en `highp`. Todo filtro nuevo pasa por aquí: con la precisión por defecto de Pixi, leer `uInputSize` en el fragmento no enlaza. En una capa con filtros, el `blendMode` va en el último filtro; el del sprite se ignora.
     - `src/renderer/hybrid/hybridContract.test.ts`: pruebas de contrato para `parseRendererBackend`, paridad de `IGameRenderer` y fallback a Canvas ante error de inicialización Pixi.

   - **Dibujo nativo GPU (`?renderer=gpu`, `src/renderer/gpu/`)**: es el mismo `HybridRenderer` con un `GpuWorld` habilitado para salas de combate, Ciudad-Hub y sectores `WorldRegion` (calidad `'off'` sigue por canvas; `'hybrid'` se mantiene como predeterminado pendiente de medición p95 en Radeon 780M). `src/renderer/hybrid/worldSwitch.ts` elige en cada frame entre la vista GPU y el canvas subido.
     - `gpuPen.ts`: hace de `CanvasRenderingContext2D` y convierte lo que pintan las capas en triángulos. **Las capas son las mismas en los dos modos: lo nuevo se escribe una sola vez.** No admite `clip('evenodd')`, trayectos con agujeros, sombras de canvas ni `destination-*`; eso va en un horneado con canvas propio. `gpuPen.test.ts` falla si una capa usa algo que falta.
     - `gpuBatch.ts`: junta los triángulos en pocas llamadas, con 8 texturas por llamada. `penPath.ts`, `penShapes.ts` y `penColor.ts` son la geometría y el color.
     - `gpuTextures.ts`: cada canvas horneado, degradado y texto sube una vez. Un canvas que se repinta en cada frame se marca con `markLiveCanvas` (`src/renderer/liveCanvas.ts`); sin la marca se queda en su primera imagen.
     - `gpuWorld.ts`: escena y canales de normales, emisión y máscara en texturas de la gráfica.
   - **Caché estática de tiles `WorldRegion` (`src/renderer/layers/worldRegionTileCache.ts`)**: hornea las celdas estáticas y el AO de contacto de cada sector LDtk en un canvas offscreen una sola vez por clave determinista (`computeWorldRegionCacheKey`), pre-indexa celdas de brasas/agua somera para animar solo esos tiles por frame y crea un canvas nuevo al invalidar para que `GpuTextures` suba la textura actualizada sin rastros obsoletos.

3. **Backend Canvas 2D opt-out y fallback (`src/renderer/CanvasRenderer.ts`)**:
   - `?renderer=canvas` es el opt-out explícito (cualquier valor inválido o vacío de `?renderer=` también selecciona `'canvas'`).
   - Mantiene una ruta de presentación 2D directa sin WebGL y actúa como fallback automático cuando `hybrid` no puede activarse o pierde el contexto WebGL.

4. **Dependencia PixiJS y utilidades retenidas**:
   - `pixi.js` es una dependencia activa del pipeline predeterminado en `src/renderer/hybrid/` (`HybridRenderer.ts`, filtros GLSL y capas PixiJS v8); retirar el renderer Pixi legado no implica retirar la librería.
   - `src/renderer/pixi/pixiColorAndTextureUtils.ts` permanece como módulo de utilidades compartidas. Su nombre de carpeta es histórico y no indica que el backend Pixi antiguo siga existiendo.

5. **Sistema de Manifiesto y Registro de Assets (`src/engine/assets/`)**:
   - `assetManifestTypes.ts`, `assetManifestValidator.ts` y `assetRegistry.ts` definen y validan el manifiesto, las rutas, dimensiones y pivots. La validación y resolución de assets no deben alterar el PRNG de la simulación.

6. **Legibilidad de combate**:
   - Todo texto flotante declara `category` (`damage`, `reward`, `callout`, `warning`, `voice`). `src/core/world/floatingTexts.ts` fusiona daño y gestiona la cola de callouts; `src/renderer/layers/floatingTextLayer.ts` dibuja el carril de callouts, mantiene los avisos dentro de pantalla y en HUD limpio deja pasar únicamente `'voice'` durante el combate (cuando el canal de texto de pantalla está libre). Lo comparten Canvas e Hybrid.
   - `PLAYER_THREAT_HEX` (`src/data/visualPalette.ts`) se reserva para lo que daña al jugador; `avoidDangerHue` y `playerProjectileColor` apartan de ese tono recompensas, callouts y disparos propios.

7. **Lámina de personajes (`src/debug/lineup/`)**:
   - `?lineup=act1` hace que `src/main.tsx` monte `mountAct1Lineup` en lugar de `App`: el elenco del Acto 1 en color y en grises, con las fábricas y funciones de dibujo del juego. Se carga bajo demanda; sin el parámetro solo se evalúa la URL. Uso y medidas en `docs/art/VISUAL_BIBLE.md`.

8. **Atlas de actores (`src/renderer/atlas/`)**:
   - `bakedBody.ts` define `BakedBody` (clave, celda, frames, orientaciones, colores que brillan y función `paint`; un arma que gira es una pieza aparte) y la selección de frame. `actorAtlas.ts` hornea cada frame la primera vez que hace falta (1 ms por frame de juego; mientras tanto se enseña la última imagen del mismo personaje) y lo guarda en una caché LRU de 64 MB (`sheetCache.ts`). Lo usan los dos backends; Canvas solo lee el color y el destello.
   - `bakeChannels.ts` deriva de los píxeles las normales (distancia al contorno y a las líneas de tinta), la emisión (colores declarados en `glow`) y la máscara del destello de golpe.
   - `actorFrameQueue.ts` guarda los actores y la cobertura dibujados en el frame; Hybrid los repite en los buffers de normales, emisión y máscara de combate, y los dos backends recortan con ellos a los enemigos de la oscuridad.
   - Escala única: `ACTOR_VISUAL_SCALE` (`src/data/actorScale.ts`) encoge hacia los pies a todo actor que no sea jefe. `figureBodies.ts` la aplica a las figuras; `compactActor.ts`, al arte en vivo (enemigos de actos posteriores, NPC y mascota). Es solo presentación: ningún radio ni alcance la lee.
   - Legibilidad: los límites de luz, brillo, decoración del suelo y separación de color están en `src/data/combatReadability.ts`; `depth/floorDecor.ts` hornea la decoración a menor voz.
   - `figureBodies.ts` apila las capas de una figura (cuerpo y piezas que siguen la mirada) y elige el frame según la pose; `enemyBodies.ts`, `heroBody.ts` y `squadAllyLayer.ts` eligen la figura; `warmFigures.ts` hornea por adelantado en frames tranquilos.
   - `src/renderer/figures/` contiene el arte: `figureKit.ts` (materiales y trazos), `figureParts.ts`, `figurePose.ts` (poses a partir de los temporizadores de la simulación, solo lectura), `noiseKit.ts` y un archivo por grupo del elenco. Siguen en vivo: jefes, mascota y los arquetipos de actos posteriores, además de barras, placas, anillos, sombras, equipo de élite y telegrafías.

9. **Regla de `public/` vs `public/assets/`**:
   - `public/assets/` está habilitada para recursos reales del juego: manifiesto, spritesheets, normal maps, tilesets y mapas LDtk.
   - La raíz de `public/` mantiene protegidos los iconos y archivos PWA (`icon.svg`, `apple-touch-icon.png`, `pwa-192x192.png`, `pwa-512x512.png`, `pwa-maskable-512x512.png`). Consulta `.agents/rules/frozen-zones.md`.

---

## J. Guardas Automáticas y Suite de Verificación

- **Modularidad orientada a cohesión y cuota**: `scripts/check-guards.mjs` emite un aviso suave a partir de `500` líneas (revisar responsabilidad sin fragmentar código cohesivo) y falla solo por encima de `750` líneas en producción (`1000` líneas para catálogos estáticos en `src/data/`; `*.test.*` exentos).
- **Determinismo estricto**: cero `Math.random(` en código de producción de `src/core/`, `src/systems/`, `src/entities/` y `src/engine/`; solo `SeededRng` / `RngStreamRegistry`.
- **Tipado estricto**: `"strict": true` en `tsconfig.json` y cero `as any`, `@ts-ignore` o `@ts-expect-error` en código de producción de `src/` (`*.test.*` exentos).
- **Fronteras de arquitectura**: `scripts/check-guards.mjs` verifica la frontera sim↔UI (`scripts/simUiBoundaryGuard.mjs`: impide que módulos de simulación bajo `src/systems/` importen `screenClarity` o `src/ui/`) y la frontera `src/data/` (prohíbe imports runtime hacia `src/systems/`, `src/renderer/` o `src/ui/`; `import type` permitido). Para auditoría de código muerto bajo demanda existe `scripts/audit-reachability.mjs`.
- **Pipeline local y CI**: en local bastan `npm run typecheck`, `npm run check:guards` y `npx tsx --test <archivos afectados>`; `npm run verify` ejecuta el conjunto completo (`typecheck`, `check:guards`, `npm test`, `npm run build`). `.github/workflows/ci.yml` valida además el arranque del servidor contra `/api/health`.
