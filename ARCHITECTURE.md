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
| `test` | `tsx --test src/engine/engine.test.ts src/core/simulation.test.ts ... src/core/serverSecurity.test.ts` | Ejecuta los 15 archivos de pruebas (110 tests) |
| `verify` | `npm run typecheck && npm run test && npm run build` | Pipeline local completo |
| `build:server` | `node scripts/bundle-server.mjs` | Empaqueta `server.ts` a `electron/server.cjs` con `esbuild` |
| `build:exe` | `npm run build && npm run build:server && node scripts/prepare-electron.mjs` | Prepara `electron/dist` y `electron/server.cjs` para Electron |

## 2. Flujo Real de Capas

```text
src/ui/* (React HUD, menús, modales, lobby, controles táctiles, voz, pestañas RPG)
   │  ├── src/ui/GameHud.tsx → src/ui/hud/{PlayerVitalsPanel,StageHeaderBar,InteractionPrompts,
   │  │                                    TelemetryAndControls,WeaponSlotsBar}.tsx
   │  └── src/ui/rpg/{CharacterSheetTab,ClassSelectorPanel,NarrativeEventModal,RunRouteMapModal,SkillTreeTab}.tsx
   │  suscripción a HudSnapshot / Profile / LobbyState + callbacks de acciones
   ▼
src/core/GameController.ts (orquestador central y fachada pública: GameLoop, FSM, audio, input, co-op)
   │       └── src/core/controller/{controllerState,controllerActions,controllerRpgActions,controllerFeedback,
   │                                  controllerLoop,controllerModals,controllerCoopHost,controllerCoopClient}.ts
   ├──▶ src/core/World.ts (estado de sala, jugadores, enemigos, pools y fachada de simulación)
   │       ├── src/core/world/{worldGeometry,worldPersistence,worldSquad,worldRoomLifecycle,worldSpawning,
   │       │                   worldInteractions,worldUpgrades,worldVfx,worldCombat,worldEnemyDeath,
   │       │                   worldHudSnapshot,balanceScaling,runMap,runDoors,routeRoomSetup,secretRooms,worldEvents}.ts
   │       ├── src/core/rpg/{rpgCharacter,rpgPersistence,rpgBuilds,rpgClasses,rpgItemization,rpgEncounterDirector,rpgHudBuilder}.ts
   │       ├── src/core/{RoomGenerator,upgrades,character,config,types,entityTypes,hudTypes,roomTypes,challenge,profile,codex,netSnapshot}.ts
   │       │   ├── src/core/room/{roomGeometry,roomConnectivity,bonusSanctuary,combatRoomBuilder,fixedRoomLayouts,roomAtmosphere,roomShapes}.ts
   │       │   ├── src/core/net/{snapshotSerializer,snapshotApplier,netFxPipeline}.ts
   │       │   └── src/data/{weapons,weaponCatalogExtra,weaponCatalogMelee,weaponUpgrades,balance,biomes,aesthetics,pets,
   │       │                   coopPresets,upgradesCatalog,roomTemplates,feel,relics,bosses,bossesExtra,encounters,
   │       │                   narrativeEvents,classes,skills,skillsCore,skillsExtra,rpgCore,rpgMasteries,rpgItemization,rpgEncounters}.ts
   │       └── src/entities/{Player,Enemy,Projectile,Pickup}.ts
   ├──▶ src/systems/{Movement,Weapon,EnemyAI,Collision,Pet,Progression,Relic}System.ts (simulación determinista a 60 Hz)
   │       ├── src/systems/enemyAI/{enemyAITactics,enemySkirmisherAI,enemyRangedAI,enemySpecialistAI,enemyBossAI,bossPatterns,bossPatternsLate,bossPatternsExtra}.ts
   │       ├── src/systems/weapons/{weaponBallistics,weaponFiring,weaponMeleeAndAbility,weaponChargeAndBeam,weaponExoticMechanics,weaponPrimaryMelee,exoticProjectileCollision}.ts
   │       └── src/systems/skills/{classActiveSkills,classSkillRuntime,skillCombatHooks}.ts
   ├──▶ src/engine/{GameLoop,InputManager,GamepadAdapter,RemoteInput,Camera,EventBus,AudioEngine,
   │                ObjectPool,SpatialHashGrid,SeededRng,MultiplayerClient,LiveVoiceClient}.ts
   │       └── src/engine/audio/{musicProfiles,audioUtils,musicSequencer,sfxWeapons,sfxWeaponsExotic,sfxCombatEnv}.ts
   ├──▶ src/renderer/{CanvasRenderer,CharacterSprite,weaponSprites}.ts (renderizado 2D en HTML5 Canvas)
   │       └── src/renderer/layers/{arenaFloorLayer,arenaWallsLayer,arenaPropsLayer,lightingLayer,sanctuaryStationsLayer,
   │                                npcStationsLayer,doorsAndSecretsLayer,combatFieldLayer,combatFeedbackLayer,enemiesLayer,
   │                                enemySilhouettesLayer,enemyArticulatedLayer,enemyArticulatedSpecials,exoticProjectilesLayer,
   │                                organicVfxLayer,classSkillsLayer,heroTransformLayer,actorsLayer,effectsOverlayLayer,
   │                                offscreenIndicatorsLayer,drawUtils,surfaceCache,sigilArt}.ts
   └──▶ server.ts → {serverSecurity,serverSanitizers,serverMultiplayer,serverLive}.ts (WS /api/multiplayer y /api/live; HTTP /api/*)
```

