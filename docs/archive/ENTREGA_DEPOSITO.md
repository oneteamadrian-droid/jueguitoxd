# El Depósito y la alianza

Contrato escrito antes de programar. **Cerrado:** primera parte en el PR #190 y segunda en el siguiente. Lo que cambió al hacerlo está al final. Un revisor sin contexto compara las capturas y el código con esta página. El Depósito es el final del Acto 4, donde llega todo lo que hiciste. El juego ya lo calcula entero (`act4DepositoSystem.ts`) y lo gasta en un aviso de texto. Aquí pasa a ser una batalla, y se juegan los dos pasos que faltaban para ganar o romper la alianza: la **cola del horno** y la **deuda**.

Va en dos partes. Primero los soldados de la línea, la cola y la deuda. Después la batalla y la voz falsa de Kael.

## Qué sentirá quien juega

- «Son iguales»: entras al Acto 2 y hay una fila. Uniformes de los dos bandos, cada cual con un muerto. Nadie habla, y tú eres quien lleva el arma en la mano.
- «Esperar también es una decisión»: la fila avanza si te pones en ella y bajas el arma.
- «Podían haberme dejado ahí»: un techo te coge las piernas y quien viene con las armas en alto es una patrulla sahri. Tienes balas. Nadie te quita el mando: puedes disparar.
- «Está quien yo traje»: al entrar en el Depósito miras a los lados y cuentas. Cada hueco de la línea tiene una razón, y la sabes.
- «Ése no es Kael»: su voz da una orden y Kael está delante de ti con la boca cerrada.
- Cuando acaba nadie felicita. Alguien cuenta a los que quedan.

## Lo que hoy no existe

La fila, el derrumbe y la patrulla. Que la trinchera lea algo más que la tregua del Acto 1. El asalto al Depósito es un asedio cualquiera: cuatro grupos por dos puertas, igual para todo el mundo. Los cuatro cambios de combate que se calculan no los lee nadie. Creer o no al aviso de la voz falsa guarda dos marcas que nadie lee.

## La línea

Un solo sistema (`systems/lineSoldiers.ts`) para quien está de pie a tu lado sin ser compañero: orilleros y acompasadores de la Marea, soldados del Pacto, los nueve, la guardia de la Vigilia y quienes tienen nombre (Kael, Yhara, Ithe, Veyra, Ilsa, Teo, Brun). Tienen sitio, arma y el mismo aguante que un compañero: el enemigo los busca y los alcanza, caen de rodillas, los levantas cubriéndolos y, si no, se retiran. **Nadie con nombre muere por azar.** No gastan tu munición, aciertan poco y nunca rematan a un jefe. Solo los simula el anfitrión; el invitado los ve y también los cubre.

## Paso dos: la cola del horno (Acto 2, la entrada)

Para las tres rutas, la primera vez que se pisa la entrada del Crisol y hasta que se decide el fuego. La boca del horno está en la pared del norte y la fila baja por el lado de la puerta: para seguir hay que cruzarla.

| Qué haces | Qué pasa |
| --- | --- |
| Ponerte en la fila | Mantener [E] al final. Avanza sola mientras estés en tu sitio, tres turnos. En el segundo, el muerto de quien va delante empieza a latir: o lo cortas tú, delante de los suyos, o se levanta entre la fila. Después llegas a la boca y ayudas a empujar. Escribe `act2.queue.kept` |
| Pasar de largo | Nada. Sigue ahí si vuelves. No escribe ningún hecho |
| Disparar una vez | Todos se giran y se quedan quietos. El siguiente disparo decide |
| Disparar dos, o herir a alguien | Cuatro dejan a sus muertos y pelean; los demás se van. Escribe `act2.queue.broken` |

Lo que se dispara contra un Levantado no cuenta. Lo que hiciste en la tregua cambia la fila: con **Teru**, Ithe te da agua y no te mira; si **miraste**, Yhara llega con dos cuerpos, los de Teru e Ithe, y es el de Ithe el que late; si la **rompiste**, los de enfrente tienen el arma en la mano, nadie ofrece nada, y solo te hacen sitio si dejas un botiquín junto a sus heridos. Sin tregua, el agua la ofrece alguien sin nombre. El agua es un gesto: no cura.

**Cuesta:** el tiempo con el arma baja, un cuerpo que late a un paso y, a quien rompió la tregua, un botiquín. Romperla da lo que llevaban encima, ahora; se paga en el Acto 4.

## Paso tres: la deuda (Acto 3, la Nave de los Condensadores o el Paseo Estático)

