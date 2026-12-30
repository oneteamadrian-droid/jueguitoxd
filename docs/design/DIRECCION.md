# Dirección: una guerra que se pudre

Sale de las respuestas del dueño del 30 de diciembre de 2026. Dice cómo se ve, se siente y varía todo el juego. La historia sigue en [HISTORIA](HISTORIA.md), los lugares y personas en [lore](../lore/BIBLE.md) y las reglas de combate en [JUGABILIDAD](JUGABILIDAD.md).

**Lo que manda:** inmersión, terror, drama y crudeza. Nada de neón ni brillos justificados con «futuro».

## La distancia al frente decide el material

La guerra ocupa todo: desde la vanguardia más avanzada hasta la cocina de alguien. Cada sala se sitúa en una de estas franjas, y eso decide de qué está hecha.

| Franja | De qué está hecha | Qué se encuentra |
| --- | --- | --- |
| **Vanguardia** | Acero, blindaje gastado, reflectores, antenas, munición pesada | Lo más avanzado del Pacto, roto y sin repuestos |
| **Línea** | Hormigón, barro, diésel, cables, sacos, chapa remendada | Trincheras, búnkeres, hospitales de campaña |
| **Puerto y diques** | Cascos, óxido, salmuera, grúas, compuertas | Amarra y todo lo que dejó el mar al irse |
| **Retaguardia civil** | Madera, azulejo, papel pintado, muebles, ropa | Casas, escuelas, mercados. **La madera vive aquí** |
| **Lo namar** | Piedra negra sin luces, estructura como hueso, maquinaria enorme que aún se mueve | Lo antiguo, debajo de todo lo demás. Asientos siempre para dos |

- La madera, el adoquín y el ladrillo no son el material por defecto. Fuera de la retaguardia civil hacen falta tres cosas: que alguien los trajera, para qué y qué hay roto alrededor.
- Las franjas se mezclan cuando la guerra avanza: un búnker metido en una escuela, un hospital dentro de un casco, una casa cortada por una trinchera.
- La luz sale de algo que existe: bombilla, foco, bengala, horno, soldadura, linterna. Emisión pequeña y sucia. Ningún objeto brilla para parecer moderno.

**Cómo está hecho.** `src/data/regionThemes.ts` guarda los lugares (línea, vanguardia, hospital, puerto, casa civil, lo namar y los de cada acto). `src/data/regionRooms.ts` dice de qué es cada una de las 41 salas y qué otro lugar se le ha metido dentro en cada una de sus otras tres formas: suelo, muros, coberturas, lámparas y restos de esa parte cambian juntos. La forma original de la sala es la sala entera. Una prueba (`regionRooms.test.ts`) impide que vuelva la madera sin motivo escrito.

## La infección avanza con la historia

La Grieta sigue sin pensar y sin contagiar ([CANON](../lore/CANON.md)). «Infección» es lo que se ve: graba mal y junta lo que estaba cerca.

| Fase | Cuándo | En los cuerpos | En el lugar |
| --- | --- | --- | --- |
| 1. Reciente | Acto 1 | Uniforme entero, postura rota, mano al cuello | Manchas, latidos bajo una sábana |
| 2. Mal montado | Actos 1 y 2 | Un brazo de más, costillas fuera, dos voces | Un cuerpo unido a su cama o a su arma |
| 3. Fundido | Actos 2 y 3 | Dos o tres personas en una | Paredes y tuberías con manos; una puerta no cierra |
| 4. Montón | Actos 4 y 5 | Una escuadra entera que camina junta | Salas tomadas. El camino de ayer ya no existe |

**Amarra también cae, despacio.** Acto 2: una cama que late. Acto 3: un pasillo cerrado. Acto 4: entra algo una sola vez en toda la campaña y cierra el acto. Respeta la regla de que un refugio nunca miente.

**Cómo está hecho.** `src/data/infection.ts` da a cada acto su fase, cuántas salas van una por delante y en cuántas está la Grieta. Es siempre el mismo hombre el que cae en Amarra (`src/core/hub/hubVisitor.ts`): muere en la cama seis, lo encierran en el pasillo de la casa norte y, tras el Acto 4, vuelve andando a acostarse, que era lo último que había hecho. No toca a nadie. El jugador puede tirarlo o dejarlo pasar, y Mara lo recuerda. La cama siete sigue sin explicación.

## Crudeza

- Miembros cortados y cuerpos abiertos, con piezas preparadas y dibujadas. Se quedan en el suelo de la sala. Los óvalos de `combatRemainsLayer.ts` se sustituyen.
- La pieza que se pierde depende del arma y del golpe.
- Heridos vivos de los dos bandos que piden ayuda. Atenderlos cuesta tiempo, una cura o ruido. No hay aviso ni premio.
- Nunca se usa a un niño como cuerpo ni como blanco.
- La opción de violencia reducida sigue funcionando y no quita información.

