# ARCHITECTURE.md — Solo un Roguelike Normal

Resumen técnico basado exclusivamente en el código real del repositorio (`solo-un-roguelike-normal` v1.0.0).

## 1. Stack Real y Scripts (`package.json`)

- **Runtime**: Node.js `>= 22.18` (`"type": "module"`), TypeScript `^7.0.2`.
- **Frontend**: React `^19.0.1`, Vite `^8.3.0`, Tailwind CSS `^4.3.3` (`@tailwindcss/vite`), `lucide-react`, `motion`, `vite-plugin-pwa` `^2.0.0`.
- **Backend / Realtime**: Express `^4.21.2`, `ws` `^8.23.1`, `@google/genai` `^3.6.1`, `dotenv`.
- **Build / Tests / Desktop**: `tsx` `^4.21.0` (tests con `node:test`), `esbuild` `^0.25.0` (bundle CJS del servidor), Electron `^35` + `electron-builder` `^25` en `electron/`.

| Script | Comando | Uso |
| :--- | :--- | :--- |
| `dev` | `tsx server.ts` | Servidor Express + WS + Vite middleware en modo desarrollo |
| `start` | `node server.ts` | Servidor en producción (requiere `dist/` compilado) |
| `build` | `vite build` | Compila cliente SPA + PWA en `dist/` |
| `preview` | `vite preview` | Previsualiza `dist/` estático |
| `typecheck` / `lint` | `tsc --noEmit` | Verificación estática de tipos |
| `test` | `tsx --test src/engine/engine.test.ts src/core/simulation.test.ts src/core/coop.test.ts src/core/polish.test.ts src/core/network.test.ts` | Ejecuta los 5 archivos de pruebas (47 tests) |
| `verify` | `npm run typecheck && npm run test && npm run build` | Pipeline local completo |
| `build:server` | `node scripts/bundle-server.mjs` | Empaqueta `server.ts` a `electron/server.cjs` con `esbuild` |
| `build:exe` | `npm run build && npm run build:server && node scripts/prepare-electron.mjs` | Prepara `electron/dist` y `electron/server.cjs` para Electron |

## 2. Flujo Real de Capas

```text
src/ui/* (React HUD, menús, modales, lobby, controles táctiles, voz)
   │  ├── src/ui/GameHud.tsx → src/ui/hud/{PlayerVitalsPanel,StageHeaderBar,InteractionPrompts,
   │  │                                    TelemetryAndControls,WeaponSlotsBar}.tsx
   │  suscripción a HudSnapshot / Profile / LobbyState + callbacks de acciones
   ▼
src/core/GameController.ts (orquestador central y fachada pública: GameLoop, FSM, audio, input, co-op)
   │       └── src/core/controller/{controllerState,controllerActions,controllerFeedback,
   │                                  controllerLoop,controllerModals,controllerCoopHost,
   │                                  controllerCoopClient}.ts
   ├──▶ src/core/World.ts (estado de sala, jugadores, enemigos, pools y fachada de simulación)
   │       ├── src/core/world/{worldGeometry,worldPersistence,worldSquad,worldRoomLifecycle,
   │       │                   worldSpawning,worldInteractions,worldUpgrades,worldVfx,
   │       │                   worldCombat,worldHudSnapshot}.ts
   │       ├── src/core/{RoomGenerator,upgrades,character,config,types,challenge,profile,netSnapshot}.ts
   │       │   ├── src/core/room/{roomGeometry,roomConnectivity,bonusSanctuary,combatRoomBuilder,fixedRoomLayouts}.ts
   │       │   ├── src/core/net/{snapshotSerializer,snapshotApplier,netFxPipeline}.ts
   │       │   └── src/data/{weapons,biomes,aesthetics,pets,coopPresets,upgradesCatalog,roomTemplates,feel,relics,bosses,encounters}.ts
   │       └── src/entities/{Player,Enemy,Projectile,Pickup}.ts
   ├──▶ src/systems/{Movement,Weapon,EnemyAI,Collision,Pet,Progression,Relic}System.ts (simulación a 60 Hz)
   │       ├── src/systems/enemyAI/{enemyAITactics,enemySkirmisherAI,enemyRangedAI,enemyBossAI,bossPatterns,bossPatternsLate}.ts
   │       └── src/systems/weapons/{weaponBallistics,weaponFiring,weaponMeleeAndAbility}.ts
   ├──▶ src/engine/{GameLoop,InputManager,GamepadAdapter,RemoteInput,Camera,EventBus,AudioEngine,
   │                ObjectPool,SpatialHashGrid,SeededRng,MultiplayerClient,LiveVoiceClient}.ts
   │       └── src/engine/audio/{musicProfiles,audioUtils,musicSequencer,sfxWeapons,sfxCombatEnv}.ts
   ├──▶ src/renderer/{CanvasRenderer,CharacterSprite}.ts (renderizado 2D en HTML5 Canvas)
   │       └── src/renderer/layers/{arenaFloorLayer,arenaWallsLayer,sanctuaryStationsLayer,
   │                                npcStationsLayer,combatFieldLayer,combatFeedbackLayer,enemiesLayer,
   │                                enemySilhouettesLayer,actorsLayer,effectsOverlayLayer,drawUtils,
   │                                surfaceCache,sigilArt}.ts
   └──▶ server.ts (vía WebSocket /api/multiplayer y /api/live; HTTP /api/health, /api/network-info, /api/rooms)
```

