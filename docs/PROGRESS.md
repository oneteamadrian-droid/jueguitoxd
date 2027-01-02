# Progress: Atem: Echoes

## Retomar aquí

- **Estado en `main`:** Actos 1 a 5 conectados, 3 interludios (Los Diques, Puerto Cal, Pozo Once), entregas de terror militar A–G, entregas 12a–12c (Tres/armas/oficios, jefes rompibles/heridas/remate, salas de ruta/máquinas/vida pequeña), Radio de Tres (#180), mapa `[M]` + Juez Voltaico (#181) y El Descenso + horno del Acto 2 (#182). Protocolo co-op vigente: `1.19`.
- **Frente activo (Plan de higienización y arquitectura en 5 fases):**
  1. **Fase 1 (PR #183, fusionado en `main`):** gobernanza agnóstica + disciplina de cuota (`AGENTS.md`, `SKILL.md`), reforma de `check-guards.mjs` (`500 L` aviso / `750 L` techo / `1000 L` en `src/data/`), retiro de `feature-manifest.json`, tests de invariantes, archivo de contratos históricos (`docs/archive/`) y limpieza segura de Git.
  2. **Fase 2 (PR #184, fusionado en `main`):** `src/core/controller/` consolidado de `28 → 17` módulos cohesivos y `src/core/world/` de `24 → 22` (`-13` microarchivos/puentes artificiales, `1069/1069` tests en verde).
  3. **Fase 3/4 (PR #185):** 12 microarchivos SFX de `src/engine/audio/` consolidados en 3 módulos cohesivos (`sfxWeapons`, `sfxCombatEnv`, `sfxWorldCues`) y carpeta muerta `src/renderer/pixi/` retirada; `AmbientBiomeBed` conservado intacto para no alterar el sonido climático.
  4. **Optimización de cuota, soak determinista y LAN (`chore/quota-soak-and-lan-polish`):** `ARCHITECTURE.md` compactado `< 8 KB` (vs `48 KB`), `frozen-zones.md` bajo `trigger: glob` (`public/**`), enlace `@AGENTS.md` en `CLAUDE.md`, guardia blanda `> 20 KB` en `check-guards.mjs`, comando bajo demanda `npm run soak` (200 semillas / 5 actos / round-trip de guardados) y prioridad de adaptadores LAN físicos sobre virtuales en `server.ts`.
  5. **Fase 4b (rendimiento GPU):** optimización real de `?renderer=gpu` en hordas grandes (`< 16,6 ms` en Radeon 780M) como entrega dedicada.
  6. **Fase 5:** podar eras legadas, código muerto (`audit-reachability.mjs`) y simplificar esquema de guardados.
- **Cooperativo de verdad para dos** ([contrato](archive/ENTREGA_COOPERATIVO.md), protocolo `1.12`), cerrado en dos PR:
  1. **Todo lo que se toca (#187):** cada acción lleva a quien la hace (`asPlayer` / `forSquad`), [E] es una sola lista y la historia la decide Tres.
  2. **Progreso, dificultad y reconexión:** lo que gana cada uno va a su partida (`core/rpg/earnings.ts`), cada uno pelea con sus números (`profileOf`), la mitad más de gente para dos (`crowdFor`), los avisos de ataque suenan también al invitado (`HOW_A_GUEST_HEARS`) y quien se corta tiene 45 s sin que nadie le espere ni le hiera (`awayPlayers`).
  - Falta jugarlo en dos equipos reales: red, mando y táctil del invitado, y si se siente igual de duro. Por internet necesita un servidor encendido: lo decide el dueño.
- **Compañeros y lluvia** ([contrato](archive/ENTREGA_COMPANEROS.md), protocolo `1.13`): Nadir, Anhel y Goran Leal pelean en los Actos 2 a 4 (`systems/companions.ts`) y la lluvia del Acto 4 quema al raso (`systems/corrosiveRain.ts`). Cada uno cuesta lo que da y una prueba compara las mismas salas con y sin ellos. Falta jugarlo: sonido de la lluvia, mando, táctil, gráfica del dueño y dos equipos reales.
- **El Depósito y la alianza** ([contrato](archive/ENTREGA_DEPOSITO.md), protocolo `1.15`): la línea de soldados a tu lado (`systems/lineSoldiers.ts`), la cola del horno (`systems/furnaceQueue.ts`), la deuda del Acto 3 (`systems/sahriDebt.ts`), la batalla de tres flancos y cuatro asaltos (`systems/depositoBattle.ts`) y la voz falsa de Kael (`systems/falseVoice.ts`). Una prueba compara la mejor línea y la peor con el asedio de antes. Falta jugarlo: sonido, mando, táctil, gráfica del dueño y dos equipos reales. No toca los finales.
- **Escenas montadas** ([contrato](archive/ENTREGA_ESCENAS.md), protocolo `1.16`): las grandes escenas de los Actos 2 a 4 se ven en la sala, con su cámara, su luz y su gente (`data/stages/`, `core/narrative/stagedScenes.ts`). Para añadir una: un dato en `data/stages/` y `stage` en su escena. Falta jugarlo: sonido, mando, táctil, gráfica del dueño y dos equipos reales.
- **Si caen, vuelven** ([contrato](archive/ENTREGA_ECOS.md), protocolo `1.18`): Nadir se puede perder en la torre del Depósito (`systems/towerBreak.ts`) y Anhel entre los nueve (`systems/anhelStand.ts`); perder a alguien pasa por `systems/companionFate.ts`. En otra salida vuelven como ecos con su propia pelea (`data/fallenEchoes.ts`, `systems/companionEchoes.ts`), y los cuatro ecos salen ya en los mapas de la campaña (`returnEchoToRoom`). El nombre de la placa se escribe en el vestuario. Falta jugarlo: sonido, mando, táctil, gráfica del dueño y dos equipos reales. Para el Acto 5: La Mesa no tiene silla para ellos dos.
- **Cinco finales y epílogo, 12d** ([contrato](archive/ENTREGA_4_FINALES.md), protocolo `1.19`): al caer Voss, La Mesa ofrece cosas que se tocan (`systems/story/endingBeats.ts`) y cada final se juega (`systems/endings/`, estado en `world.runtime.ending`, nunca se guarda a medias). Después, 28 láminas según lo que hiciste (`data/epilogue.ts`, `renderer/epilogue/`). Los textos están en `data/endings.ts`; quien descansa, en `core/narrative/peaceLedger.ts`. Falta jugarlo: duración y dificultad de la puerta, sonido, mando, táctil, gráfica del dueño y dos equipos reales.
- **Siguiente en contenido del juego (`docs/ROADMAP.md`):** 12e (Amarra, menú, interfaz, sonido y rendimiento) y 13 (pulido).
- **Pendiente de playtest del dueño:** sensaciones y balance real de las entregas A–G, 12a–12c, Radio de Tres, El Descenso, cooperativo en dos equipos y medición p95 de `?renderer=gpu` en Radeon 780M.
- **Reglas y flujo:** [AGENTS.md](../AGENTS.md).

*(Al cerrar un PR se reescribe esta sección de forma breve; los hitos cerrados pasan a la tabla de historial.)*

## Historial de hitos anteriores

| # | Milestone | Status | PR | Result |
|---|---|---|---|---|
| 1–5f | Fundaciones, Biblia visual/narrativa, Hybrid Renderer, Atlas y Hero | Done | #101–#111 | Canon, `canonText.test.ts`, atlas con normales, figuras pintadas, calidad adaptativa en Radeon 780M |
| E1–6 + C1–C3 | Pantalla limpia, GPU spike, peso/munición, Levantados, Tregua, Rangos Marea y salas | Done | #113–#141 | HUD limpio, tabla única de impacto, cuerpos que se levantan, tregua de 1 minuto, 7 tipos de sala, frontera sim-UI |
| 7–11 | Actos 1 a 5 conectados + Amarra viva + Co-op Acto 1 | Done | #150, #158–#160 | 5 actos LDtk conectados, 3 ranuras de campaña, 3 rutas, La Mesa dinámica, Voss y 100 % figuras pintadas |
| T (A–G) | Plan de terror militar: variabilidad, crudeza, materiales, infección, jefes, seguidor, 3 interludios | Done | #165, #168–#175 | 41+ salas con 4 formas, 4 fases de infección, 10 jefes recuperados + Marga Soler, Los Diques, Puerto Cal y Pozo Once |
| 12a | Tres, 32 armas con piezas, oficios y herramientas `[Q]` | Done | #177 | Ropa por capas, 9 piezas de arma, 5 herramientas persistentes en sala (`docs/archive/ENTREGA_1_TRES.md`) |
| 12b | Enemigos, 16 jefes rompibles, heridas y remate `[F]` | Done | #178 | 3 piezas rompibles por jefe, desangrado 18 s, 5 enemigos con regla propia (`docs/archive/ENTREGA_2_COMBATE.md`) |
| 12c | Salas de ruta, máquinas, rastros y vida pequeña | Done | #179 | Semilla con ruta, 12 salas de ruta, 5 máquinas de sala, señales en puertas (`docs/archive/ENTREGA_3_SALAS.md`) |
| Radio | La radio de Tres y mesa de escucha en Amarra | Done | #180 | Dial `[T]`, 15 voces, escenas de llegada y supervivientes en Amarra (`docs/archive/ENTREGA_RADIO.md`) |
| Fix | Mapa `[M]` del acto actual y Juez Voltaico | Done | #181 | Mapa conectado por acto y escudo del Juez drenado al perder plato |
| Descenso | El Descenso y consecuencias del horno del Acto 2 | Done | #182 | Pozo de 4 pisos + fogón, precio del horno en armas/muertos/Amarra, protocolo `1.10` (`docs/archive/ENTREGA_DESCENSO.md`) |
| Cooperativo | El segundo jugador juega de verdad | Done | #187 y siguiente | Amarra, actos, interludios y salas para los dos, progreso propio, dificultad para dos, reconexión de 45 s, protocolo `1.12` (`docs/archive/ENTREGA_COOPERATIVO.md`) |
| Compañeros | Compañeros en combate y lluvia corrosiva | Done | #189 | Nadir, Anhel y Leal con su precio, techos y lluvia en el Acto 4, protocolo `1.13` (`docs/archive/ENTREGA_COMPANEROS.md`) |
| Depósito | La cola, la deuda y la batalla del Depósito | Done | #190 y siguiente | Alianza con la Marea jugada en los Actos 2 y 3, batalla de tres flancos, voz falsa de Kael, protocolo `1.15` (`docs/archive/ENTREGA_DEPOSITO.md`) |
| Escenas | Las escenas de los Actos 2 a 4, montadas en la sala | Done | #192 y siguiente | 30 montajes, la confesión de Mara como modelo, la llamada compartida del kilómetro nueve, protocolo `1.16` (`docs/archive/ENTREGA_ESCENAS.md`) |
| Ecos | Si caen, vuelven: Nadir y Anhel se pueden perder y vuelven como ecos | Done | #194 y siguiente | La torre y los nueve, ecos con su propia pelea, los cuatro ecos en los mapas de la campaña, nombre en la placa, protocolo `1.18` (`docs/archive/ENTREGA_ECOS.md`) |
| 12d | Cinco finales jugables y epílogo pintado | Done | siguiente a #195 | Cinco finales, 28 láminas, cuenta de los Nombres en paz y recuerdos en Amarra, protocolo `1.19` (`docs/archive/ENTREGA_4_FINALES.md`) |

## Notas técnicas vigentes

- **Hardware verificado (Radeon 780M):** `hybrid` verificado sin errores WebGL ni asignaciones por frame (`12,40 MB/frame` a 1080p High). `?renderer=gpu` mejora salas normales (`12–14,1 ms`) pero en horda de 35 enemigos sigue en `19,8 ms` (`p95 22,8 ms`), pendiente de consolidación en Fase 4.
- **Cómo añadir una figura pintada (`src/renderer/figures/`):** usar `figureKit.ts` / `figureParts.ts` / `noiseKit.ts` con pies en `y = 0`, registrar en `noiseRoster.ts`, incluir todo estado visual en `look`/`lookKey` sin leer relojes externos, mantener `getActorAtlasStats().clipped === 0` y revisar en `?lineup=act1`.
