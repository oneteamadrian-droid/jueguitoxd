# ARCHITECTURE.md — Contrato de Capas de *Atem: Echoes*

Mapa técnico conciso del repositorio (mantenido `< 12 KB` para lectura íntegra sin truncamiento). El código, los tests y el CI prevalecen siempre sobre este documento; usa búsqueda de símbolos para localizar archivos concretos dentro de cada capa.

## 1. Stack y Fronteras de Capas

- **Runtime y Build:** Node.js `>= 22.18` (`type: "module"`), TypeScript `^7.0` (`strict: true`), Vite `^8.3`, React `^19`, Tailwind CSS `^4.3`, `vite-plugin-pwa` `^2.0`, PixiJS `^8.23`, `tsx` (`node:test`).
- **Backend / LAN / Desktop:** Express `^4.21` + `ws` `^8.23` (`server.ts`, `serverMultiplayer.ts`, `serverReconnect.ts`, `serverRelay.ts`, `serverSanitizers.ts`, `serverSecurity.ts`) y empaquetado Electron (`electron/`).

```text
src/data/*      Catálogos y reglas estáticas puras (solo `import type`; cero runtime hacia systems/renderer/ui)
   ▲
src/core/*      Simulación determinista headless (cero DOM, cero Math.random):
                World + world/*, GameController + controller/* (17 módulos), RunStateMachine,
                combat/ (pipeline 4 capas + ProcExecutionContext), save/ (3 ranuras), hub/,
                narrative/ (storyFacts, narrativeMemory, sceneDirector), worldRegion/ (LDtk), rpg/, net/
   ▲
src/systems/*   Sistemas a 60 Hz (armas, reliquias, skills, IA/jefes, Levantados, Tregua, Marea,
                salas, Descenso, radio, Amarra). Jamás importan estado cliente UI/HUD (`screenClarity`, `src/ui/`).
   ▲
src/engine/*    Infraestructura determinista (GameLoop, SeededRng, RngStreamRegistry, EventBus, Camera,
                InputManager, GamepadAdapter, LocalPadInput, RemoteInput, MultiplayerClient, SpatialHashGrid, ObjectPool, net/, assets/,
                AudioEngine + engine/audio/*).
   ▲
src/audio/*     Presentación Web Audio API (mixBus, ambience, adaptiveMusicLayers, audioStateDirector de
                6 estados + tope 2 silencios/acto, bastionAudioSynth, combatFoleyAndSpatial). No-op en headless.
   ▲
src/renderer/*  Capa de presentación desacoplada tras `IGameRenderer` (`rendererContract.ts`):
                hybrid/ (default WebGL PixiJS v8 + iluminación diferida + post-FX), gpu/ (`?renderer=gpu`),
                CanvasRenderer.ts (opt-out `?renderer=canvas` y fallback automático), atlas/, figures/, depth/,
                regionArt/, layers/.
   ▲
src/ui/*        React HUD, modales, Hub, Lobby/LAN y táctil móvil. Nunca muta simulación; llama a GameController.
```

## 2. Invariantes del Núcleo de Simulación

- **PRNG particionado (`src/engine/rngStreams.ts`):** `RngStreamRegistry` separa `SeededRng` en 5 streams (`combat`, `ai`, `loot`, `props`, `vfx`) serializables; los VFX o la carga de assets jamás alteran secuencias de combate, IA o botín.
- **Estado vivo centralizado (`src/core/world/runStateStore.ts`):** `world.runtime` concentra el estado JSON-serializable de la salida (campaña, Hub, props tácticos, parry, procs, cuerpos que laten, escuadra, Tregua, Reyes, Yhara, moral Marea, salas de historia/acecho/duelo, Descenso).
- **Pipeline de daño en 4 capas (`src/core/combat/combatDamagePipeline.ts`):** Base → Aditiva (`PlayerStatCache`) → Multiplicativa/Skills → Crítico y techos (`<= 4.2x` soft-cap, `<= 3.25x` crit, `14%` clamp de jefe). `ProcExecutionContext` unifica presupuesto por tick, profundidad (`<= 1`) e ICDs.
- **Comunicación por `EventBus<GameEvents>`:** desacopla simulación de audio/juice (`controllerFeedback.ts`), FX co-op (`netFxPipeline.ts`), runas/doctrinas y contratos de campaña (bloqueados en modo Hub para evitar exploits en el Maniquí).

## 3. Ciclo de Vida, Campaña y Guardados

