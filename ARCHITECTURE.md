# ARCHITECTURE.md — Solo un Roguelike Normal

Documentación arquitectónica real y actualizada al código implementado en `solo-un-roguelike-normal` (`feat/renderer-interface-and-asset-manifest`).

## A. Arquitectura General y Fronteras de Capas

- **Runtime**: Node.js `>= 22.18` (`"type": "module"`), TypeScript `^7.0.2`.
- **Frontend**: React `^19.0.1`, Vite `^8.3.0`, Tailwind CSS `^4.3.3`, `lucide-react`, `motion`, `vite-plugin-pwa` `^2.0.0`.
- **Backend / Co-op**: Express `^4.21.2`, `ws` `^8.23.1`, `dotenv`.
- **Tests / Desktop**: `tsx` `^4.21.0` (`node:test`), `esbuild` `^0.25.0`, Electron `^35`.

```text
src/data/*         → Catálogos estáticos puros (solo importan tipos de src/core/types.ts u otros src/data/*)
                     campaignActs, campaignWorldLore, factionCatalog, factionContracts, rpgCore, runes,
                     doctrines, weapons, relics, bosses, encounters, classes, skills, balance, biomes, equipment
   ▲
src/core/*         → Simulación determinista headless (SeededRng, cero DOM)
   ├── GameController.ts → controller/{controllerActions, controllerHubActions, controllerRpgActions,
   │                                   controllerLoop, controllerFeedback, controllerModals,
   │                                   controllerCoopHost, controllerCoopClient, controllerState}.ts
   ├── RunStateMachine.ts (title | hub | boss_intro | playing | paused | upgrade | gameover)
   ├── World.ts (fachada de simulación, sin inflar; estado de Hub/Campaña en WeakMap externos)
   ├── hub/{cityHubState, cityHubSimulation, trainingDummySim, cityHubSnapshot, hubInternalTypes}.ts
   ├── rpg/{campaignAndContracts, campaignMapGenerator, campaignSanitizer, contractTracker,
   │        blacksmithCrafting, buildSynergyMatrix, rpgPersistence, rpgCharacter, rpgClasses,
   │        rpgEquipment, rpgBuilds, rpgHudBuilder, tacticalEncounterDirector, rpgEncounterDirector,
   │        rpgItemization}.ts
   ├── combat/combatCaps.ts (soft-caps, techo 14% jefe, economía punitiva de 6 HP)
   └── net/{snapshotSerializer, snapshotApplier, netFxPipeline}.ts
   ▲
src/systems/*      → Sistemas a 60 Hz (Movement, Weapon, EnemyAI, Collision, Pet, Progression, Relic,
                     enemyAI/{stageEscalation, eliteActiveAffixes, antiStaticPressure, bossPatterns*},
                     rpg/{equipmentCombatHooks, runeAndDoctrineHooks, runeEffectExecutor})
   ▲
src/engine/*       → Infraestructura determinista/headless (GameLoop, SeededRng, EventBus, Camera, InputManager,
                     net/*, assets/{assetManifestTypes, assetManifestValidator, assetRegistry}.ts)
   ▲
src/renderer/*     → Capa pura de presentación desacoplada vía contrato IGameRenderer (rendererContract.ts)
                     ├── Selector ?renderer=canvas|pixi con fallback determinista a Canvas 2D
                     ├── CanvasRenderer.ts (implementación 2D HTML5 Canvas vigente)
                     ├── depth/{depth25DMetrics, biomeArchitectureBake, cityHubDepth25D, ySortedWorldLayer, ...}.ts
                     └── layers/{cityHubLayer, actorsLayer, arenaFloorLayer, enemiesLayer, lightingLayer, ...}.ts
   ▲
src/ui/*           → React HUD, Modales, Lobby y Móvil (jamás mutan simulación; toda acción pasa por GameController)
                     ├── ui/hub/{HubOverlayHud, HubStationModals, CampaignMapPanel, FactionContractsPanel}.tsx
                     ├── ui/rpg/{BlacksmithForgeModal, BlacksmithForgePanels, BuildSynergyPanel, ...}.tsx
                     └── ui/mobile/{mobileLayout.css, viewportLayout.ts, useMobileViewport.ts, TouchActionCluster.tsx}
```