Por una de las dos salas pasa todo el mundo. Cuando queda limpia la primera que pises, cae el techo y a Tres se le quedan las piernas debajo. **El arma y la mira siguen siendo suyas.** Entran tres sahri corriendo, respirando a la vez, con el arma levantada.

| Qué haces | Qué pasa |
| --- | --- |
| No disparar | Te sacan. La que manda te coge el arma, le quita el cargador y te la devuelve vacía; las balas se quedan en el suelo. Entonces el ruido trae a los Levantados y la patrulla, que ya se iba, está en medio. Si aguanta al menos una de las tres, `act3.debt.paid` |
| Disparar | Pelean contigo mientras te sacas tú, más despacio. `act3.debt.broken` |
| Irte y dejarlas | Ningún hecho. Lo que te deben y lo que debes se queda en esa sala |

Con la tregua rota, una de ellas te apunta a la cabeza hasta el final y tardan más.

**Cuesta:** empezar una pelea con el cargador vacío y tener que cuidar de alguien en ella.

## Qué cambia la alianza

| Tregua del Acto 1 | Cola y deuda | La Marea en el Depósito |
| --- | --- | --- |
| Teru, o ruta de La orilla | sin romper nada | Trinchera compartida, un solo aliento. Con Teru, Ithe traduce |
| Mirar | sin romper nada | Vienen, nadie traduce: una orden mal entendida saca su flanco de sitio |
| Rota en La orilla, o rota o sin tregua con **los dos** pasos cumplidos | | Vienen y Yhara pide tu arma (quien no tuvo tregua no tiene nada que pedirle: vienen y basta) |
| Cualquiera | **uno** roto | Vienen menos y cada cual respira por su cuenta |
| Cualquiera | **los dos** rotos | No vienen con nadie: el flanco sur son ellos contra ti |

Una partida de antes, sin los hechos nuevos, se queda exactamente como estaba. **Nada de esto toca los finales.**

## El Depósito

La misma sala y los mismos cobertizos, con tres flancos: **norte** (la Vigilia), **centro** (Kael y el Pacto) y **sur** (la Marea). Los nueve, si se alistaron, se reparten tres en cada uno.

**Antes.** No hay disparo hasta que Kael termina de colocar a la gente. Se ve quién está y quién no. Si la alianza lo pide, Yhara exige el arma que llevas en la mano: la entregas y la tiene ella hasta el final, o te la quedas y se van. Callar es quedártela.

**Cuatro asaltos.** Vienen los mismos en todas las partidas; lo que cambia es quién está de pie delante.

1. El centro, con tanteos a los lados. Son sahri que no aceptan ninguna trinchera compartida.
2. El norte. Con la tregua de Veyra, los para su guardia. Sin ella, quien ataca es la Vigilia.
3. El sur, y los muertos de los tres ejércitos se levantan entre la línea. Aquí se cobran la orden mal entendida y la voz falsa.
4. Todos a la vez.

**Un flanco con gente aguanta a los suyos. Uno vacío o caído deja pasar al grupo entero, y viene a por ti.** Nunca hay más de dieciséis en pie.

| Quién | Qué hace | Qué cuesta |
| --- | --- | --- |
| La Marea a un aliento | Descargas a la vez cada pocos segundos | Entre descarga y descarga no dispara nadie: ese hueco es tuyo |
| La Marea sin traductor | Lo mismo, cada cual a lo suyo | En el tercer asalto entienden mal y dejan el sur |
| Nadir | Si un flanco se rompe, sube a la torre y cubre la sala entera. Si terminaste a Lía, solo si se lo pides al pie | Gasta tus balas desde más lejos, arriba llueve y todos la ven |
| Leal contigo | Lo de siempre: su filtro va contigo y solo contigo | El peaje |
| Leal en el refugio | Sus filtros los lleva la línea: la lluvia no la cansa | No lo tienes a tu lado |
| Los nueve | Tres por flanco, también en uno vacío | No se les puede cubrir: quien cae vuelve andando a su poste. Kael no te mira |
| El soldado de línea | Solo si creíste al eco en el Puesto de la Lluvia | Con él vienen los Portavoces |

**La voz falsa.** Si creíste el aviso, los Portavoces siguen vivos y la usan aquí: en el tercer asalto la voz de Kael manda avanzar y el centro sale de su sitio detrás de ella hasta que alguien los calla. Si no lo creíste, la pagaste antes: en el Cráter, con la sala ya limpia, Kael pide ayuda detrás del recodo, el soldado que iba delante de ti va, y son tres Portavoces. Ese hueco se queda en la línea.

**Después.** Los que siguen dicen una frase cada uno, como mucho tres, y se quedan en su lado de la sala. Devuelven el arma. Ada espera donde siempre y es solo tuya.