- **Fases (`RunStateMachine`):** `title` → `hub` (Amarra) ↔ `playing` / `boss_intro` / `upgrade` / `paused` / `gameover`.
- **Campaña conectada (5 Actos + 3 Interludios):** `act_1_bastion` (`bastionAct1`), `act_2_crucible` (`crucible_region_1` + El Descenso/Horno), `act_3_veil` (`voltaic_sanctum_2`), `act_4_ashes` (`cenizasAct4`), `act_5_throne` (`tronoAct5`), más Los Diques, Puerto Cal y Pozo Once. Tres rutas (`la_linea`, `la_orilla`, `el_umbral`) codificadas en la semilla de salida (`routeSeed.ts`).
- **Persistencia (`src/core/save/`):** 3 ranuras (`slot-1`..`slot-3`) envolviendo `RpgProfileV4`, `WorldSaveV2` (incluye `narrativeMemory` con hechos de historia, nombres y voces de radio) y `RunSuspendSaveV1` (solo solitario; bloqueado en co-op). Las preferencias de usuario viven globales fuera de ranura.
- **Reglas clave de combate/narrativa que todo sistema nuevo debe respetar:**
  - *Cuerpos que se levantan:* preguntar calma de sala con `isRoomPacified`, no `livingEnemyCount() === 0`; explosiones nuevas llaman a `cutCorpsesInBlast`.
  - *Ecos con nombre / Tregua:* daño continuo o puntería automática respeta `isEchoWavering` e `isTruceHeld`.
  - *Aliados de escuadra:* ataques enemigos recorren `hittableAllies` (`hitSquadAlly*`, `hitAlly`): Ilsa o Teo en el Acto 1 y los compañeros (`systems/companions.ts`) en los Actos 2 a 4; ataques de jefe marcan `fromBoss`.
  - *Lluvia del Acto 4 (`systems/corrosiveRain.ts`):* una sala nueva de Salinar declara sus techos en `data/corrosiveRain.ts` o no tiene lluvia.
  - *Hechos narrativos (`storyFacts.ts`):* solo se escriben en solitario o anfitrión, nunca desde un invitado co-op.

## 4. Cooperativo (1–4 Jugadores) y Servidor Local/LAN

- **Capacidad y protocolo:** `MAX_PLAYERS = 4` (`src/core/config.ts`), protocolo vigente `1.19` (`NET_PROTOCOL_VERSION` en `src/engine/net/netProtocol.ts` y `PROTOCOL_VERSION` en `serverMultiplayer.ts`).
- **Dos en el mismo PC:** un solo `World` con `netRole = 'solo'` y `multiplayerMode = 'local'`. J2 entra por `state.localInputs` (`LocalPadInput`), sin red. Lo que solo vale por red se pregunta con `isOnlineCoop`, y las reglas de la pareja (cámara, correa, puertas) están en `src/systems/localCoop.ts`.
- **Autoridad del anfitrión:** el host ejecuta la simulación de toda la escuadra y el Hub compartido, envía snapshots/deltas (`core/net/`, `engine/net/`) y reenvía radio/FX (`netFxPipeline.ts`). El cliente hace predicción local de movimiento, interpolación y solo presenta radio/escenas sin mutar su `narrativeMemory`.
- **Quién actúa:** lo que toca un jugador se resuelve en el anfitrión con ese jugador como `world.player` (`asPlayer`, `actorFeedback.ts`): `ctrl.audio` y `notify` llegan solo a su máquina; lo que es de todos pasa por `forSquad`. [E] recorre una sola lista para teclado, mando, táctil e invitados (`controller/interactions.ts`). Las ventanas de uno y las del grupo se declaran en `systems/decisionWindows.ts`.
- **Qué puede pedir un invitado:** tablas exhaustivas (`GUEST_RULES`, `STATION_USE`, `REGION_ACTS`, `WINDOW_BELONGS_TO`, `answeredBy` en las marcas de historia). Una acción, estación u objeto nuevo sin su fila no compila.
- **Campaña prestada:** el invitado lee la campaña del anfitrión (`core/net/hostCampaign.ts`) mientras dura la sala; su propia partida no se toca.
- **Lo que gana cada uno:** `earn(world, quien, …)` (`core/rpg/earnings.ts`) escribe en la partida del anfitrión o viaja a la del invitado. En combate se lee `profileOf(world, jugador)`, nunca `world.rpgProfile` para otro.
- **Sonidos y avisos:** todo evento del bus dice en `HOW_A_GUEST_HEARS` (`netFxPipeline.ts`) cómo le llega al invitado. Uno nuevo sin su fila no compila.
- **Cortes:** quien pierde la conexión pasa a `world.awayPlayers` hasta 45 s: no está en la sala ni se le espera, pero la pelea sigue contando con él.
- **Dificultad para varios:** `crowdFor` (`data/coopPresets.ts`) multiplica la gente de cada pelea; solo los jefes y mini-jefes tienen más vida.
- **Probar de a dos:** `src/core/coopRig/` monta dos partidas enteras, la del invitado en su propio hilo, con el servidor de salas real en medio.
- **Servidor LAN:** `server.ts` soporta arranque embebido (`127.0.0.1`) con conmutación dinámica a host LAN (`0.0.0.0`), priorizando interfaces físicas (Wi-Fi/Ethernet) sobre adaptadores virtuales en `getLocalLanAddresses`.