### Comunicación por `EventBus`
`EventBus<GameEvents>` conecta simulación → audio/juice (`controllerFeedback.ts`), FX co-op (`netFxPipeline.ts`), runas/doctrinas (`runeAndDoctrineHooks.ts`) y el tracker de contratos de campaña (`bindCampaignCombatTracker` en `campaignAndContracts.ts` escuchando `enemyKilled`, `enemyHit`, `playerDamaged`, `roomCleared` estrictamente fuera del Hub).

---

## B. Ciclo de Vida Completo (Hub ↔ Expedición)

1. **Entrada al Hub**: Al pulsar **Iniciar Partida** en `TitleOverlay.tsx` (Solo) o al iniciar sala Co-op (`handleGameStarted` en `controllerCoopClient.ts`), `GameController.enterCityHub()` transiciona `RunStateMachine` a `'hub'`, inicializa `CityHubState` (adjuntado a `World` vía `WeakMap`) y posiciona a los 1–4 jugadores en la plaza central (`660, 445`). **Reto Diario** (`startDailyChallenge`) y `startNewRun()` / `new World(...)` conservan entrada directa a run para retrocompatibilidad.
2. **Navegación en Ciudad-Hub**: `runHubSquadSystems` → `updateCityHubSimulation` ejecuta movimiento ágil (`HUB_MOVE_SPEED_MULT = 1.28`), dash, colisiones contra muros/pilares/estaciones, proximidad `[E]` y combate en vivo sobre el **Maniquí de Pruebas** (`normal` / `armored` / `boss` 14% clamp) aplicando equipo, runas y Doctrinas de PR #28 sin gastar recursos ni otorgar oro/XP/contratos.
3. **Selección de Acto y Ruta**: En la **Mesa del Cartógrafo** (`CampaignMapPanel.tsx`), el jugador inspecciona los 5 Actos, elige estrategia de ruta y opcionalmente activa modificadores de Maestría (post-Acto V).
4. **Inicio de Expedición**: Al interactuar con el **Portal de Expedición** (inmediato en Solo; votación/listo en Co-op) o lanzar desde la Mesa, `launchExpeditionFromHub` limpia el estado transitorio del Hub, activa el contexto de campaña (`beginWorldCampaignExpedition`), fija el bioma/etapa del Acto y transiciona a `'playing'` / `'boss_intro'`.
5. **Progresión de Salas**: `worldSpawning.ts` y `stageEscalation.ts` aplican escalado hostil del Acto (HP moderado, tokens dinámicos de ataque, élites con afijos activos, jefe de cierre del Acto).
6. **Derrota o Victoria de Jefe**:
   - En **derrota** (`gameover`): `StatusModal` y `CoopEndModal` ofrecen retorno directo a la Ciudad-Hub (`returnToCityHub`), registrando la expedición en `expeditionLog` y conservando materiales, runas, progreso de contratos y reputación.
   - En **victoria de Jefe de Acto**: `campaignAndContracts.ts` marca el Acto completado (`recordCampaignActCompletion`), desbloquea secuencialmente el siguiente Acto, encola la Encrucijada (`pendingCrossroadsActId`), evoluciona la Ciudad-Hub y retorna al Hub.

---

## C. Campaña Multi-Acto (5 Actos Extensibles)

Definida declarativamente en `src/data/campaignActs.ts` y `src/data/campaignWorldLore.ts`:

