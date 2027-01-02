# Guion por actos

> **English note.** One section per act: place, beats, key scenes with final lines, the decision, boss phases, story facts, first-echo behaviour. Fact ids follow `src/core/narrative/storyFacts.ts` (`act<N>.<who or place>.<past participle>`). Ids marked † already exist; the rest are proposals. Breath marks: [R] breathes, [S] none, [C] same copied breath. Every scene must be skippable and must write its fact when skipped.

El orden es fijo. El ritmo va de guerra a misterio, a horror, a duelo y a una calma terrible.

---

## Acto 1. Bastión Quebrado

**Pregunta:** ¿puedes salvarlos a todos? **La Grieta grabó aquí:** la noche en que cayó la muralla (Año 33).

### El lugar

Un muro de nueve kilómetros con una sola puerta que importa. Bajo él, casamatas donde siguen viviendo sesenta y cuatro personas que no tienen otro sitio. **Luz:** sodio ámbar, focos de batería que barren y se detienen donde hubo alguien. **Sonido:** pistones, una sirena que siempre empieza a mitad, la campana de relevo, que falta. **Olor:** aceite frío, pólvora mojada, sopa.

| Hito | Qué se repite allí |
|---|---|
| Puerta del Dique | Setenta y una personas corriendo hacia dentro. Sus huellas mojadas aparecen y se secan. |
| Patio de Munición | La alarma, y una caja con la trampa todavía puesta. |
| Galería de Pistones | El turno que bombeaba. Los pistones suben cuando no hay nadie; debajo late el Péndulo. |
| Núcleo del Monolito | La consola de Montes, con el asiento echado hacia atrás. |

### Lo que pasó aquella noche

1. A las 22:50 una columna de la Marea aparece en la carretera de Puerto Cal. Delante corren setenta y un refugiados.
2. La capitana Elvira Montes ordena: **«Que no pase nadie.»**
3. A la cabo Lía Estévez le toca la puerta. La abre. Entran setenta y uno.
4. El volante de cierre está fuera. Lía sale a girarlo. Nadir, en la torre, la cubre; luego deja de cubrirla.
5. La puerta se cierra con Lía al otro lado. La orden sigue en pie y nadie le abre.
6. La Grieta se abre bajo el muro. La guarnición intenta salir por la única puerta. Las baterías tienen orden de disparar a todo lo que se acerque.
7. Montes muere en la consola con la mano en la palanca que habría retirado la orden.
8. El relevo de Kael sale a las once, pasa casi seis horas detenido en el kilómetro nueve y llega a las 5:12. De trescientas treinta y una personas contestan diecinueve.

### Salas

| Orden | Sala | Qué ocurre | Escribe |
|---|---|---|---|
| 0 | La mesa de Mara | Apertura ya en el juego | `intro.seen`† |
| 1-1, salida | La tregua de un minuto | El primer soldado que cae se levanta como Teru; Ithe lo abraza y los fusiles callan: Yhara, su hermana, ordena el alto el fuego y es la única que se arrodilla. Reyes cae a tu izquierda y se levanta la primera de los nuestros. Si disparas a Teru o no haces nada, la Marea pelea contigo durante un minuto contra lo que sale del barro y después se va | `act1.truce.teru_shot`† / `act1.truce.watched`† / `act1.truce.broken`†, y siempre `act1.reyes.fallen`† |
| 1 | Pase de lista | «Cuatro.» «...Somos tres.» Ya en el juego | `act1.rollcall.heard`† |
| 2 | La mujer de la puerta | Lía repite su frase. Buscas su placa | `act1.lia.rested`† / `act1.lia.finished`† |
| 3 | Interruptores | Dos, en tramos distintos | `act1.gate.batteries`† al decidir |
| 4 | Llamada de Brun | Vivo o Portavoz; el aliento lo dice | `act1.brun.saved`† / `act1.brun.lure`† |
| 5 | La carta | Ilsa la deja sobre una caja y no mira | `act1.ilsa.letter.read`† |
| 6 | La compuerta | La decisión | uno de tres |
| 7 | Antecámara | La Orden 9, colgada donde todos la veían | `act1.montes.known` |
| 8 | Centinela | El relevo | `act1.montes.relieved` / `act1.montes.finished`, `act1.boss.defeated`† |

### La decisión

Kael **[R]**: «Cierre la compuerta. Es una orden.» Pausa de dos segundos. Kael **[R]**: «Es una orden mía.»