- **Simulación autoritativa**: en solitario y en co-op (host), `hostFixedUpdate` (`src/core/controller/controllerLoop.ts`) ejecuta el paso fijo (`fixedDt`) llamando a `MovementSystem`, `WeaponSystem`, `EnemyAISystem`, `CollisionSystem`, `PetSystem`, `ProgressionSystem` y `world.updateVisualPools`.
- **Co-op LAN / Online (hasta 4 jugadores)**: el host corre la simulación real y emite snapshots cada 3 ticks (20 Hz) mediante `src/core/netSnapshot.ts` (`controllerCoopHost.ts`); los clientes remotos envían input cada 2 ticks (30 Hz) e interpolan en `clientFixedUpdate` (`controllerCoopClient.ts`).
- **Catálogos data-driven, Reliquias 2.0, Balance y Rutas**: `src/data/` concentra `balance.ts` (curvas de jefes 2.8×–4.2×, techo 14%/golpe, soft-cap de daño y economía progresiva), `relics.ts` (144 reliquias, anclas, 18 sinergias 2/4/6 en `RelicSystem.ts` + `relicExpandedHooks.ts`), `weaponUpgrades.ts` (3 rutas×6 armas incl. `stinger`), `narrativeEvents.ts`, `bosses.ts` y `encounters.ts`; `src/core/world/{balanceScaling,runMap,worldEvents}.ts` y `src/core/codex.ts` gobiernan bifurcaciones tras Jefe #2/#4, salas secretas y Códice persistente.
- **Dirección artística Cel-Shaded Cyberpunk o Y2K Industrial Comic-Book, evitar apariencia tipica de IA, enemigos articulados e iluminación 2D 60 FPS**: `enemyArticulatedLayer.ts` + `enemyArticulatedSpecials.ts` renderizan los 9 enemigos normales (`feinter`..`sniper` + `censor`/`lancer`) con múltiples planos y formas , tinta `#060609` y equipo Élite físico; `arenaPropsLayer.ts`, `lightingLayer.ts` (sprites radiales cacheados) y `heroTransformLayer.ts` añaden profundidad 3/4, props deterministas e iluminación 2D, Prohibido el uso de `fillStyle` planos uniformes en piezas principales, proyeca particulas-efectos.halos de luz sobre el suelo  y emisores de partículas de vapor/chispas sin comprometer el presupuesto de frame de **60 FPS**..
- **Escala, cámara cercana, HUD `[TAB]` y ritmo largo (Fase 4.2)**: `src/core/room/roomShapes.ts` genera salas amplias no cuadradas (`1360×880`–`1680×1040`: L, T, Cruz, Galería, Octógono) con `roomAtmosphere.ts` (iluminación variada por bioma) y `organicVfxLayer.ts` (nubes de gas, escarcha cristalina, brasas); `Camera` (~`1.28×`–`1.35×` + lookahead/clamping) y `offscreenIndicatorsLayer.ts` aseguran legibilidad, `BuildInspectorDrawer.tsx` (`[TAB]`) despeja el HUD, y las etapas de 5 salas calibran el oro con Forja Profunda, Reliquia Sellada y Purga de Maldiciones.
- **Arsenal de 32 armas, 5 rarezas y mecánicas exóticas (Fase 4.3)**: `src/data/{weapons,weaponCatalogExtra,weaponCatalogMelee,weaponUpgrades}.ts` definen 32 armas (6 base, 10 núcleo, 8 gachapón, 8 cuerpo a cuerpo) con 5 rarezas y 3 rutas de forja c/u; `src/systems/weapons/{weaponChargeAndBeam,weaponExoticMechanics,weaponPrimaryMelee,exoticProjectileCollision}.ts` conectan carga, láser continuo, bumerán, mortero, gravedad, torretas (máx. 2/jugador) y sangre con `RelicSystem`, renderizados en `weaponSprites.ts` + `exoticProjectilesLayer.ts` y sonorizados en `sfxWeaponsExotic.ts`.
- **Expediciones ramificadas, salas secretas y capa RPG integrada y persistente (Fase 4.4)**: `src/core/rpg/{rpgCharacter,rpgPersistence,rpgBuilds,rpgItemization,rpgEncounterDirector,rpgHudBuilder}.ts` y `src/data/{rpgCore,rpgMasteries,rpgItemization,rpgEncounters}.ts` implementan perfil v2 migrable (nivel/XP, 5 atributos con soft-cap, 3 facciones, 6 maestrías, especializaciones emergentes, 14 afijos, 6 sets, 7 afijos élite extendidos y variantes de jefe); `src/core/world/{runMap,runDoors,routeRoomSetup,secretRooms}.ts`, `doorsAndSecretsLayer.ts` y `src/ui/rpg/*` gestionan grafos de 5–7 salas, puertas BFS, votación co-op 8s, salas secretas explosivas, 8 eventos con pruebas de atributo y pestañas `[TAB]`/`[M]`.
- **Clases jugables, Árbol de Habilidades y 11 Jefes (Fase 4.5)**: `src/data/{classes,skills,skillsCore,skillsExtra,bossesExtra}.ts` definen 5 clases (`iron_vanguard`, `sigil_acolyte`, `abyss_stalker`, `plague_alchemist`, `chrono_warden`), 15 especializaciones, 60 nodos y 6 jefes extra (11 totales, 3 fases); `src/core/rpg/rpgClasses.ts` (perfil v3 migrable + respec 100%), `src/systems/skills/{classActiveSkills,classSkillRuntime,skillCombatHooks}.ts`, `bossPatternsExtra.ts`, `classSkillsLayer.ts` y `src/ui/rpg/{ClassSelectorPanel,SkillTreeTab}.tsx` ejecutan `[Q]`, keystones, reacciones, co-op y UI `[TAB]` respetando los soft-caps de `balance.ts`.