| Orden | ID Estable | Nombre | Bioma | Guardián | Jefe de Cierre | Encrucijada |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| I | `act_1_bastion` | Bastión Quebrado | `tech` | Capataz de Brecha | `iron_warden` (Centinela de Hierro) | `crossroads_act_1` |
| II | `act_2_crucible` | Crisol Profano | `lava` | Inquisidor del Horno | `sigil_oracle` (Oráculo Sigilista) | `crossroads_act_2` |
| III | `act_3_veil` | Ciudadela del Velo | `ice` | Centinela Refractario | `glass_monarch` (Monarca de Cristal) | `crossroads_act_3` |
| IV | `act_4_ashes` | Territorio de las Cenizas | `toxic` | Mariscal de Ceniza | `ash_seraph` (Serafín de Ceniza) | `crossroads_act_4` |
| V | `act_5_throne` | El Trono del Fin | `void` | Pretoriano del Abismo | `abyss_architect` (Arquitecto del Abismo) | `crossroads_act_5` |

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

## F. Persistencia (`RpgProfileV4`, Sin Migración v5)

`RpgProfileV4` (`src/data/rpgCore.ts`) se extiende únicamente con campos opcionales JSON-serializables (costuras listas para Save & Resume):

- **Persistentes entre expediciones**: `campaignState`, `activeContracts`, `factionRanks`, `hubUnlocks`, `campaignDecisions`, `equippedGear`, `gearInventory`, `craftMaterials`, `runeInventory`, `unlockedForgeRecipes`, `level`, `attributes`, `factions`, `masteries`, `unlockedSkills`.
- **Exclusivos de una run**: `world.enemies`, `world.pickups`, `world.shards`, `world.curses`, `world.route`, `world.appliedUpgrades`, `player.relics`, `WorldCampaignRunContext` (transitorio en `WeakMap`).
- **Saneamiento estricto**: `sanitizeCampaignProfileExtensions` (invocado desde `migrateProfileV3ToV4` y `sanitizeRpgProfile` en `rpgPersistence.ts`) sanea JSON corrupto, `NaN`, contratos duplicados o excedentes (`> 2`), Actos inválidos y reputaciones fuera de `[-100, 100]`.

---

## G. Cooperativo (1–4 Jugadores)

- **Entrada y Hub compartido**: `handleGameStarted` (`controllerCoopClient.ts`) coloca a host y clientes en `phase: 'hub'`. El host corre `runHubSquadSystems` para todos los slots y envía `hub_enter` / `run_start`.
- **Sincronización compacta**: `NetWorldSnapshot.hubState` (`NetHubSnapshot`) viaja cuantizado vía `encodeHubStateWire` / `decodeHubStateWire` en `src/engine/net/netTacticalCodec.ts` (`CompactWireSnapshot.hs`), manteniendo `netSnapshotCodec.ts` mínimo.
- **Votación de Portal**: los clientes envían `{ type: 'hub_portal_ready' }` y `{ type: 'hub_interact' }`; el host gestiona `portal.readySlots` y la cuenta atrás de lanzamiento grupal.

---

## H. Extensibilidad (Añadir Contenido Sin Reescribir el Motor)

- **Nuevo Acto (Acto VI+)**: añadir una entrada `CampaignActDef` a `CAMPAIGN_ACTS` (o pasarla a `resolveCampaignActs(extraActs)`) con `id`, `order`, `prerequisiteActId`, `bossId` y `crossroadsId`. `isCampaignActUnlocked`, `recordCampaignActCompletion` y `generateCampaignActMap` operan sobre el catálogo dinámicamente.
- **Nueva Facción / Contrato**: añadir entrada en `HUB_FACTIONS` / `TACTICAL_CONTRACTS` (`src/data/factionContracts.ts`).
- **Nuevo Jefe / Nodo de Mapa / NPC**: registrar en `src/data/bosses*.ts`, `CAMPAIGN_NODE_META` (`src/data/campaignActs.ts`) o `HUB_NPCS` (`src/data/campaignWorldLore.ts`).

---

## I. Contrato de Renderizado (`IGameRenderer`) y Manifiesto de Assets (`public/assets/`)

