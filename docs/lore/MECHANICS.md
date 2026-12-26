# Tema y mecánica

> **English note.** First table: mechanics that already exist or are planned and what they mean. Second: proposals, not approved work; each states the player benefit. Third: what the game says or does today that contradicts or dilutes the bible, checked against the code at `359e0f3`. This third table is the starting input for milestone 3c.

## 1. Qué mecánica dice qué

| Tema | Mecánica | Cómo se nota jugando |
|---|---|---|
| Regla 5 | Aliento antes de la voz | Se aprende de oído, sin tutorial, en el Acto 1 |
| Regla 3 | Dos golpes y Presión de Grieta | Contestar informa y encarece |
| Regla 7 | Reconocer en 1,2 s de quietud | La compasión se hace en pleno fuego |
| ¿Retener o soltar? | Placas y Muro de Nombres | La cuenta que abre el final oculto |
| Obediencia | La compuerta y sus tres salidas | La orden es clara; la salida buena hay que buscarla |
| Qué quemas | Esencia Rúnica, temple de armas | Cada mejora tiene dueño |
| Regla 4 | Runas del Oráculo, Soberano que copia tu rutina | Cambiar de costumbre es la defensa |
| Regla 6 | Aliados que no vuelven y regresan como eco | La pérdida pelea contra ti con lo que sabía |
| El relevo | Pase de lista | Vuelve en el Centinela, en La Última Guardia y en La Cuenta |
| La luz es territorio | Farol de Anhel | Fuera del cono solo se oye |
| Cooperativo | Invitados como soldados de línea | Si caen del todo, su nombre va al Muro del anfitrión |

## 2. Propuestas

| Propuesta | Qué cambia | Beneficio para quien juega |
|---|---|---|
| **El nombre de la Esencia** | Hasta Olmedo, el material se llama «Esencia Rúnica». Después, su ficha dice «Esencia Rúnica. Alguien.» y muestra un dato (tosía, silbaba). Se puede soltar en el Muro en vez de gastarla | Da peso a una moneda que ya se recoge y abre una elección en cada mejora |
| **Centinela que acorta su lista** | La fase 3 se salta los Nombres descansados | Explorar el acto ablanda al jefe: recompensa clara y visible |
| **Regalo de quien se queda** | Al cerrar la compuerta, la bonificación llega como la munición y el botiquín que te lanza tu aliado, y la ranura dice de quién eran | Misma tentación, sin que el juego parezca premiar la muerte |
| **Silencio militar** | Tras cada jefe de acto, una recompensa sonora: sin radio, voces libres, la pregunta, la despedida | Pausa merecida y marca de identidad por acto |
| **Oráculo que aprende** | Registra tu dirección de esquiva preferida y marca ahí; cambiarla dos veces abre una ventana | Un jefe que enseña a mejorar |
| **Cooperación con vivos** | Los vivos se rinden al 25 % si ningún jugador los ataca durante 2 s | Menos combate obligado y consecuencias en el Acto 5 |
| **Guardia de los nueve** | Nueve reconocimientos encadenados con enemigos que solo atacan a quien reconoce | En cooperativo reparte papeles: unos cubren, otro reconoce |
| **Entrada que falta** | La Matriarca se calma con dos golpes a compás | Usa un verbo que el jugador ya tiene |
| **Cuerda de la Tejedora** | Cortar segmentos en orden deja puentes para el grupo | Pelea de posición, no de daño |
| **La mesa como sala** | Antes de Voss se puede recorrer la mesa y escuchar a cada sitio, sin combate | El resumen de la partida es un lugar, no una pantalla |
| **Contador de regresos en la cama siete** | Los despertares cambian según cuántas veces has vuelto | Morir trae texto nuevo |
| **Desactivar música una vez por acto** | El director de audio lleva cuenta y no permite más de dos silencios totales | Protege el susto |

## 3. Lo que hoy contradice o diluye la historia

Gravedad: **A** rompe una regla o el canon; **B** diluye; **C** nombre o detalle.