## Tres

Las mejoras ya cambian su cuerpo. No se toca.

## La linterna

Siempre funciona, sin batería. Falla solo en momentos escritos, como recurso de la historia: una o dos veces por acto, con una pista sonora antes y sin quitar el control. Las sombras son de verdad: lo que tapa la luz esconde.

## Lo que te sigue

Una sola presencia: **tu ensayo**, el que en el Acto 3 es el Soberano de Vidrio ([BESTIARY](../lore/BESTIARY.md)). Lleva tu paso, tu esquiva y tu arma más usada, copiados con error. Es lo que la Grieta graba cada vez que caes ([HISTORIA](HISTORIA.md)).

- Aparece una vez en cada uno de los Actos 1 y 2 y es protagonista de Los Diques. Así el jefe del Acto 3 llega con historia.
- Primero se oye y deja huellas. Después se le ve quieto. En Los Diques ya te persigue.
- **Cómo se le reconoce antes de verlo** (`src/systems/follower.ts`): en una sala ya vacía, por cada paso tuyo suena otro detrás, y uno más cuando te paras. En otra sala posterior, las huellas de tus botas entran solas desde una puerta, de una en una. Cuando acaban, está ahí: tu cuerpo y el arma que más usas, sin respirar y con el visor apagado.
- En el Acto 1 no se mueve. En el Acto 2 repite lo que haces, tarde y del revés. Si te acercas, le disparas o lo miras mucho rato, se va con tu esquiva. El Soberano recuerda si le disparaste.
- Solo sale jugando solo: con alguien al lado siempre hay otros pasos.
- Antes del Acto 3 no se le mata. Se le esquiva, se le encierra o se le engaña haciendo algo que nunca haces.
- En los Actos 4 y 5, uno de cada tres Levantados usa una sola costumbre tuya: al recibir un disparo esquiva hacia donde sueles hacerlo tú. No es el eco de radio.

## Biomas mezclados

Cada acto tiene tres o cuatro lugares que contrastan. Lo ya construido se queda y se reparte.

| Tramo | Lugares |
| --- | --- |
| Acto 1. Bastión | Vanguardia bajo la lluvia · trinchera inundada · hospital de campaña · Patio de munición |
| Acto 2. Crisol | Horno de los muertos · acueducto · viviendas de los fundidores · galería namar |
| **Interludio 1. Los Diques** | Compuertas, salmuera hasta la cintura, casco partido, el monumento sin nombres |
| Acto 3. Ciudadela | Cristal y escarcha · sala de las cuarenta y una camas · pozo de las cuerdas · central namar |
| **Interludio 2. Puerto Cal** | Ciudad sitiada: casas sin muebles, sin puertas y con agujeros de obús |
| Acto 4. Cenizas | Maíz negro · carretera de los objetos caídos · refinería · tribunal · depósito |
| **Interludio 3. Pozo Once** | Mina humana, después hueso y piedra, después la máquina |
| Acto 5. Trono | La casa perfecta, con las franjas anteriores asomando por las grietas |

Las 21 salas de `arenaLooks.ts`, hoy reservadas a las incursiones, sirven de base para estos lugares.

## Más historia, sin partir la que hay

Los cinco actos y los cinco finales se conservan. Entre ellos entran tres interludios de cuatro a seis salas con lugares que ya estaban en la biblia, y ninguno termina con un jefe.

| Interludio | De qué va | Cómo termina |
| --- | --- | --- |
| **1. Los Diques** | El monumento pone «LISTA EN REVISIÓN». Lo que te sigue va detrás | Una huida con agua, sin poder matarlo |
| **2. Puerto Cal** | Se votaba a quién quemar, con palmadas. Los ecos siguen votando, y tú ya sabes por qué se levantan | Tres noches de asedio y un voto que da el jugador |
| **3. Pozo Once** | El sitio donde empezó todo | Un descenso en el que falla la luz y nadie dispara |

## Un acto no es un pasillo hacia un jefe

Cada acto combina al menos cuatro de estos clímax: jefe, asedio, huida, acecho, duelo con un vivo, rescate, decisión con testigos o sala sin enemigos. Nunca se repite el mismo dos veces seguidas.

La semilla de la salida reparte los clímax (`src/data/roomClimax.ts`, `climaxPlan.ts`) y morir no los cambia. El Acto 1 es la excepción: allí ya los pone el frente, y la semilla solo elige su jefe perdido. Reglas de cada uno:

- **Asedio:** entran por las puertas en cuatro oleadas, y acaba cuando no queda nadie por entrar.
- **Huida:** solo se cierra la puerta por la que entraste. Salir por otra cuenta como haber pasado; quedarse y matarlos a todos, también.
- **Rescate:** alguien se desangra mientras disparan. Se le puede vendar en pleno combate.
- **Sala sin enemigos:** la puerta se cierra, algo cruza por detrás del muro y se vuelve a abrir. No sale nadie.