Para permitir el trasplante progresivo a **PixiJS v8 (WebGL)** y arte Hi-Bit real (spritesheets, tilesets y mapas LDtk) sin alterar la simulación determinista ni la UI React:

1. **Contrato agnóstico `IGameRenderer` (`src/renderer/rendererContract.ts`)**:
   - Define ciclo de vida unificado: `mount(canvas)`, `resize(width?, height?)`, `render(world, camera, pointer, phase, alpha, realDt)`, `getViewportMetrics()`, `clearRoomCaches()` y `dispose()`.
   - `GameController`, `controllerState.ts`, `controllerLoop.ts`, `controllerActions.ts` y `App.tsx` operan exclusivamente contra `IGameRenderer` y la factory `createGameRenderer(...)`.
   - **Selector de backend (`?renderer=canvas|pixi`)**: `parseRendererBackend()` sanea cualquier valor inválido a `'canvas'`. Si se solicita `pixi` antes de registrar el backend WebGL (PR #34) o si WebGL no está disponible/falla al iniciar, `createGameRenderer()` degrada limpiamente a `CanvasRenderer` registrando el `fallbackReason` sin crashear.
2. **Sistema de Manifiesto y Registro de Assets (`src/engine/assets/`)**:
   - `assetManifestTypes.ts`: contrato v1 (`AssetManifest`) con `tileSizePx: 16 | 32`, `spritesheets` (estados `idle|run|dash|attack|parry|windup|hurt|death`, `pivotY` normalizado en `[0, 1]` para alineación 2.5D con `footY`, `normalMap` opcional, `placeholder`), `tilesets` por bioma/hub y `ldtkMaps` opcionales.
   - `assetManifestValidator.ts`: validador/saneador puro (Node/browser-safe, cero DOM, cero RNG) que valida dimensiones, `frameCount > 0`, `fps` válidos, `pivotY ∈ [0, 1]`, bloquea path traversal (`..`, URLs externas, rutas absolutas, secuencias codificadas) y resuelve clips/frames de forma determinista con fallbacks seguros.
   - `assetRegistry.ts`: registro asíncrono headless-safe (`loadManifest`, `loadManifestFromData`, `preloadTextures`, `resolveSpriteFrame`) con estados `idle | loading | ready | fallback` que omite precarga de entradas `placeholder: true` y jamás muta `SeededRng`.
3. **Zona oficial de arte y mapas (`public/assets/`)**:
   - `public/assets/` queda **explícitamente habilitada** como carpeta oficial para el manifiesto (`public/assets/manifest.json`), spritesheets, normal maps, tilesets y mapas LDtk, permitiendo intercambiar packs de arte de forma 100% data-driven.
   - Los archivos raíz de `public/` (`icon.svg`, `apple-touch-icon.png`, `pwa-192x192.png`, `pwa-512x512.png`, `pwa-maskable-512x512.png`) permanecen **estrictamente congelados** para preservar la configuración PWA/Service Worker.

---

## J. Restricciones Técnicas y Suite de Verificación

- **Límite de líneas**: todos los módulos nuevos/modificados `< 500` líneas; monolitos protegidos (`World.ts` 470, `RelicSystem.ts` 499, `classActiveSkills.ts` 494, `bossPatterns*.ts`) con `net <= 0`; `App.tsx <= 468`.
- **Determinismo estricto**: cero `Math.random()` en `src/core/`, `src/systems/`, `src/entities/` y `src/engine/`; solo `SeededRng`.
- **Cero silenciamiento de tipos**: cero `as any`, `@ts-ignore` o `@ts-expect-error`.
- **Cero dependencias npm nuevas** en esta etapa y archivos raíz de PWA/iconos en `public/` intactos (`public/assets/` habilitada únicamente para arte y mapas validados por `manifest.json`).
- **Pipeline de verificación**: `npm run verify` (`tsc --noEmit`, suite completa incluyendo `src/engine/assetAndRendererContract.test.ts`, y `vite build`).