- **Simulación autoritativa y determinista**: en solitario y co-op (`host`), `hostFixedUpdate` (`src/core/controller/controllerLoop.ts`) ejecuta el paso fijo (`fixedDt`) llamando a `MovementSystem`, `WeaponSystem`, `EnemyAISystem`, `CollisionSystem`, `PetSystem`, `ProgressionSystem`, `RelicSystem`, `updateClassSkillRuntime` y `world.updateVisualPools`; el combate usa `world.rng` (`SeededRng`) y `worldVfx` mantiene el RNG visual aislado.
- **Co-op LAN / Online (hasta 6 jugadores)**: el host corre la simulación real y emite snapshots cada 3 ticks (20 Hz) mediante `src/core/netSnapshot.ts` (`controllerCoopHost.ts`); los clientes remotos envían input cada 2 ticks (30 Hz) e interpolan en `clientFixedUpdate` (`controllerCoopClient.ts`).
- **Catálogos data-driven, Balance y Anti-estancamiento**: `src/data/` concentra `balance.ts` (curvas de jefes 2.8×–4.2×, techo 14%/golpe, soft-caps y economía), `relics.ts` (144 reliquias, anclas, 18 sinergias 2/4/6 en `RelicSystem.ts` + `relicExpandedHooks.ts`), arsenal de 32 armas con DPS monotónico por rareza (`Común < Inusual < Rara < Épica < Maldita`, incl. `turret_pod` en rango Épica), y `updateFeinterAI` incorpora temporizador determinista de cacería/enrage basado en `dt`.
- **Dirección artística Cel-Shaded Cyberpunk / Y2K Industrial Comic-Book**: `enemyArticulatedLayer.ts` + `enemyArticulatedSpecials.ts` renderizan los arquetipos con múltiples planos, tinta `#060609` y equipo Élite físico; `arenaPropsLayer.ts`, `lightingLayer.ts` y `heroTransformLayer.ts` añaden profundidad 3/4, iluminación 2D y partículas manteniendo **60 FPS**.
- **Escala, cámara cercana, HUD `[TAB]` y ritmo largo (Fase 4.2–4.5)**: salas amplias no cuadradas (`roomShapes.ts`), cámara cercana (`Camera`), `[TAB]` (`BuildInspectorDrawer.tsx`), rutas ramificadas/salas secretas (`runMap.ts`, `secretRooms.ts`), motor RPG v3 (`rpgPersistence.ts`, 5 atributos, 3 facciones, maestrías), 5 clases, 15 especializaciones, 60 nodos y 11 jefes de 3 fases.