### Los jefes vuelven a su sitio

El código tiene quince jefes. En los combates de las salas conectadas salen cinco; los otros diez no, y alguno solo en las incursiones. En el Acto 5, el Campanero Hueco y Marga Soler son un enemigo común con escudo y otro nombre.

| Acto | Jefe final | Jefes que se recuperan | Sala |
| --- | --- | --- | --- |
| 1 | Centinela de Hierro | Capataz de Brecha · Péndulo de Obsidiana | Compuerta · debajo de la Galería de Pistones |
| 2 | Oráculo Sigilista | Tirano de Ceniza · Maestro de Hornada | Cámara de colada sellada · Hornada |
| 3 | Soberano de Vidrio | Madre Necrótica · Tejedora de Mareas · Soberana del Éter | Cuarenta y una camas · pozo de las cuerdas · central |
| 4 | Serafín de Ceniza | Matriarca del Llanto · Juez Voltaico | Refinería · Tribunal |
| 5 | Arquitecto del Abismo | Campanero Hueco, con su cuerpo de verdad · Marga Soler, con cuerpo propio nuevo | Atrio · Umbral |

No salen todos en cada partida: en cada acto la ruta y la semilla eligen uno o dos. Quien no apareció deja rastro. Un jefe de mitad de acto dura menos que el final, no cierra el acto y al caer dice quién era. Marga Soler pelea con una pica y una silla a la espalda, sin proyectiles ni rayos.

La guardia de cualquier enemigo son planchas de acero de pie alrededor de sus pies, que caen de una en una. Nunca una burbuja: el cuerpo se ve siempre.

### Los enemigos vuelven a su acto

`bulwark`, `blinker`, `mortar`, `censor`, `aegis_warden`, `harrier` y `rift_weaver` no salían en los combates de las salas conectadas. Desde la entrega A entran en los actos que ya les asigna `campaignActs.ts`, con la grabación de [BESTIARY](../lore/BESTIARY.md).

## Variabilidad

Antes de la entrega A, 38 de las 41 salas conectadas tenían siempre el mismo suelo y la semilla no se renovaba entre salidas.

1. **Semilla nueva en cada salida y tras cada muerte.** Se guarda, para que cargar partida devuelva lo mismo.
2. **Todas las salas cambian de forma:** las 41. Cada una tiene el plano del mapa y tres más hechos a mano. En los dos últimos actos jugados no se repite ninguno; en los demás cambia la mayoría. Lo pidió el dueño después de ver que en la entrega A solo cambiaban 14.
3. **También cambia su estado:** quién la ocupa, qué ha pasado, si hay luz, qué fase de infección y por dónde se entra.
4. **Lo que se usa no se mueve:** puertas, palancas, radios, bancos, mesas y escenas están donde siempre, y los jefes conservan el centro libre. Eso es lo que el jugador reconoce.
5. **Nada al azar sin motivo.** Cada cambio se explica por el frente, por la Grieta o por algo que hizo el jugador.
6. **Las rutas cambian por dónde se pasa:** La línea cruza más vanguardia; La orilla, más puertos y casas; El umbral, más lugar namar e infección. En los actos 2 a 5 cada ruta abre además una sala que solo existe para ella (`src/data/routeRooms.ts`).

Se comprueba con una prueba sin pantalla: dos salidas seguidas deben dar suelos distintos en al menos 12 salas y enemigos distintos en la mayoría.

## Qué se queda de lo hecho

El Patio de munición, los objetos pintados, la luz del color de su lámpara, Amarra como barcos tumbados, el maíz negro, la mesa del Acto 5, el cristal del Acto 3, las mejoras y las 32 armas.

## Orden

Cada entrega se nota en los cinco actos a la vez.

| # | Entrega | Terminada cuando |
| --- | --- | --- |
| A | **Ninguna partida igual:** semilla, salas que cambian y los siete enemigos | Pasa la prueba de variabilidad |
| B | **Crudo y a oscuras:** cuerpos por piezas, heridos, linterna y sombras | Cabe en 16,6 ms en la gráfica del dueño |
| C | **Cada franja con su material:** salas, objetos y mezcla de biomas | Ninguna sala usa madera o adoquín sin motivo |
| D | **La infección avanza:** cuatro fases, en cuerpos, salas y Amarra | Una sala del Acto 1 y otra del 4 no pueden confundirse |
| E | **Los jefes que faltaban** y los clímax sin jefe | Dos partidas dan jefes distintos |
| F | **Lo que te sigue** | Se le reconoce antes de verlo |
| G | **Los Diques, Puerto Cal y Pozo Once** | Se juegan enteros y dejan huella en los finales |

El sonido, la interfaz y los personajes se revisan dentro de cada entrega, no al final.