## 3. Puntos de Entrada

- **Cliente web**:
  1. `index.html` monta `<div id="root">` y carga `/src/main.tsx`.
  2. `src/main.tsx` registra el Service Worker PWA (`virtual:pwa-register`) y renderiza `<App />`.
  3. `src/App.tsx` crea la instancia de `GameController(canvas, seedParam)`, enlaza suscripciones reactivas (`HudSnapshot`, `Profile`, `MultiplayerLobbyState`, `MpNotice`) y compone los overlays de `src/ui/*`.
- **Servidor (`server.ts`)**:
  - `startServer()` inicia Express + `http.createServer` en `0.0.0.0:${PORT || 3000}`.
  - Endpoints HTTP: `GET /api/health`, `GET /api/network-info`, `GET /api/rooms`.
  - Upgrades WebSocket: `/api/multiplayer` (salas co-op hasta 6 jugadores, máx. 64 salas, relay host/clientes) y `/api/live` (proxy de voz en tiempo real con Gemini Live API "ORION" si `GEMINI_API_KEY` está configurada).
  - En dev (`NODE_ENV !== 'production'`) monta Vite en `middlewareMode`; en prod sirve `dist/` (o `GAME_DIST_DIR`) como SPA.
- **Desktop Windows (`electron/main.cjs`)**: arranca `electron/server.cjs` embebido (`EMBEDDED_SERVER=1`) o un servidor HTTP estático de respaldo y abre `BrowserWindow`.