| Opción | Hecho | Coste ahora | Más adelante |
|---|---|---|---|
| **Cerrar** | `act1.gate.sacrificed`† | Tu aliado queda fuera | Los sesenta y cuatro llenan un barrio de Amarra. Su eco te sigue. En el Acto 4 Kael te cuenta lo suyo antes, porque reconoce tu cara. |
| **Aguantar** | `act1.gate.preserved`† | Mueren veintitrés civiles | Tres dejan nombre en el Muro. Candela Ruz deja de saludarte. En el Acto 5 hay veintitrés sillas al fondo de la mesa. |
| **Apagar las baterías** | `act1.gate.batteries`† | Se salvan todos; peleas sin cobertura | Kael desobedece por primera vez a la radio del Pacto. Sarmiento pregunta tu número de unidad. |

La recompensa de cerrar debe seguir siendo tentadora, pero con otro nombre: Ilsa o Teo te tiran su munición y su botiquín **antes** de que cierres. La ventaja tiene dueño.

### El Centinela de Hierro

El jefe reproduce la noche. Habla Montes, siempre en voz de mando baja. **No grita.**

**Antesala.** Se apagan música y radio. En la pared:

> ORDEN 9. Que no pase nadie. Vigente hasta que yo la retire. — Cap. E. Montes

**Fase 1 (100 a 66 %). La orden.**

- Entrada **[S]**: «Aquí puerta. Que no pase nadie.»
- Al golpear: «Atrás.» · «Identifíquese.» · «No conozco esa voz.»

**Fase 2 (66 a 33 %). Las voces que dejaste.** El Centinela deja de hablar y reproduce. Cada línea depende de lo que hiciste:

| Hecho | Lo que suena | Efecto |
|---|---|---|
| `act1.lia.finished` | Lía **[S]**: «Ábreme. Ya vienen.» Montes: «No.» | Embiste al terminar la frase |
| `act1.lia.rested` | Donde iría la frase hay tres segundos de nada | Se queda buscándola: ventana de castigo |
| `act1.gate.sacrificed` con Ilsa | Ilsa **[S]**: «Cierra ya.» | Un muro divide la arena |
| `act1.gate.sacrificed` con Teo | Teo **[S]**: «¿Sigues ahí?» | Cargas con su tictac, que no explotan |
| `act1.gate.preserved` | Tu aliado, vivo **[R]**: «Esa no soy yo.» o «Ese no soy yo, jefe.» | Tu aliado rompe su guardia una vez |
| `act1.gate.batteries` | Montes: «Baterías. Baterías, contesten.» | No tiene fuego cruzado |
| `act1.brun.lure` | Brun **[S]**: «Date prisa.» | Llama a un Portavoz |

**Fase 3 (33 a 0 %). Pase de lista.** Montes lee la guarnición mientras golpea. Un nombre por embestida:

> «Rosa Urán.» … «Falta.»
> «Tomás Beltrán.» … «Falta.»
> «Lía Estévez.» … «Falta.»

Los Nombres que ya hiciste descansar no aparecen: Mara los leyó por radio y la máquina los oyó. Cuantos más hayas reconocido, más corta es la fase. Al final dice «Tres.» Si contestas con dos golpes, baja la guardia dos segundos y sube la Presión.

**Cierre A. Relevarla** (`act1.montes.relieved`; requiere haber leído la Orden 9 y aguantar el reconocimiento).

Todo se detiene. El Centinela queda de pie. Se oye a Kael respirar.

> **Kael [R]:** Capitana Montes. Aquí el relevo.
> *(Dos segundos.)*
> **Kael [R]:** Llegamos tarde.
> **Montes [S]:** Novedades.
> **Kael [R]:** Ninguna, mi capitana. Ya amaneció.
> **Montes [S]:** Puerta entregada.

El Centinela aparta el brazo de la palanca. Las luces de batería se apagan una por una, por todo el muro, hasta el horizonte.

**Cierre B. Rematarla** (`act1.montes.finished`).

> **Montes [S]:** Que no pase nadie. Que no pase... ¿Quién queda dentro?

Cae. Nadie contesta. Kael tarda en hablar: «...Objetivo abatido. Son las cinco y doce.»

**Lo que deja caer:** silencio militar. Durante el resto de esa incursión no hay sirena, ni radio, ni Ruido. Se oye el viento por primera vez.

### El regreso al Hub

| Cambia | Con qué hecho |
|---|---|
| Suena la campana de Amarra una vez. Nadie la ha tocado en siete años. | Siempre |
| Un barrio con luces en las cubiertas; ropa tendida | `gate.sacrificed` o `gate.batteries` |
| Ropa tendida que nadie recoge | `gate.preserved` |
| Brun ha montado su mesa y pide firma | `brun.saved` |
| Una caja con dos mantas dobladas, precintada | `brun.lure` |
| Ilsa entrega un sobre al cartero y se queda mirando cómo se va | Ilsa viva y `letter.read` |
| Una chica con olor a pan quemado pregunta en la plaza por una escudera | Ilsa gastada |
| En el Muro, bajo «Montes», alguien ha escrito «relevo» a lápiz | `montes.relieved` |
| Seren llega con dos maletas; una pesa mucho | Siempre |