## 3. Puntos de Entrada

- **Cliente web**: `index.html` → `src/main.tsx` (Service Worker PWA) → `src/App.tsx` (crea `GameController(canvas, seedParam)` y suscribe `HudSnapshot`, `Profile`, `MultiplayerLobbyState` y `MpNotice`).
- **Servidor (`server.ts` + módulos)**:
  - `createAppServer()` / `startServer()` inicia Express + `http.createServer` en `0.0.0.0:${PORT || 3000}` con endurecimiento de CORS/Origin, Trust Proxy, JSON guards y `FixedWindowRateLimiter` (`serverSecurity.ts`).
  - Endpoints HTTP: `GET /api/health`, `GET /api/network-info`, `GET /api/rooms`.
  - Upgrades WebSocket: `/api/multiplayer` (`serverMultiplayer.ts` + `serverSanitizers.ts`: hasta 6 jugadores/sala, máx. 64 salas, validación estricta de payloads y rate limits) y `/api/live` (`serverLive.ts`: proxy de voz Gemini Live API "ORION" si `GEMINI_API_KEY` está configurada).
  - En dev (`NODE_ENV !== 'production'`) monta Vite en `middlewareMode`; en prod sirve `dist/` (o `GAME_DIST_DIR`) como SPA.
- **Desktop Windows (`electron/main.cjs`)**: arranca `electron/server.cjs` embebido (`EMBEDDED_SERVER=1`) o servidor HTTP estático de respaldo y abre `BrowserWindow`.

## 4. Suite de Tests Existente (110 tests en 15 archivos, `node:test` vía `tsx --test`)