## 4. Suite de Tests Existente (91 tests, `node:test` vía `tsx --test`)

1. **`src/engine/engine.test.ts`** (9 tests): paso fijo y alpha de interpolación en `GameLoop`, clamp de deltas/substeps, pausa por hitstop, determinismo de `SeededRng`, límite de recursión en `EventBus`, reutilización sin crecimiento en `ObjectPool`, consultas en `SpatialHashGrid`, mezcla de entrada táctil en `InputManager` y round-trip de URLs de reto (`challenge.ts`).
2. **`src/core/simulation.test.ts`** (14 tests): generación determinista BFS de salas y jefes cada 3 etapas (`RoomGenerator`), economía de maná y arma inicial, espada cuerpo a cuerpo (daño, desvío de proyectiles, recuperación de maná), sinergias mecánicas y reacciones elementales, economía/gashapon/obelisco de 3 oleadas, escopeta/plasma/habilidad activa/cajas, perks de etapa y pactos malditos, mascota en etapa 2, estética dinámica y FSM de intro de jefe, personalización de personaje, santuarios bonus, NPCs (Herrero/Curandero) con tope de 2 armas y efectos/audio atmosféricos.
3. **`src/core/coop.test.ts`** (11 tests): escalado de dificultad 1–6 jugadores, spawn de escuadrón de 6 héroes, compatibilidad del modo solitario, estabilidad de simulación de 25s con 6 jugadores, targeting al jugador vivo más cercano, derribo/reanimación y derrota total, reincorporación al cambiar de sala, serialización/reconstrucción de `netSnapshot`, privacidad de modales por dueño de slot, latching de `RemoteInput` y parsing en `parseServerAddress`.
4. **`src/core/polish.test.ts`** (5 tests): semilla diaria determinista (`dailySeed`), resiliencia de `profile.ts` ante almacenamiento corrupto, acumulación de estadísticas/récords con límite de 30 entradas diarias, y mapeo de sticks/gatillos/deadzone/apuntado en `GamepadAdapter`.
5. **`src/core/network.test.ts`** (8 tests): topes de ráfagas en `capFxEvents`, replay completo de los 14 FX en `applyNetFx`, grabación/tope de 120/desuscripción en `bindHostFxCollector`, interpolación vs. snap > 260 px, liberación al pool y purga de `tracked`, sincronización de `sanctuaryState`/hazards/pickups/zonas/morteros/mascota y estado privado por slot (`buildPrivateState`/`applyPrivateState`).
6. **`src/core/relics.test.ts`** (6 tests): catálogo de 16 reliquias y 6 sinergias por etiquetas (`src/data/relics.ts`), reglas de combate (`src/systems/RelicSystem.ts`), activación automática de `TAG_SYNERGIES`, control de azar (3 ofertas únicas, exclusión `maxStacks`, saltar por oro, gancho de Sala 1) y estrés anti-bucles de 40 impactos/bajas.
7. **`src/core/bosses.test.ts`** (5 tests): catálogo de 11 jefes (5 principales por bioma + 6 de Fase 4.5), máquina de 3 fases (invulnerabilidad y golpe masivo 100%→20%), simulación estable de arquetipos, 4 afijos de élite y mutadores de sala.
8. **`src/core/balance.test.ts`** (7 tests): escalado HP de jefes (2.8×–4.2×+) y techo 14%/golpe, economía/inflación progresiva, soft-cap de daño, props/iluminación deterministas sin mutar `SeededRng`, presión anti-camping + `censor`/`lancer`, supercombinación de `stinger`, Reliquias 2.0, bifurcaciones de bioma, salas secretas, eventos narrativos y Códice.
9. **`src/core/pacingAndRooms.test.ts`** (3 tests): 100 semillas de salas grandes no cuadradas (L, T, Cruz, Galería, Jefe) verificadas por BFS sin spawns atrapados, cámara cercana con zoom/lookahead/clamping e indicadores fuera de pantalla, etapas de 5 salas sin draft gratuito en Sala 1, economía Etapa 1 calibrada (~55–85 AU) y los 3 sumideros de oro (Forja Profunda, Reliquia Sellada, Purga).
10. **`src/core/weapons.test.ts`** (6 tests): integridad del catálogo de 32 armas/5 rarezas/8 mecánicas/3 rutas de forja, drops deterministas ponderados por etapa sin duplicar equipadas, smoke test headless de las 32 armas sin `NaN`, mecánicas exóticas (carga, bumerán, combo+parry, gravedad, láser, tope de 2 torretas), sinergias Arma×Reliquia (`relicGen <= 1`, `balance.ts` soft cap y techo 14% de jefe) y sanidad de DPS por rareza.
11. **`src/core/rpgAndRoutes.test.ts`** (8 tests): estrés de 1,000 semillas en `runMap.ts` + puertas BFS, bifurcaciones de bioma y votación co-op 8s, salas secretas explosivas/Pulso `[C]`, motor RPG persistente v1→v2→v3 + 5 atributos/3 facciones, 8 eventos con pruebas de atributo, maestrías/especializaciones/Pulso `[C]`, itemización/sets/purga/evolución y ecosistema élite/variantes de jefe.
12. **`src/core/skillsAndClasses.test.ts`** (6 tests): integridad del catálogo de 5 clases/15 ramas/60 nodos, migración v1→v2→v3 con puntos retroactivos y saneamiento corrupto, reglas del árbol y respec 100%, simulación headless de `[Q]`/`active_mod`/soft-caps/techo 14%, determinismo/co-op/snapshot y estabilidad 3 fases de los 6 nuevos jefes.

## 5. CI/CD y Despliegue Actual

- **`.github/workflows/ci.yml`**: corre en todo `push` y `pull_request` sobre Ubuntu + Node 22 (`npm ci`, `npm run typecheck`, `npm test`, `npm run build`, smoke test de `NODE_ENV=production PORT=3123 node server.ts` contra `/api/health`, y sube `dist/` como artefacto).
- **`.github/workflows/release.yml`**: corre en tags `v*` o `workflow_dispatch`; construye el `.exe` portable en `windows-latest` (`npm run build:exe` + `electron-builder`) y el `.zip` web en `ubuntu-latest`, adjuntándolos a GitHub Releases en tags.
- **`render.yaml` + `Dockerfile`**: despliegan el servicio web + WebSockets completo en Render.com (`runtime: docker`, `plan: free`, `healthCheckPath: /api/health`, `autoDeploy: true`, imagen `node:22-slim` ejecutando `node server.ts`).
- **`vite.config.ts`**: usa `base: './'` (rutas relativas) y `VitePWA` (`registerType: 'autoUpdate'`), compatible tanto con subrutas estáticas como con raíz de dominio o empaquetado Electron.