## 5. Renderizado (`IGameRenderer`) y Audio

- **Selector de backend (`rendererContract.ts`):** `?renderer=hybrid` (predeterminado: Canvas offscreen + iluminación diferida 2D, máscara de combate, emisión, abismo GPU y post-FX PixiJS v8), `?renderer=gpu` (`GpuWorld` + `GpuPen` compartiendo las mismas capas 2D) y `?renderer=canvas` (opt-out 2D y fallback automático ante errores WebGL reales). `?renderer=pixi` es alias legado de `hybrid`.
- **Atlas de actores (`src/renderer/atlas/`):** hornea color, normales por silueta, emisión y destello en caché LRU de `64 MB`; todos los actores no-jefe comparten `ACTOR_VISUAL_SCALE`.
- **Pantalla limpia (`screenClarity.ts`, solo cliente):** un texto a la vez (`claimScreenText`), una señal por ataque (`telegraphVisualCollector.ts` + `unifiedTelegraphLayer.ts`) y `PLAYER_THREAT_HEX` reservado exclusivamente a amenazas.
- **Audio:** `AudioEngine` (`src/engine/AudioEngine.ts`) coordina `AudioEngineCore` (buses, ducking, `AmbientBiomeBed` climático, `MusicSequencer` y catálogo SFX consolidado en `sfxWeapons`, `sfxCombatEnv`, `sfxWorldCues`, `sfxRadioComms`, `sfxBreaking`, `sfxTruce`, `sfxMareaBreath`) junto con `src/audio/` (`CommercialAudioDirector`, `AudioStateDirector` de 6 estados y `bastionAudioSynth`).

## 6. Puntos de Extensibilidad (Sin Reescribir el Motor)

- **Arma:** `src/data/weapons*.ts` + manejador en `src/systems/weapons/weaponDispatchRegistry.ts` (paga disparo vía `beginCommittedShot`).
- **Reliquia:** `src/data/relics*.ts` + hooks en `src/systems/relics/relicHookRegistry.ts`.
- **Skill `[Q]`:** `src/systems/skills/classes/classSkillRegistry.ts`.
- **Jefe:** `src/data/bosses*.ts` + patrones en `src/systems/enemyAI/bosses/bossPatternRegistry.ts`.
- **Acto / Facción / Contrato / NPC:** `src/data/campaignActs.ts`, `src/data/factionContracts.ts`, `src/data/hubNpcs.ts`.

## 7. Guardas Automáticas y Verificación

- **`npm run check:guards` (`scripts/check-guards.mjs`):**
  - Tamaño orientado a cohesión/cuota: aviso suave `> 500 L`, techo duro `750 L` en producción y `1000 L` en `src/data/` (`*.test.*` exentos).
  - Aviso suave de contexto `> 20 KB` en docs críticos de gobernanza/arquitectura (previo al límite de `24 KB`).
  - Tipado: `strict: true`, cero `as any` / `@ts-ignore` / `@ts-expect-error` en producción (`*.test.*` exentos).
  - Determinismo: cero `Math.random(` en producción dentro de `core/`, `systems/`, `entities/` y `engine/`.
  - Fronteras: `src/systems/` sin imports de `screenClarity` ni `src/ui/` (`simUiBoundaryGuard.mjs`); `src/data/` sin imports runtime de `systems/`, `renderer/` ni `ui/`.
- **Comandos clave:** `npm run typecheck`, `npm run check:guards`, `npx tsx --test <archivos>`, `npm run soak` (Bot Soak headless bajo demanda), `npm run verify` (suite completa + build) y `node scripts/audit-reachability.mjs` (heurística de código muerto).
- **Zonas protegidas:** iconos PWA en raíz de `public/` (`.agents/rules/frozen-zones.md`); assets del juego en `public/assets/`.