1. **`src/engine/engine.test.ts`** (9 tests): paso fijo y alpha en `GameLoop`, clamp de deltas/substeps, pausa por hitstop, determinismo de `SeededRng`, límite de recursión en `EventBus`, `ObjectPool`, `SpatialHashGrid`, entrada táctil en `InputManager` y URLs de reto (`challenge.ts`).
2. **`src/core/simulation.test.ts`** (14 tests): generación BFS de salas y jefes (`RoomGenerator`), maná y arma inicial, espada cuerpo a cuerpo, sinergias/reacciones elementales, economía/gashapon/obelisco, escopeta/plasma/habilidad activa/cajas, perks y pactos malditos, mascota en etapa 2, estética dinámica, personalización, santuarios, NPCs con tope de 2 armas y audio atmosférico.
3. **`src/core/coop.test.ts`** (12 tests): escalado 1–6 jugadores, escuadrón de 6 héroes, compatibilidad solo, estabilidad 25s co-op, targeting, derribo/reanimación, reincorporación, `netSnapshot`, privacidad de modales, `RemoteInput`, `parseServerAddress` y paso completo del host (`stepHost`).
4. **`src/core/determinism.test.ts`** (2 tests): combate headless bit-a-bit determinista (9 arquetipos, reliquias y `[Q]`) con divergencia por semilla, y aislamiento total de `SeededRng` ante VFX/audio cosmético.
5. **`src/core/combatAndSoftlock.test.ts`** (7 tests): quemadura letal sin atasco a 1 HP, guarda de reentrada contra doble kill/zombies, emboscada de santuario sin softlock, votación unánime co-op, round-trip de pausa en `RunStateMachine`, geometría segura en formas no cuadradas y temporizador determinista de enrage/cacería en `feinter`.
6. **`src/core/polish.test.ts`** (8 tests): semilla diaria (`dailySeed`), resiliencia ante almacenamiento corrupto (`profile.ts`), acumulación de récords diarios (tope 30) y mapeo/deadzone/apuntado en `GamepadAdapter`.
7. **`src/core/network.test.ts`** (8 tests): `capFxEvents`, replay de 14 FX en `applyNetFx`, `bindHostFxCollector`, interpolación/snap, liberación al pool, sincronización de `sanctuaryState`/hazards/pickups/zonas/morteros/mascota y `buildPrivateState`/`applyPrivateState`.
8. **`src/core/relics.test.ts`** (6 tests): catálogo de reliquias y sinergias por etiquetas, reglas en `RelicSystem.ts`, `TAG_SYNERGIES`, control de azar y estrés anti-bucles de 40 impactos/bajas.
9. **`src/core/bosses.test.ts`** (5 tests): catálogo de 11 jefes, máquina de 3 fases (invulnerabilidad y golpe masivo), simulación estable de arquetipos, afijos de élite y mutadores de sala.
10. **`src/core/balance.test.ts`** (7 tests): escalado HP de jefes (2.8×–4.2×+) y techo 14%/golpe, economía/inflación progresiva, soft-cap de daño, props/iluminación deterministas sin mutar `SeededRng`, presión anti-camping + `censor`/`lancer`, supercombinación de `stinger`, Reliquias 2.0, bifurcaciones, salas secretas, eventos y Códice.
11. **`src/core/pacingAndRooms.test.ts`** (3 tests): 100 semillas de salas no cuadradas verificadas por BFS, cámara cercana con zoom/lookahead/clamping e indicadores, etapas de 5 salas calibradas y 3 sumideros de oro.
12. **`src/core/weapons.test.ts`** (7 tests): catálogo de 32 armas/5 rarezas/8 mecánicas/3 rutas de forja, drops deterministas por etapa, smoke test headless, mecánicas exóticas (incl. tope de 2 torretas), sinergias Arma×Reliquia, sanidad de DPS y curva monotónica por rareza con piso Épica para `turret_pod`.
13. **`src/core/rpgAndRoutes.test.ts`** (8 tests): 1,000 semillas en `runMap.ts` + puertas BFS, bifurcaciones de bioma y votación co-op 8s, salas secretas, motor RPG persistente v1→v2→v3, 8 eventos con pruebas de atributo, maestrías/especializaciones/Pulso `[C]`, itemización/sets/evolución y ecosistema élite/variantes de jefe.
14. **`src/core/skillsAndClasses.test.ts`** (6 tests): 5 clases/15 ramas/60 nodos, migración v1→v2→v3 con puntos retroactivos, validación del árbol y respec 100%, simulación headless de `[Q]`/soft-caps/techo 14%, determinismo/co-op y estabilidad 3 fases de los 6 nuevos jefes.
15. **`src/core/serverSecurity.test.ts`** (8 tests): validación estricta de origen/CORS, rate limiters HTTP/WS, resolución de IP (`trustProxy`), sanitización de payloads y prevención de crash/DoS en `server.ts` y módulos auxiliares.

## 5. CI/CD y Despliegue Actual

- **`.github/workflows/ci.yml`**: corre en todo `push` y `pull_request` sobre Ubuntu + Node 22 (`npm ci`, `npm run typecheck`, `npm test`, `npm run build`, smoke test de `NODE_ENV=production PORT=3123 node server.ts` contra `/api/health`, y sube `dist/` como artefacto).
- **`.github/workflows/release.yml`**: corre en tags `v*` o `workflow_dispatch`; construye el `.exe` portable en `windows-latest` (`npm run build:exe` + `electron-builder`) y el `.zip` web en `ubuntu-latest`, adjuntándolos a GitHub Releases en tags.
- **`render.yaml` + `Dockerfile`**: despliegan el servicio web + WebSockets completo en Render.com (`runtime: docker`, `plan: free`, `healthCheckPath: /api/health`, `autoDeploy: true`, imagen `node:22-slim` ejecutando `node server.ts`).
- **`vite.config.ts`**: usa `base: './'` (rutas relativas) y `VitePWA` (`registerType: 'autoUpdate'`), compatible tanto con subrutas estáticas como con raíz de dominio o empaquetado Electron.