## Las cinco preguntas de CANON

- **¿Ruido, vivo o Nombre?** La fila y la patrulla están vivas. Lo que late en la fila es un muerto que todavía no se ha ido. Los Portavoces son Ruido. Los nueve, lo que ya eran.
- **¿Qué grabó la Grieta aquí?** En el Depósito, tres ejércitos muriendo en el mismo sitio.
- **¿Qué hecho lee o escribe?** Escribe `act2.queue.kept` o `.broken` y `act3.debt.paid` o `.broken`, nuevos. Lee la tregua, los salvados, Brun, los nueve, Veyra, Leal, Nadir, Lía y el aviso de la voz. Ninguno del Acto 5 ni de los finales.
- **¿Cómo se oye?** Sahri: respiran a la vez. Los nueve no respiran. Tres no contesta nunca.
- **¿Rompe alguna regla?** No. Nadie con nombre muere por azar, nadie vuelve, nadie premia ni riñe. Callar cuenta. El mando no se quita.

## Lo que no se puede perder

- Nada se ablanda. Con la mejor línea posible el Depósito no es más fácil que el asedio de antes más allá de un margen pequeño, y se mide. Con la peor es claramente más duro y se puede ganar.
- Nadie está en dos sitios y nada cuenta dos veces: Nadir solo sube si va contigo, y el filtro de Leal es tuyo o de la línea.
- Las partidas anteriores cargan. Una partida guardada a media batalla la empieza otra vez, como cualquier asedio.
- Ninguna sala se queda cerrada: si todos los tuyos caen, se sigue pudiendo ganar a solas.
- Cooperativo: decide Tres, el invitado lo ve todo con la línea en su sitio, también cubre, y sus disparos también rompen la cola. El protocolo sube a `1.14` con la primera parte y a `1.15` con la segunda.
- Fuera: los cinco finales, el Acto 5 y las escenas montadas.

## Cómo se comprueba

Pruebas sin pantalla de cada fila de estas tablas, y de que cada regla se alcanza jugando: recorrer los actos por sus puertas reales con las tres rutas. Dos partidas con el servidor en medio en la cola, la deuda y el Depósito. Una partida guardada antes de esto. Una máquina que pelea el Depósito con las mismas manos y la misma semilla: el asedio de hoy, la mejor línea y la peor, con golpes, tiempo y victorias. Coste por fotograma del momento con más gente. Capturas de antes y después.

## Lo que cambió al hacerlo

- **La cola.** Si te vas, alguien pone un casco en tu sitio: no se pierde. Una vez cumplida sigue habiendo fila, más corta, y dos disparos todavía la rompen. Dejar el botiquín lo paga quien se ponga en la fila o, si no le queda, cualquiera del grupo.
- **La deuda.** Cae en la Nave o, si se entra por el Claustro, en el Paseo Estático: así nadie llega a la torre sin pasar por ella. La patrulla entra corriendo por la puerta más cercana que dé tiempo a verla venir. Andando desde la más lejana tardaba quince segundos.
- **El arma entregada** sigue siendo tuya y en tu lista, pero no dispara. Con una sola arma te queda el cuchillo. Así una partida guardada a media batalla no la pierde.
- **Los nueve** son ocho en la línea: el noveno es Kael. Tres al norte, dos al centro y tres al sur.
- **La Vigilia enemiga** pelea sin rangos: nadie se rinde cuando cae quien manda. No tiene uniforme propio de enemigo todavía.
- **La Marea contra ti** trae dos más por el sur en cada asalto.
- **Las órdenes de Kael** cortan lo que se estuviera diciendo.
- **Los cuatro cambios de combate** que se calculaban y no leía nadie se borraron: ahora cuentan los soldados.
- **Cada salida pone sus propias paredes** en la sala: los puestos buscan el suelo libre más cercano.

## Medido

Las mismas manos, la misma arma y el mismo sitio, con vida de sobra para contar golpes. El asedio de antes: 27 golpes en 52 segundos. Con todos los tuyos: unos 30 en 75 segundos, y se gana siempre. Sin nadie y con la Marea enfrente: entre 41 y 59, y se gana la mitad de las veces o más. `depositoBalance.test.ts` lo vigila.

La simulación del momento con más gente (16 enemigos y 25 soldados) cuesta 1,1 ms por paso, y 2,1 ms en el peor cinco por ciento. Dibujar a los veinticinco sube un 20 % el fotograma en el lienzo por programa. Falta medirlo en la gráfica del dueño.

Sin probar a mano: sonido, mando, táctil, su gráfica y dos equipos reales.