### La cama que nadie asignó

No escribe ningún hecho. Solo ocurre una vez, al primer regreso después del Centinela.

1. La enfermería tiene seis camas. Hoy hay siete.
2. La séptima está hecha, con manta, y la manta tiene la forma de alguien que se levantó hace un rato. Si se examina: **«Está tibia.»**
3. La música baja hasta desaparecer. La radio de la mesilla, desenchufada, abre canal.
4. Eco **[S]**: «Llegaste tarde.»
5. Mara entra, ve la cama, la deshace sin decir nada y se lleva la manta. **[R]**: «Error de intendencia. Duerme en otra.»
6. Al siguiente regreso vuelve a haber seis.

**Si perdiste a tu aliado**, la cama lleva su placa y Mara no dice nada de intendencia: «Esa la dejé yo.» Es verdad a medias. La placa la dejó ella; la manta, no.

---

## Acto 2. Crisol Profano

**Pregunta:** ¿qué estás dispuesto a quemar? **La Grieta grabó aquí:** las voces dentro del metal.

### El lugar

Una fundición namar bajo el Bastión, ampliada por el Pacto con tuberías de otra escala, como si un niño hubiera arreglado un reloj. **Luz:** blanca en el metal, casi nula fuera de él. **Sonido:** un rumor de comedor lleno; al acercarse se distinguen palabras. **Olor:** hierro caliente y pelo quemado. **Hitos:** Caldera del Yunque (donde trabajó Ferro), Puente de Escoria (cuarenta metros sin barandilla), Altar de Fundición (mesa de laboratorio de Olmedo), Santuario Ígneo, Galería Nueve (tapiada).

### Beats

1. **El rumor.** Kael pregunta quién habla en el canal. Nadie. Es el metal.
2. **Nadir.** Cubre a la escuadra desde una pasarela, a ras de suelo. «No subo a torres. Todo lo demás, sí.»
3. **La confesión de Korvus.** Baja en persona, sin delantal.
4. **Galería Nueve.** Teo oye a Rian. Diecinueve voces ríen a destiempo.
5. **Los tres papeles de Olmedo.** Repartidos en ruta difícil: planos de un pozo de salmuera que da calor sin runa. Rinde un catorce por ciento menos.
6. **El Tirano** en la cámara sellada (véase bestiario).
7. **Olmedo.**

**Escena: la confesión.**

> **Korvus [R]:** Mi maestro decía que el fuego cantaba si le ponías buena escoria.
> *(Abre la compuerta del crisol. El rumor sube. Una voz pide que cierren la ventana.)*
> **Korvus [R]:** Tu arma lleva a tres. Si quieres te digo sus voces. Los nombres no los sé.
> *(Dos golpes: sí. / Silencio: no.)*
> **Korvus, si contestas:** Una tose. Otra cuenta en voz baja. La tercera es la que hace que no se rompa.
> **Korvus, si callas:** Ya. Yo tampoco quería saberlo.

**Escena: el Coro de la Galería Nueve.** Diecinueve zapadores murieron agarrados del cinturón, en fila, como manda el manual cuando no hay luz. Se grabaron así.

> **Coro [S]:** Uno detrás de otro. Nadie se suelta.
> **Teo [R]:** Rian. Rian, soy yo.
> **Coro [S]:** Nadie se suelta.

Si reuniste las tres partes del chiste (`act2.joke.found`), Teo respira y lo cuenta. Entero. Bien. Hay un silencio. Luego, **una** risa entre diecinueve. La fila se suelta de una en una, y la última mano es la de Rian. Mara, por radio: «Rian Aldana. La manta era de los dos.» Si Teo ya no está, es su eco quien lo cuenta desde la oscuridad del túnel; si su eco descansa, lo lee Mara de un papel arrugado, mal, y sirve igual.

### La decisión: el fuego

| Opción | Hecho | Coste | Más adelante |
|---|---|---|---|
| **Mantenerlo** | `act2.forge.burning` | Miles siguen ardiendo | Armas más fuertes. Desde el Acto 3 una dice un nombre cuando matas. En el 5, Voss tiene más voces. |
| **Apagarlo** | `act2.forge.doused` | Amarra raciona la luz; Korvus trabaja en frío | Mejoras más caras y sin susurros. Tres calles a oscuras en el Hub hasta el final. |
| **Cambiar la fuente** | `act2.forge.rekindled` | Exige los tres papeles y defender el pozo sin mejorar armas en todo el acto | Libera sin perder la forja. Abre La Última Guardia. |

### Oráculo Sigilista: Berta Olmedo

Midió doscientas lámparas; ahora mide tus movimientos. Sus runas marcan el suelo donde **ibas** a estar. Ensaya, así que se la engaña cambiando de costumbre.

