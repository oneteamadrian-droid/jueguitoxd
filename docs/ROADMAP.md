# Roadmap: Atem: Echoes

Orden de construcción. El diseño está en [docs/design](design/); el estado, en [PROGRESS](PROGRESS.md); la forma de trabajo, en la [skill](../.agents/skills/atem-echoes/SKILL.md). Cada entrega deja el juego jugable y mejor que antes.

## Entregas

| # | Qué notará quien juega | Contenido | Terminada cuando |
|---|---|---|---|
| 1 | **La pantalla deja de ser un popurrí** | HUD casi vacío con opción completa; una sola señal por peligro en el mundo; menú en la mesa de Mara; clase, equipo y personalización en el Hub | Hecha (#113): en combate no hay más de un texto a la vez, ni contadores de build, ni dos marcas para el mismo ataque |
| 2 | Nada, y es a propósito | Prueba medida de dibujar el mundo en GPU con PixiJS, en una sala | Hecha (#114, #115): [decisión y números](design/DIBUJO_GPU.md) |
| 2b | **El combate cargado va fluido** | El mundo se dibuja en la gráfica, en unos tres PR | Parcial (#116, #117); falta medir en la gráfica del dueño y hacerlo predeterminado. Terminada cuando el combate cargado completo baja de 16,6 ms en p95 en la gráfica del dueño, sin perder ninguna señal de peligro |
| 3 | **Todo pesa** | Tabla única de impacto; retroceso, entorno que se rompe y restos en el suelo; movimiento con peso; munición y MP; recarga con decisión; cámara y color del Acto 1 | Hecha (#118, #119): dos armas se distinguen sin sonido, munición contada en armas balísticas y tabla única de impacto |
| C1 | Menos fallos | Consolidación: duplicados, código muerto, avisos del dueño, documentos | Hecha (#120): `FEEL.hitstop` como fuente única, entradas muertas borradas, `HybridRenderer` y `GameController` divididos (`< 420` líneas) y documentos al día |
| 4 | **Los muertos se levantan** | Bandos en cada actor; cuerpos que se quedan; Levantados en zonas con la Grieta; aliados heridos y retirados | Hecha (#121, #122): un cuerpo sin cortar se levanta y uno cortado no; un aliado herido se cubre o se retira |
| 5 | **La tregua de un minuto** | La escena completa, con Reyes, Teru e Ithe, guion, arte, música, voces de radio y sus tres salidas | Hecha (#128–#133 y voces de radio): se juega de principio a fin, cada salida deja su hecho y las ocho voces de radio tienen carácter propio |
| 6 | **Los soldados enemigos son alguien** | Rangos de la Marea, respiración al unísono, duda y rendición; siete tipos de sala | Hecha (#135–#141 y salas de historia): una escuadra se descompone al caer quien marca el ritmo, y el Acto 1 alterna combates, luz variable, acecho, duelos y tres salas de historia sin enemigos |
| C2 | Menos fallos | Consolidación | Hecha (C2): 4 módulos de producción huérfanos eliminados, 6 cuellos de botella en zona roja divididos (`< 420` L), guarda permanente de frontera sim-UI en `check:guards` y documentos sincronizados |
| 7 | **El Acto 1 es un lugar y una historia** | Esqueleto fijo, tramos variables, frente, refugios; ranuras de campaña; Centinela; regreso a la mesa | Hecha (#150, #158, #159), pendiente de que el dueño la juegue |
| 8 a 11 | **Actos 2 a 5** | Un acto por bloque, con sus rutas | Hecha: los cinco actos conectados están en `main`, pendiente de que el dueño los juegue |
| T | **Una guerra que se pudre** | Plan de terror militar, entregas A a G de [DIRECCION](design/DIRECCION.md) | Hecha (#168 a #175), pendiente de que el dueño la juegue |
| 12a | **Tres se viste, su oficio deja huella y su arma recuerda** | [Contrato](archive/ENTREGA_1_TRES.md): ropa por capas, 32 armas con piezas, cinco herramientas que se quedan en la sala | Hecha (#177): ropa por capas, 32 armas con piezas y 5 herramientas de oficio |
| 12b | **Enemigos, jefes y combate** | [Contrato](archive/ENTREGA_2_COMBATE.md): jefes que se rompen por piezas, heridas que cambian cómo pelean, cinco enemigos con regla propia y remate | Hecha (#178): 16 jefes rompibles, heridas con desangrado, 5 enemigos propios y remate |
| 12c | **Salas** | [Contrato](archive/ENTREGA_3_SALAS.md): doce salas de ruta, cinco máquinas, puertas que avisan, cinco rastros, lo que deja la gente de cada ruta y vida pequeña en las salas que ya había | Hecha (#179): rutas en semilla, 12 salas de ruta, 5 máquinas, rastros y vida pequeña |
| — | **La radio de Tres** (aparte de la cadena) | [Contrato](archive/ENTREGA_RADIO.md): dial con [T], quince voces, quien no alcanzas vuelve sin aliento, mesa de escucha en Amarra | Hecha (#180): dial [T], 15 voces, llegadas y mesa de escucha |
| — | **El Descenso y el horno** (aparte de la cadena) | [Contrato](archive/ENTREGA_DESCENSO.md): cuatro pisos que solo se bajan, la sala donde Tres se sienta, y un horno que se paga en las armas, en los muertos y en Amarra | Hecha (#182): 4 pisos + fogón, consecuencias del horno y protocolo `1.10` |
| — | **El cooperativo, de verdad para dos** (aparte de la cadena) | [Contrato](archive/ENTREGA_COOPERATIVO.md): el segundo jugador usa todo lo que tiene delante, gana lo suyo y pelea una guerra para dos | Hecha (#187 y siguiente), pendiente de que el dueño la juegue en dos equipos |
| — | **Compañeros y lluvia** (aparte de la cadena) | [Contrato](archive/ENTREGA_COMPANEROS.md): Nadir, Anhel y Goran Leal pelean contigo en los Actos 2 a 4 y la lluvia de Salinar quema al raso | Hecha, pendiente de que el dueño la juegue |
| — | **Si caen, vuelven** (aparte de la cadena) | [Contrato](archive/ENTREGA_ECOS.md): Nadir y Anhel se pueden perder en el Acto 4 y, si caen, otro día vuelven como ecos que pelean a su manera | Hecha (#194 y siguiente), pendiente de que el dueño la juegue |
| 12d | **Cinco finales y epílogo** | [Contrato](archive/ENTREGA_4_FINALES.md): cinco finales que se juegan, 28 láminas según lo que hiciste y una mesa en Amarra que se acuerda | Hecha: una prueba vive cada final entero, pendiente de que el dueño la juegue |
| 12e | **Amarra, menú, interfaz, sonido y rendimiento** | [Contrato](archive/ENTREGA_5_AMARRA.md): menú pintado, Amarra con hora, clima, rutinas y esclusa, canción de refugio por acto, sonidos con sitio, una sola interfaz y la limpieza C4 | Hecha: tiempo por fotograma en Amarra y en sala medido antes y después |
| 13 | Pulido | Dificultad, accesibilidad, táctil, cooperativo | Sin bajar de 60 FPS en la sala más cargada |

Las entregas y reformas arquitectónicas siguen [AGENTS.md](../AGENTS.md). Cada cambio grande avanza por partes jugables y reversibles.

El orden cambia si el dueño encuentra algo jugando. La 2b va antes que la 3 para no hacer dos veces los restos y el impacto.

## Qué se conserva de lo que ya hay

La mejora y el equipamiento se quedan como están por decisión del dueño: la fusión de reliquias, sinergias y doctrinas del plan anterior queda cancelada.

| System | Verdict | Reason | Save risk |
|---|---|---|---|
| `sceneDirector`, `storyFacts`, `radioComms`, `echoNamesSystem`, `fallenEchoSystem`, `act1RoomsSystem`, `NameWallPanel` | Keep; build on them | They are the story | New facts only add |
| `riftPressureRules`, resonantes | Keep | Answering has a price (rule 3) | None |
| `enemyArticulated*` | Rewrite with each act | Only the archetypes of Acts 2 to 5 remain | None |
| `RADIO_VOICES` beeps | Done in 5 | Replaced by procedural formant voices for all 8 speakers in `radioVoiceProfiles.ts` / `sfxRadioComms.ts`; copied breath deferred to Act 3 | None |
| `feel.ts` and per-weapon hit code | Done in 3 & C1 | Unified in `weaponImpactTable.ts` + single-source `FEEL.hitstop` | None |
| `relicSynergies`, `runFantasies` with catalysts, `doctrines`, runes, Crucible relics | Keep; show them only in pause and in the Hub | The owner considers this system well designed | None |
| `narrativeEvents` without an act | Delete as Acts 2 to 5 get theirs (8 to 11) | Could be from any game | Medium: codex holds ids. Reuse them, as Act 1 did |
| `reactiveEvents`, `decisionNodes` | Merge into the act events in 8 to 11 | Two more choice systems with no memory | Medium: runs in progress store pacts |
| `worldRegion*`, voltaic sanctum | Fold into the acts in 7 | Their LDtk loader and useful content become part of the acts | High: waypoints, conquered regions |
| `crucibleMutators`, corrupted sectors | Keep as after-story "rehearsals" | Fits rule 4 | Low |
| `PetSystem` | Keep; Teo's question in 8 | Cheap, machines in canon | None |

## Contenido ya especificado de los actos

Sale del plan anterior y sigue siendo válido donde no contradiga `docs/design/`. Los hechos con † ya existen.

| Bloque | Contenido | Hechos que escribe |
|---|---|---|
| Acto 1, a | Centinela scene, Order 9, the voices you left, a roll call shortened by rested Names | `act1.montes.*` |
| Acto 1, b | Gift of the one who stays: ammunition and medkit thrown before the gate closes | uses `act1.gate.*`† |
| Acto 1, c | Hub changes, the bell, the unassigned bed | none |
| Acto 2, a | Recorded Act 2 rooms, Noise of the casting, Nadir | `act2.nadir.joined`, `act2.yield.found` |
| Acto 2, b | Gallery Nine and the joke; Essence gets an owner | `act2.rian.*`, `act2.joke.found` |
| Acto 2, c | The fire decision, Olmedo | `act2.forge.*`, `act2.olmedo.*` |
| Acto 3, a | Rooms that remember you wrong, Anhel, copied breath | `act3.anhel.joined`, `act3.echo.revealed` |
| Acto 3, b | Nera, the list, Mara confesses | `act3.nera.*`, `act3.seren.*`, `act3.mara.confessed` |
| Acto 3, c | Soberano plays your habits | none |
| Acto 4, a | Living soldiers who can surrender, three warnings, Leal | `act4.echo.*`, `act4.leal.spared` |
| Acto 4, b | The nine, kilometre nine | `act4.watch.*`, `act4.kael.*` |
| Acto 4, c | Ada | `act4.ada.*` |
| Acto 5, a | Antechamber filled by those you saved, three armies | `act5.ishune.freed` |
| Acto 5, b | The table as a room; Voss | `act5.tape.found` |

## Making characters distinct

| Technique | Use it for | Limit |
|---|---|---|
| Normals from the body shape | Volume under moving light | Baked once per atlas |
| Procedural noise, seeded | Rust, cloth, bone, wear | Never on faces or threat marks |
| Occlusion baked in the joints | Separating arm, weapon and torso | Must keep the value bands |
| Contact shadow | Feet on the floor, weight | Drawn live; shrinks with height |

Silhouette comes first: no texture repairs two bodies with the same outline.