| G. | Dónde | Qué pasa | Dirección propuesta |
|---|---|---|---|
| A | `radioCommsCatalog.ts`: `echo_false_kael`, `echo_act1_gate_sacrificed` | «Ven solo» asume género masculino | «Ven sin nadie» |
| A | `campaignWorldLore.ts`: Kael `afterAct3`; gritos de `bossesExtra.ts` y `bosses.ts` | «Bienvenido a la guerra real» asume género, y «caeréis», «brotad» o «alineaos» usan *vosotros* | «Esto ya es la guerra.» y *ustedes* en todo el juego |
| A | `echo_left_behind` | «Soy el que dejaste atrás» asume el género de tu eco | «Soy lo que dejaste atrás» |
| A | `echo_signal` sin límite de acto | Las mentiras del eco pueden sonar en los actos 3 a 5 | Limitar a los actos 1 y 2; usar las líneas nuevas después |
| A | `campaignActs.ts`, Acto 5 | «El Trono que dio origen al bucle» | Regla 4: no hay bucles. «El Trono donde alguien sigue poniendo la mesa» |
| A | `campaignActs.ts`, Acto 3 | «El tiempo se fractura»; «el enemigo está reescribiendo su memoria» | La Ciudadela recuerda mal; nadie reescribe |
| A | Juramento del Acto 5 | «Corona de la Ciudad Libre» y «Soberano del Umbral» son premios de conquista tras cualquier final | Sustituir por los cinco finales; la Maestría puede ser «los ensayos de la Grieta» |
| A | `scenes`/recompensa de la puerta | Sacrificar cura del todo y da +25 % de daño sin explicación | Regalo de quien se queda |
| B | Burlas de `bosses.ts`, `bossesExtra.ts`, `arenaBosses.ts` | Casi todos gritan nombres de ataque en mayúsculas | Líneas de `ACTS.md` y `BESTIARY.md` |
| B | `kael_boss_entry`, `kael_act_cleared` | «Solo tú», «sin escolta» aunque haya aliado o cooperativo | Condicionar por hechos o cambiar |
| B | Biografías del Hub | Korvus presume de runas; Orin no menciona a Nera; Kael «respeta a quien supera salas» | Reescribir con `CHARACTERS.md` |
| B | Vex figura en `abyss_scavengers` | En el canon coordina a las cinco y los Carroñeros no tienen rostro fijo | Mantener el id y mostrarla sin facción |
| B | Eventos genéricos de los actos 2 a 5 | Altares de sangre, dado susurrante, mercader maldito: podrían ser de cualquier juego | Tres eventos grabados por acto, como en el 1 |
| B | Regiones I y II | «Acto I» incluye la Corona del Crisol y «Acto II» es el Sagrario, sin relación con la campaña | Tratarlas como expediciones paralelas; ubicación en `BESTIARY.md` |
| B | Kael se desbloquea en el Hub en el Acto 4 | Habla por radio desde el 1 | Correcto si se dice que está en el muro; falta decirlo |
| B | Textos que hablan de *build*, *techo de 14 %*, *procs* en boca de personajes | Rompen la voz | Pasar los datos a la interfaz |
| C | «Inquisidor del Horno», «Pretoriano del Abismo», «Tártaro», «Lanzas del Tártaro» | Suenan a otras obras o a mitología de la Tierra | «Certificador del Horno», «La Silla Vacía», y para Ibarra «Capitán del Turno de Noche» |
| C | «Catedral», «guardia espectral», «espectros» | No existen en Varda | Muro, archivo, Ruido |
| C | «Ojo de Azufre», «cruz de azufre», «dado susurrante» | Recuerdan a otro juego de salas conocido | Renombrar en la auditoría 3c |
| C | «Ciudad-Hub» | Es un término de diseño | Amarra |
| C | Lía y Eco de Teo comparten cuerpo con `feinter` | Un Nombre parece Ruido | Ya previsto en M5 |
| C | `voltaic_judge`, título «Tribunal de Alta Tensión»; `necrotic_hive`, «Colmena Viviente» | No cuentan qué son | «Máquina de aptitud» y «Sala de cuarenta y una camas» |