- **Fase 1:** «Ya sé por dónde vas a esquivar. Perdona.» · «Izquierda. Siempre izquierda.»
- **Fase 2:** «Once páginas. En la nueve lo digo claro.» · «Siete a cuatro. Conté dos veces.»
- **Fase 3:** «Lo sabía. Lo sabía y me fui a cenar.» · «Había pescado.»

**Reconocerla** (`act2.olmedo.rested`; requiere el segundo informe):

> **Orin [R]:** Ingeniera, tengo aquí su segundo informe. El del pozo.
> **Olmedo [S]:** ¿Cuánto tardaron en leerlo?
> **Orin [R]:** Veintinueve años.
> **Olmedo [S]:** Entonces no estaba mal hecho.

**Rematarla** (`act2.olmedo.finished`): «No importa. Ya sabía cómo acababa.»

**Al caer:** voces libres. Durante un minuto la radio se llena de gente que se despide de personas distintas, cada una por su lado. Nadie te habla a ti.

### El primer eco

Usa tus datos: tu clase, dónde moriste, qué juraste. Línea fija antes del jefe **[S]**: «Caíste en el puente. Yo también estaba.» Si contestas dos veces en el acto (`act2.echo.fed`), en el Acto 3 empieza hablando ya con tu voz desde la primera sala.

### Hechos menores

`act2.nadir.joined`, `act2.yield.found` (la tabla de rendimiento), `act2.joke.found`, `act2.rian.rested` / `act2.rian.finished`.

---

## Acto 3. Ciudadela del Velo

**Pregunta:** ¿sigue siendo él? **La Grieta grabó aquí:** versiones mal recordadas de ti.

### El lugar

El archivo principal de los Continuistas: agujas de vidrio colgadas boca abajo sobre un vacío de escarcha. **Luz:** azul de amanecer que nunca avanza. **Sonido:** tus pasos, medio segundo antes que tú. **Olor:** ninguno. Es lo primero que nota la gente. **Hitos:** Observatorio Helado, Salón de Prismas, Claustro del Silencio (hospital de campaña del Año 21), Cúpula del Velo.

### Beats

1. **La conversación adelantada.** Oyes a Kael decir una frase. Tres salas después la dice.
2. **Salas que te recuerdan mal.** La compuerta del Acto 1 con la decisión contraria. Tu aliado te da las gracias por algo que no hiciste.
3. **Anhel.** Está sentado con un farol, hablando con un eco sobre sombreros.
4. **Mara confiesa** lo de Julio Ferrán (`act3.mara.confessed`).
5. **El primer eco se presenta** (`act3.echo.revealed`).
6. **La lista.** Dos copias, dos letras: la de Seren y la de Vex.
7. **Nera.**
8. **Soberano.**

**Escena: la sala adelantada.** El protagonista entra en un salón vacío. Voces sin cuerpo:

> **Kael [C]:** No la lleve. Hable con Orin primero.
> **Orin [C]:** No le has preguntado a ella.
> *(Silencio. Dos golpes de micrófono que no has dado.)*

Más tarde Kael dice su frase con otra palabra: «No la lleve. Hable **antes** con Orin.» La diferencia es la pista: fue un ensayo, no una profecía.

**Escena: el primer eco.** Un espejo sin reflejo. Tu silueta aparece a tu lado, no enfrente.

> **Eco [C], con tu voz:** Tú despertaste. Yo no.
> **Eco:** Me acuerdo del muro. De la mano que solté para empujar a aquella persona. ¿Tú también?
> *(Dos golpes / silencio.)*
> **Si contestas:** Bien. Entonces fue verdad.
> **Si callas:** Claro. Mara te dijo que no contestaras. A mí también me lo dijo.
> **Eco:** Dije cuatro. Nadie me contó.

Es la primera vez que no miente.

### La decisión: Nera

Nera está en la Cúpula, midiendo la misma puerta. No pide que la liberen.

> **Nera [S]:** ¿Vienes a medir? Ya está medida.
> **Orin [R], por radio:** Nera. Soy yo.
> **Nera [S]:** Llévame al Trono. Allí nadie se cae.
> **Orin [R]:** ...Eso no es suyo. Ella nunca pedía que la llevaran.

| Opción | Hecho | Coste | Más adelante |
|---|---|---|---|
| **Llevarla** | `act3.nera.delivered` | El Arquitecto gana una voz | Orin canta bajito. En el 5 la oyes contar un chiste que solo sabía su hermano. |
| **Reconocerla** | `act3.nera.rested` | Orin tiene que decir en voz alta que la primera medida estaba bien | Orin duerme. Pierdes su aviso de las tres de la mañana. |
| **Cortar su acceso** | `act3.nera.severed` | Ella se queda sin nadie que le conteste | Orin a salvo, seco, exacto. En el 5 te da las gracias o no llega a dártelas. |

**Si la reconoces:**

