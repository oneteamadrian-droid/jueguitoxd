# Tema y mecánica

> **English note.** First table: mechanics that already exist or are planned and what they mean. Second: proposals, not approved work; each states the player benefit. Third: what the game says or does today that contradicts or dilutes the bible, first checked against the code at `359e0f3`. Milestone 3c fixed the text rows; the third table keeps only what is still open.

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
| **La radio de Tres** | [T] mantenido busca voces: quien vive respira distinto cada vez, quien murió no respira o respira siempre igual. Contestar ayuda al vivo y alimenta al muerto | La regla del aliento se usa para decidir a dónde ir |
| **Oráculo que aprende** | Registra tu dirección de esquiva preferida y marca ahí; cambiarla dos veces abre una ventana | Un jefe que enseña a mejorar |
| **Cooperación con vivos** | Los vivos se rinden al 25 % si ningún jugador los ataca durante 2 s | Menos combate obligado y consecuencias en el Acto 5 |
| **Guardia de los nueve** | Nueve reconocimientos encadenados con enemigos que solo atacan a quien reconoce | En cooperativo reparte papeles: unos cubren, otro reconoce |
| **Entrada que falta** | La Matriarca se calma con dos golpes a compás | Usa un verbo que el jugador ya tiene |
| **Cuerda de la Tejedora** | Cortar segmentos en orden deja puentes para el grupo | Pelea de posición, no de daño |
| **La mesa como sala** | Antes de Voss se puede recorrer la mesa y escuchar a cada sitio, sin combate | El resumen de la partida es un lugar, no una pantalla |
| **Contador de regresos en la cama siete** | Los despertares cambian según cuántas veces has vuelto | Morir trae texto nuevo |
| **Desactivar música una vez por acto** | El director de audio lleva cuenta y no permite más de dos silencios totales | Protege el susto |

## 3. Lo que hoy contradice o diluye la historia

La auditoría 3c corrigió las filas que eran solo texto o condiciones. Queda abierto lo que necesita sistemas o escenas. La columna «Hito» usa la numeración anterior a diciembre de 2026; el orden vigente está en [`ROADMAP.md`](../ROADMAP.md).

Gravedad: **A** rompe una regla o el canon; **B** diluye; **C** nombre o detalle.

| G. | Dónde | Qué pasa | Dirección propuesta | Hito |
|---|---|---|---|---|
| A | Recompensa de la compuerta (`squadAllies.ts`) | El texto ya dice que tu aliado te lanza su botiquín y su munición, pero no se ve | Regalo de quien se queda, en escena | 8b |
| A | Juramento del Acto 5 | Ya son «los ensayos de la Grieta», pero ocupa el lugar de los cinco finales | Los cinco finales | 14 |
| B | `echo_signal` en los actos 3 a 5 | El eco calla: sus mentiras acaban en el 2 y sus líneas nuevas necesitan aliento copiado y hechos que no existen | Líneas de `RADIO.md` | 7 y 11a |
| B | Jefes de acto | Dicen sus líneas, pero siempre las mismas: no leen lo que hiciste | Fases de `ACTS.md` | 8a a 13b |
| B | Eventos genéricos de los actos 2 a 5 | Altares de sangre, mercader maldito: podrían ser de cualquier juego | Tres eventos grabados por acto, como en el 1 | 10 a 13 |
| C (resuelto) | Lía y Eco de Teo (`enemyBodies.ts`) | Ya tienen figuras pintadas propias (`LIA_FIGURE` en `nameFigures.ts` y `ECHO_FIGURES.teo` en `allyRoster.ts`); dejaron de compartir cuerpo con `feinter` | Cerrado | 5 |