> **Orin [R]:** Te pedí una medida más. La primera estaba bien.
> **Nera [S]:** Ya lo sabía. Por eso me reía.
> **Nera [S]:** El norte lo torciste tú. Estabas estornudando.

### Soberano de Vidrio

Es tú sin una sola duda. Tiene tu clase y tus armas, y repite tus combates sin fallar. **Es la única excepción entre los jefes: no hay nadie dentro.** Es un ensayo, el más caro que la Grieta ha hecho. Si intentas reconocerlo, la placa sale en blanco y el primer eco dice **[C]**: «Ese no soy yo. Tampoco tú.»

- **Fase 1 [C]:** «Yo habría cerrado antes.» (o «Yo habría aguantado.»: siempre lo contrario de lo que hiciste).
- **Fase 2 [C]:** «Los salvé a todos. Mira.» Los espejos muestran a tu escuadra completa, quieta.
- **Fase 3 [C]:** «Nunca me tembló la mano.» Gana quien rompe su propia costumbre: la rutina del jugador es lo que mejor bloquea.

**Al caer:** todos los cristales muestran la misma sala vacía, con una mesa y dos sillas. Mara **[R]**: «¿Quién ha vuelto?» Es una pregunta de verdad.

### Hechos menores

`act3.anhel.joined`, `act3.veyra.parley`, `act3.seren.told` / `act3.seren.shielded`.

---

## Acto 4. Territorio de las Cenizas

**Pregunta:** ¿por qué sigues peleando? **La Grieta grabó aquí:** una escuadra esperando relevo.

### El lugar

Lo que fue Salinar: maíz negro en hileras rectas, una carretera vacía y otra llena de cosas que la gente soltó. La lluvia corroe y no para. **Luz:** gris verdoso, con un punto naranja en el depósito, que no se apaga. **Sonido:** lluvia sobre cascos. A ratos, sobre cascos que no están. **Olor:** grano mojado y cobre. **Hitos:** Trinchera de los Caídos, Refinería Plagada, Bastión de Ceniza (el puesto de Kael), Cráter del Eclipse, el Tribunal (máquina namar desenterrada por las bombas).

### Beats

1. **Kael baja contigo.** Camina hasta el tercer poste. «Hasta aquí llegué la última vez.»
2. **Guerra viva.** Pacto, Marea y Vigilia pelean por el depósito. Hay heridos de los tres. Se les puede dejar pasar.
3. **Los tres avisos** del primer eco.
4. **El Mariscal**, vivo y harto.
5. **Kael cuenta el kilómetro nueve** (`act4.kael.confessed`).
6. **Los nueve.**
7. **Ada.**

**Los tres avisos.** Todos son verdad. Creer dos o más escribe `act4.echo.believed`; menos, `act4.echo.ignored`.

| Aviso **[C]** | Si lo crees | Si no |
|---|---|---|
| «La refinería canta en la segunda válvula. No entres por ahí.» | Rodeas el Coro de la Matriarca | Entras en mitad de su canto |
| «El Mariscal no va a disparar primero. Tiene la mano mala.» | Puedes hablar con él | Pelea |
| «Esa no es la voz de Kael. Respira igual que yo.» | Evitas una emboscada de Portavoces | Pierdes a un soldado de línea |

Cómo lo sabe: por la radio de las Cenizas, que está llena de ecos que hablan entre sí. Lo dice si se le deja hablar.

**El Mariscal de Ceniza. Goran Leal**, 58, vivo. Desertó de tres ejércitos: el Pacto, la Marea y los Guardianes. Cobra peaje a los que huyen y con el peaje compra filtros para los que no pueden pagarlo. «He desertado tres veces y siempre por lo mismo: me pidieron que contara a los muertos por lo que rendían.» Perdonarlo escribe `act4.leal.spared`, y en el Acto 5 sus filtros sostienen a tu gente.

**Escena: el kilómetro nueve.** Kael, bajo el poste, sin que nadie le pregunte.

> **Kael [R]:** En el Bastión llegamos a las cinco y doce. Salimos a las once.
> **Kael [R]:** Son seis horas de camino para cuarenta minutos. Pregunté dos veces.
> **Kael [R]:** Rivas quería ir a pie. Le dije que las órdenes eran esperar.
> **Kael [R]:** Cuatro años después le dije que volvía al amanecer. Y me creyó. Eso es lo que no... Eso es todo.

### La decisión: los nueve

Ocho soldados formados y un hueco para el sargento, que está en el depósito. Los cascos llevan tres años bajo la lluvia y siguen rectos.

> **Ciro Vela [S]:** ¿Es usted el relevo?

| Opción | Hecho | Coste | Más adelante |
|---|---|---|---|
| **Relevarlos uno a uno** | `act4.watch.relieved` | Nueve reconocimientos, bajo ataque. No estarán al final | Nueve nombres en el Muro. Kael se quita el auricular. |
| **Alistarlos** | `act4.watch.enlisted` | Son conscientes. Uno pregunta cuánto falta | Un ejército en el Trono. Kael vuelve a mandarlos y no te mira. |
| **Mentirles** | `act4.watch.deceived` | «El relevo viene de camino.» | Paz breve. Siguen montando guardia. En el epílogo, siguen. |

**Recuerdos verdaderos de los ocho**, repartidos por el acto: Ciro Vela, *«Llevabas las cartas de los demás para que no se mojaran.»* Inés Abarca, *«Le pusiste nombre a la ametralladora: Paciencia.»* Dov Salcedo, *«Dormías de pie y lo negabas.»* Marta Quiroga, *«Contabas los niños que pasaban. Eran doscientos seis.»* Pavel Ríos, *«Pediste perdón a la vaca.»* Lucio Amaya, *«No sabías nadar en un mundo sin mar, y te daba vergüenza.»* Noor Castell, *«Cambiaste tu turno para ver la lluvia.»* Julián Peña, *«Era tu primer día.»*

### Serafín de Ceniza: Ada Rivas

En lo alto del depósito ardiendo, con los faroles de la escuadra fundidos a la espalda en forma de alas. Es un duelo sin rabia.

- **Fase 1 [S]:** «¿Quién vive?» · «Más cerca. No lo oigo por la lluvia.»
- **Fase 2 [S]:** «Escuadra en su puesto. Falta usted.» · «Dijo al amanecer.»
- **Fase 3 [S]:** «¿Por qué tardó tanto?»

Desde la fase 3 no hay música. Pregunta, espera y ataca. Kael abre canal en cada pregunta: se le oye respirar y no habla.

**Reconocerla** (`act4.ada.rested`):

> **Kael [R]:** Porque salieron por la otra carretera, sargento.
> **Kael [R]:** Mil ciento cuarenta. Usted los iluminó.
> **Ada [S]:** ¿Todos?
> **Kael [R]:** Conté todos.
> **Ada [S]:** Entonces no tardó tanto.

**Rematarla** (`act4.ada.finished`): «Ya viene. Lo oigo. Ya viene.» Kael no habla en lo que queda de acto.

**La última orden** (`act4.kael.unheard`, si están relevados). Kael se quita el auricular y lo deja sobre el poste. **[R]**: «Se acabó. Pueden descansar.» Nadie responde. La lluvia sigue; ya no suena sobre cascos. **Si Kael no puede hacerlo** (no reconociste a Ada, o los alistaste), das tú el relevo grabando los nueve nombres.

**Anhel.** Si los relevaste, no vuelve a encender el farol: «Podemos recordar sin verlos.» Si los alistaste o les mentiste, alguien tiene que decir sus nombres, y se pone él en el hueco del sargento con el farol en alto. Ocho nombres, y los muertos del cráter van hacia la luz. Si aguanta: «El doscientos doce lo dejo en blanco. Que se note que falta alguien» (`act4.anhel.heard`). Si nadie lo cubre, si te vas o si se lo pides, se queda: «Doscientos doce, Anhel. Así no queda hueco.»

**La torre.** En el último asalto del Depósito le dan a una pata de la torre con **Nadir** arriba. «Si bajo, que sea porque me relevan.» Baja si alguien la releva al pie o si la sala se gana a tiempo (`act4.nadir.relieved`). Si no, cae con ella.

**Quien cae** queda en `fallenAllies` y se borra que se había unido: ningún acto lo da por vivo.

---

## Acto 5. El Trono del Fin

**Pregunta:** ¿puedes dejar ir? **La Grieta grabó aquí:** todo lo que perdiste.

### El lugar

El nodo central namar. No hay ruinas: está impecable, con la luz encendida. **Luz:** cálida, de casa ajena a la hora de cenar. **Sonido:** cubiertos. **Olor:** el de la comida que más te gustaba, y es distinto para cada personaje que lo comenta. **Hitos:** Puente de la Convergencia, Salón de Juramentos, Atrio del Vacío (la campana del Bastión sigue sonando aquí), el Trono, que es la cabecera de una mesa larga.

### Beats

1. **La antesala.** Llegan quienes salvaste, cada cual con lo suyo: Brun con la lista, Candela con pan, Leal con filtros, los setenta aprendices del pozo.
2. **Tres ejércitos.** Sarmiento quiere la instalación encendida. Orrem Dal quiere que Ishune abra la Voz de Paso. Veyra quiere impedirlo.
3. **Ishune.** Rescatarla (`act5.ishune.freed`) o no llegar.
4. **El Campanero Hueco**, en el Atrio.
5. **La Pretoriana**, Marga Soler: la silla vacía de Voss. Guarda la puerta porque no quiere entrar.
6. **La mesa.**
7. **El primer eco pide su turno.**
8. **El final.**

**Orrem Dal**, si llega a abrir: «Llevamos generaciones llamándolos. Contesten.» Contestan. Nueve millones, a la vez. Entiende en ese momento qué fue la Grieta, y es él quien pide que cierren.

### La mesa

Voss se levanta para apartarte la silla. Hay platos servidos. Están los que gastaste, los que remataste, los que no llegaste a conocer.

> **Voss [C]:** Pasa. Se está enfriando.
> **Voss [C]:** No hace falta que hables. Ya me han dicho que no hablas.

Cada sitio ocupado dice una frase. Ejemplos por hecho:

| Hecho | Quién | Línea **[C]** |
|---|---|---|
| Ilsa gastada | Ilsa | «Siéntate, que ya cierro yo.» |
| Teo gastado | Teo | «Te guardé sitio. Este es de mi hermano. El otro.» |
| `act1.gate.preserved` | Una mujer del fondo | «Somos veintitrés. Caben.» |
| `act1.lia.finished` | Lía | «Estaba abierto.» |
| `act3.nera.delivered` | Nera | «¿Ves? Nadie se cae.» |
| `act4.watch.enlisted` | Ada | «¿Ahora sí es la hora?» |
| **Nadie perdido** | Voss | «Están todos fuera, esperándote. Vivos. Qué suerte. Haz que se queden así.» |

Esa última variante es la más peligrosa: a quien no perdió a nadie le ofrece no perderlos nunca. Las sillas llevan ya los nombres de tus vivos.

### Arquitecto del Abismo: Ilyan Voss

- **Fase 1. La cena.** Pelea sin levantar la voz, como quien recoge platos. «Con cuidado. Hay gente comiendo.» · «¿Tienes frío?»
- **Fase 2. Las sillas.** Llama a los sentados para que te cierren el paso. Reconocer a uno en combate deja su silla vacía y Voss pierde ese ataque. «Marga, díselo tú. ...Marga dice que te quedes.»
- **Fase 3. Solo.** Sin nadie que conteste por él. «Discutían. Todas las noches. Lo arreglé.» · «No sé qué decían. Hace mucho que no sé qué decían.»

**La cinta.** Si encontraste la grabación del Voss vivo (`act5.tape.found`), suena al empezar la fase 3. Él la oye por primera vez:

> «No te pido que salves a los muertos. Te pido que no hagas lo que yo hice.»
> **Voss [C]:** ...Ese era yo.

### El primer eco pide su turno

Con Voss vencido y antes de decidir. No hay espejo. Se sienta a tu lado en el suelo.

> **Eco [C]:** No quiero tu cuerpo. Quiero una mañana.
> **Eco [C]:** Tú has tenido un montón. Casi todas las has pasado abajo conmigo.
> **Si `act4.echo.believed`:** Me creíste dos veces. Nadie me había creído ni una.
> **Si `act4.echo.ignored`:** Te dije la verdad y no te sirvió. Lo entiendo. Yo tampoco me habría creído.

### Hechos para el libro

**Grupos exclusivos propuestos**, además de los tres que ya existen: `act1.montes.{relieved,finished}`, `act2.forge.{burning,doused,rekindled}`, `act2.rian.{rested,finished}`, `act2.olmedo.{rested,finished}`, `act3.nera.{delivered,rested,severed}`, `act3.seren.{told,shielded}`, `act4.watch.{relieved,enlisted,deceived}`, `act4.ada.{rested,finished}`, `act4.echo.{believed,ignored}` y los cinco `end.*`. Quién vive, quién cayó y quién descansa ya se guarda en `savedAllies`, `fallenAllies` y `restedNames`: no se duplica como hecho.

---

## Los cinco finales

No hay barra de bien y mal. El juego cuenta a quién salvaste, a quién gastaste y a cuántos reconociste. Los finales disponibles se muestran sin decir su nombre; La Cuenta solo aparece si se cumple.

### 1. La Mesa — `end.table.taken`

**Condición:** siempre. Te sientas. Todos hablan a la vez, como en casa. Ilsa pide la sal. Teo cuenta el chiste, bien. Te ríes sin sonido. Teo cuenta el chiste, bien. Ilsa pide la sal.

**Última línea [C], Voss:** «¿Ves? No falta nadie.» La cámara retrocede: hay una silla nueva con un nombre que el jugador reconoce, porque lo escribió al crear su personaje.

### 2. El Silencio — `end.silence.chosen`

**Condición:** siempre. Rompes el Péndulo central. La red se apaga desde los bordes. Se oyen despedidas cortadas a media palabra, luego lámparas que se apagan en siete colonias, luego nada. Tu corazón llevaba tiempo latiendo con esa corriente.

**Última línea [R], Mara, por una radio que ya no recibe:** «Si me oyes, contesta.» Quince segundos. Es la primera frase del juego.

### 3. El Relevo — `end.relief.echo_wakes` / `end.relief.echo_stays`

**Condición:** `act4.echo.believed`. Alguien tiene que quedarse escuchando para que la red se cierre sin romperse. Eliges quién.

- **Despierta él.** Abre los ojos en la mesa de Mara. Respira: por primera vez, un aliento distinto. Mara pregunta «¿Quién ha vuelto?». Por toda respuesta, una mano busca el azúcar. **Última línea [R], quien despertó, después del primer sorbo de café:** «Está bueno.» Al otro lado de la radio, dos golpes.
- **Despiertas tú.** **Última línea [C], Eco:** «Vete. Te toca la mañana a ti.» A partir de entonces, dos golpes en la radio cada noche a la misma hora.

### 4. La Última Guardia — `end.lastwatch.held`

**Condición:** al menos dos aliados vivos y `act2.forge.rekindled`. Con otra fuente de energía, el Trono se puede cerrar a mano, desde dentro de la puerta, durante once minutos. La escuadra la sostiene. Es una escena jugable, no una cinemática. Mueren entre uno y tres de los tuyos según cómo se defienda. Los ecos se apagan sin nombre.

**Última línea [R], Kael:** «Número.» Contestan los que quedan. Donde falta alguien, Kael espera lo mismo que esperaría a un vivo y sigue.

### 5. La Cuenta (oculto) — `end.count.finished`

**Condición:** dieciocho o más Nombres descansados, entre ellos todos tus caídos, Lía, Nera o Rian, y Ada; `act4.echo.believed`; `act3.mara.confessed`. Alistar o engañar a los nueve lo cierra. **Propuesta de umbral**, a ajustar jugando: antes de llegar a Voss hay unos treinta Nombres posibles.

Brun despliega la lista sobre la mesa de Voss. Los vivos se turnan para leer. Cada nombre es una silla vacía. Voss los ve irse y pide, por primera vez con aliento irregular, que alguien le lea a él los suyos, porque no los recuerda bien. Se leen los catorce. La última es Marga.

> **Kael [R]:** Número.
> **Ilsa, o quien quede [R]:** Uno.
> **Teo, o quien quede [R]:** Dos.
> *(Dos golpes.)*
> **Eco [C]:** ...Cuatro.
> *(Silencio, tan largo como el del primer pase de lista.)*
> **Kael [R]:** Cuatro. Presente.
> **Eco [C]:** Presente.

No vuelve a hablar. Si Uno o Dos no están, Mara contesta por ellos y Kael no la corrige. Voss queda solo, con la mesa recogida. **Voss [C]:** «Qué tranquilo está esto.» Nadie le contesta y no se enfada.

**El último gesto.** Hub, madrugada, frente al Muro. Mara **[R]**: «¿A quién quieres que recordemos?» El jugador elige uno de los nombres que grabó. El protagonista respira **[R]** y lo dice. Fundido con el texto de ese nombre en pantalla. Es la única palabra que pronuncia en todo el juego.

### Epílogos

Se compone con una lámina por persona, en este orden, y solo aparecen las que correspondan.

| Quién | Variante |
|---|---|
| **Ilsa viva** | Una ventana, una silla ocupada, humo de pan. «Se le sigue quemando.» |
| **Ilsa descansada** | La silla sigue en la ventana. Mila se sienta en ella a leer. |
| **Ilsa rematada o sin descansar** | La silla está vuelta hacia la calle. |
| **Teo vivo** | Un cartel en la escuela de zapadores: «Se aceptan chistes. Se corrigen.» |
| **Teo descansado** | Dos vasos en la barra de una taberna sin puerta. |
| **Nadir viva** | Primera noche en una torre. Baja a las seis, cuando la relevan. |
| **Anhel vivo** | Una lista con el doscientos doce en blanco. |
| **Orin con Nera descansada** | Un mapa con el norte recto y una mancha de estornudo. |
| **Orin con Nera entregada** | Se marcha hacia el Trono con dos cantimploras. |
| **Kael** | Un auricular colgado de un poste. Ha dejado de llover, o no. |
| **Korvus** | Fuego en frío: una cuchara fea. Fuego encendido: rayas detrás del yunque, y una más. |
| **Vex y Seren** | Un contrato con la concordancia corregida. O una silla vacía en el archivo. |
| **Veyra e Ishune** | Dos tazas en una cubierta. Si Ishune no salió, un cordel sin nudos atado al poste de sal. |
| **Los nueve, engañados** | Lluvia. Siguen formados. «¿Es usted el relevo?» |
| **Amarra** | Lámparas encendidas, faroles de aceite o ventanas a oscuras según el Acto 2 y el final. |
| **Mara** | Seis camas. Siete en El Relevo. |
