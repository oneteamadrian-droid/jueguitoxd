# Bestiario

> **English note.** Every enemy archetype and boss that exists in the code, by id, with the recording it is. Silhouettes follow `docs/art/VISUAL_BIBLE.md` (Noise: wedges and spikes, no face; Names: human figure with a gap). Per-act families for acts 2 to 5 reuse existing archetypes with a new recording; new bodies are marked **Propuesta**.

## Cómo se lee un enemigo

- **Ruido:** repite un gesto. Lo aprendes porque siempre es el mismo. No tiene cara, no se queja al caer; se corta, como un disco.
- **Coro:** varias personas que murieron agarradas y se grabaron juntas. Se mueve como una sola cosa y habla en desorden. Dentro hay Nombres: se deshace soltándolos, y pierde fuerza con cada uno.
- **Máquina namar:** no es un eco ni está viva. Hace su trabajo. No odia, no improvisa y no se la puede reconocer; se la puede parar.
- **Nombre:** alguien. Placa, cara, hueco en el cuerpo.

## Ruido del Acto 1: la guarnición del Bastión

Cada cuerpo es un puesto del muro repitiendo su instrucción.

| Id | Nombre en ficción | Qué grabó la Grieta | Silueta | Sonido | Cómo se lee |
|---|---|---|---|---|---|
| `feinter` | Recluta de Instrucción | El ejercicio de esgrima del patio, incluida la finta que corregía el instructor | Cuña baja, un hombro adelantado | Bota que pisa dos veces | Amaga y vuelve; tras la segunda pisada ataca de verdad |
| `sniper` | Vigía de Torre | El puesto de tirador, conteniendo el pulso | Vertical fina con un brazo larguísimo | Un clic de seguro y silencio | El haz tiembla justo antes de disparar |
| `lancer` | Lancero de Compuerta | La carga para despejar la puerta | Flecha tumbada | Metal arrastrado que acelera | Sale en línea recta y no sabe girar |
| `bulwark` | Muro de Escudos | Tres soldados turnándose un escudo | Bloque ancho, seis pies | Respiración de esfuerzo sin aire | Protege a quien va detrás: hay que rodear |
| `swarmer` | Los del Volante | Manos empujando a la vez para cerrar | Racimo bajo de púas | Golpes desacompasados en chapa | Van en grupo y se frenan si se separan |
| `zigzag` | Mensajero de Trinchera | El que cruzaba el patio bajo fuego llevando un parte | Línea quebrada | Papel mojado | Cambia de lado a intervalos exactos |
| `mortar` | Batería de Patio | La tabla de tiro, leída en voz alta | Trípode | Números sin voz: tres golpes, pausa, tres | Dispara donde estarás si no cambias |
| `aegis_lancer` | Baluarte | El primero en salir cuando se abrió la puerta | Puerta con piernas | Eco metálico de 140° | El escudo solo mira a un sitio |
| `rift_siphon` | Canalizador | El radiotelegrafista manteniendo dos líneas abiertas | Huso con dos hilos | Portadora continua | Corta el hilo o deja sin apoyo a dos |
| `cinder_mortar` | Artillero | Un sirviente que siguió cargando sin que nadie disparara | Joroba con tubo | Casquillo que rueda | Deja brasas donde te gustaría pasar |
| `phase_stalker` | Cazador | La patrulla que volvía de noche y no quería ser vista | Rombo que se apaga | Hierba pisada donde no hay hierba | El rastro en el suelo dice adónde va |
| `null_sentinel` | Supresor | La orden de silencio de radio | Anillo con ojo | Absorbe el sonido: baja la música cerca | Te quita recursos, no vida |
| `volatile_husk` | Disruptor | Quien corría con la carga puesta | Mochila con piernas | Mecha | Explota también contra los suyos |
| `camillero` | Camillero | Dos camilleros recogiendo a los caídos del patio | Dos batas sucias unidas por una camilla con bulto | Pasos a destiempo y madera que cruje | No ataca; recoge a los caídos y los devuelve de pie |

**Afijos de élite.** Un élite es el mismo gesto grabado más veces. *Eco de Muerte* es la única parte que se grabó dos veces: el final.

### Uno distinto por acto

En cada acto hay un cuerpo que no sigue las reglas de un soldado.

- **Camillero** (`camillero`, Acto 1). Dos batas sucias de campaña unidas por una camilla con un bulto cubierto; sin cara, una sola rendija. Recoge a los caídos y los devuelve de pie; no ataca a nadie.
- **Vertido** (`vertido`, Acto 2). Un fundidor cuyo torso es un derrame de escoria. Caliente, quema el suelo; si recibe fuego seguido se endurece hasta quedarse en estatua gris con los brazos en alto, y entonces se rompe de un golpe.
- **Zurdo** (`zurdo`, Acto 3). Copia tuya con el fusil en la mano izquierda, los botones en el lado contrario y una placa lisa donde debería ir la cara. Repite tus pasos en espejo y dispara cuando disparas.
- **Quieto** (`quieto`, Acto 4). Cuerpo alto y delgado cubierto de ceniza como yeso, brazos hasta las rodillas y cabeza ladeada. No se mueve ni respira mientras lo apuntas; cuando avanza, el yeso se abre mostrando negro.
- **Comensal** (`comensal`, Acto 5). Invitado con ropa formal gastada, una silla y una servilleta. Camina tranquilo con la silla al costado y no hace nada si no lo tocas; si hieres a uno, alzan la silla como garrote y se levantan todos.

### Resonantes

**Repetidor** (`resonante_repetidor`). Una frase que se quedó sin terminar: «...cierra la...». Puede llevar un Nombre. **Silueta:** persona con el pecho abierto como un altavoz. **Sonido:** la misma frase, cada vez con más volumen. **Lectura:** se clava, carga y se le puede cortar. Interrumpirlo es dejarlo sin aire; reconocerlo es terminarle la frase.

**Portavoz** (`resonante_portavoz`). No tiene voz propia: usa la última que oyó por radio. **Silueta:** copia una figura humana con una máscara que se parte por la mitad. **Sonido:** una voz querida, **[S]** con Presión baja, **[C]** con Presión alta. **Lectura:** parpadeo cian a violeta, aliento ausente, y nunca dice un dato que tú no hayas dado antes por radio.

## Familias por acto

| Acto | Quién fue | Archetipos firma | Qué cambia en la lectura |
|---|---|---|---|
| **2. Los de la colada** | Fundidores, y las voces a medio fundir que intentan salir del metal | `mortar`, `censor` (Capataz de Línea: marca el suelo por donde no se pasa), `bulwark`, `aegis_warden` (Jefe de Turno: cubre a los suyos), `cinder_mortar` | Los cuerpos se enfrían: rojo rápido, negro lento. Apagarlos con agua los deja quietos |
| **3. Los mal recordados** | Tú y tu gente, copiados con errores | `blinker` (el paso que no diste), `rift_weaver`, `harrier` (la retirada que repites siempre), `sniper` | Llevan un detalle equivocado: el escudo en el otro brazo, una placa ajena. Quien se fija sabe cuál va a fallar |
| **4. Los del grano** | Cosechadores, soldados de tres ejércitos y perros | `harrier`, `aegis_warden`, `censor`, `mortar`, `volatile_husk` | Hay **vivos** mezclados. Los vivos se cubren de la lluvia; el Ruido no |
| **5. Los invitados** | Un poco de todos los actos, limpios y bien vestidos | Todos, en parejas | Caminan sin prisa y se apartan si no atacas. Es lo que da miedo |

**Región II, Sagrario Voltaico:** `arc_weaver` (Tejedor de Arco) es una cuadrilla que tendía cable; `chrono_bulwark` (Baluarte Crono), una puerta namar que aprendió a caminar. El Sagrario es una central de la red, en paralelo al Acto 2.

**Mascotas.** El Mastín de Acero, el Dron Nocturno y el Núcleo Criogénico son máquinas. No llevan a nadie dentro. Teo lo pregunta siempre.

## Guardianes de tramo

| Acto | Nombre | Qué es |
|---|---|---|
| 1 | Capataz de Brecha | El soldador que cerró la grieta del muro desde el lado malo. Nombre: **Saturnino Oca**. Recuerdo: *«Soldaste por dentro y te quedaste fuera.»* |
| 2 | Certificador del Horno | El inspector que certificaba lámparas. Pide papeles antes de atacar. Nombre: **Leandro Bas**. |
| 3 | Centinela Refractario | Un ensayo de Montes que nunca dio la orden. Ruido |
| 4 | Mariscal de Ceniza | **Vivo.** Goran Leal, desertor de tres ejércitos |
| 5 | La Silla Vacía | **Marga Soler**, la silla que no contesta. |

## Jefes

### Los cinco de acto

Diálogo y fases en [`ACTS.md`](ACTS.md).

| Id | Jefe | Quién | Silueta | Sonido |
|---|---|---|---|---|
| `iron_warden` | Centinela de Hierro | Cap. Elvira Montes en la máquina del muro | Torre con una sola mano humana, sobre una palanca | Pistón, pausa, pistón |
| `sigil_oracle` | Oráculo Sigilista | Berta Olmedo | Figura sentada rodeada de reglas de cálculo | Lápiz sobre papel |
| `glass_sovereign` | Soberano de Vidrio | Nadie: tu ensayo | Tú, con los bordes demasiado limpios | Tus pasos, antes |
| `cinder_seraph` | Serafín de Ceniza | Sargento Ada Rivas | Alas hechas de faroles | Alguien que silba mal |
| `abyss_architect` | Arquitecto del Abismo | Sargento Ilyan Voss | Hombre en mangas de camisa | Cubiertos |

### Los que no tenían lugar

**Madre Necrótica** (`necrotic_hive`). **Coro.** Acto 3, Claustro del Silencio. Un hospital de campaña del Año 21: cuarenta y una camas y una enfermera, **Clara Bruned**, que prometió no dejar a nadie sin compañía. Cuando falló la calefacción juntaron las camas. **Silueta:** camas empujadas en círculo, muchos brazos hacia dentro. **Sonido:** alguien chista para que duerman. Los nodos son camas que se separan e intentan volver.
Líneas **[S]**: «Bajen la voz. Hay gente durmiendo.» · «No se levante. No está en condiciones.» · «Falta uno. Cuenten otra vez.»
Se deshace nombrando a Clara: *«No te fuiste cuando acabó tu turno.»*

**La Tejedora de Mareas** (`rift_weaver`, jefa). **Coro sahri.** Acto 3, borde inferior de la Ciudadela. Trescientos fieles de la Marea bajaron a la Grieta atados a una misma cuerda para traer de vuelta a los suyos. **Silueta:** cuerdas tensas en forma de mujer enorme; solo se ven manos en los nudos. **Sonido:** un canto de arrastre, respiración larga y doble que nunca llega a la segunda nota.
Líneas **[S]**: «Tira. Ya pesa menos.» · «No sueltes. Hay alguien al otro lado.» · «Era nuestro propio peso.»
No se la mata: se corta la cuerda en el orden en que se ataron. Primer nombre: **Dalé**, que fue delante. *«Fuiste la primera en bajar y la que más miedo tenía.»*

**Matriarca del Llanto** (`blight_matriarch`). **Coro.** Acto 4, Refinería Plagada. Cuarenta trabajadoras encerradas al pasar la nube, que cantaban por el intercomunicador para que las encontraran. Kael oyó el canto. Eligió la carretera. **Silueta:** una campana de voces, con bocas de tubería. **Sonido:** una canción de siega en canon; siempre falta la misma entrada.
Líneas **[S]**: «Más alto. No nos oyen.» · «Segunda estrofa. Todas.» · «¿Alguien está escribiendo los nombres?»
Entrar en la entrada que falta (dos golpes, a tiempo) la calma. Nombre: **Rosario Teide**, la que llevaba el compás. *«Alguien los estaba escribiendo.»*

**Juez Voltaico** (`voltaic_judge`). **Máquina namar.** Acto 4, el Tribunal. Decide si un patrón es apto. Con tres ejércitos muertos encima, lleva tres años juzgando sin cola. A ti te juzga dos veces, porque detecta dos patrones. **Silueta:** balanza con un solo plato. **Sonido:** zumbido que sube de tono con cada pregunta.
Líneas, leídas como un formulario: «Patrón uno: apto.» · «Patrón dos: apto.» · «Error. Un cuerpo.» · «Elija el solicitante.»

**Péndulo de Obsidiana** (`obsidian_pendulum`). **Máquina namar.** Acto 1, debajo de la Galería de Pistones; el Pacto levantó el muro encima sin preguntar qué hacía tic. Medía el hueco entre el último aliento y la quietud. Aquella noche trabajó trescientas doce veces seguidas. **Silueta:** hoja negra entre dos bancos vacíos. **Sonido:** tu propio pulso, y luego un compás que intenta igualarlo.
No habla. Sustituye sus frases por lecturas en pantalla: «Intervalo: 4 min 11 s. Incompleto.» Es la primera pista de lo que te pasó.

**Tirano de Ceniza** (`ashen_tyrant`). **Nombre: capitán Lázaro Ibarra.** Acto 2, cámara de colada sellada. En el Año 24 la cámara se inundó de metal. Cerró con llave y se quedó dentro con su turno para que no se perdiera la colada: once hombres y una orden de producción. **Silueta:** alto, con llaves clavadas en la espalda como lanzas. **Sonido:** un llavero.
Líneas **[S]**: «De aquí no sale nadie hasta el cambio de turno.» · «¿Quién ha pedido permiso?» · «El turno sale completo. Completo, he dicho.»
Recuerdo: *«La llave la tenías en la mano y no la encontrabas.»* No es un monstruo. Tenía miedo de que lo despidieran.

**El Campanero Hueco** (`mithrix_colossus`). **Nombre: Baltasar Nogué**, campanero del Bastión. Acto 5, Atrio del Vacío. Tocó a relevo toda la noche del Año 33 y la torre cayó dentro de la Grieta con él. Por eso en el Acto 1 falta la campana y en el Trono se oye. **Silueta:** campana con piernas; dentro, el hueco de una persona. **Sonido:** la campana, cada vez más despacio.
Líneas, las actuales sirven: «Última campanada. Que nadie falte en la puerta.» · nuevas: «Vienen. Si dejo de tocar, no saben adónde.» · «¿Ya están? ¿Puedo parar?»
Recuerdo: *«El relevo te oyó desde el kilómetro nueve.»* Lo dice Kael.

**El Maestro de Hornada** (`crucible_architect`). **Nombre: Anselmo Ferro**, maestro de Korvus. Jefe de región, Corona del Crisol. No ha dejado apagar el fuego desde el Año 26. **Silueta:** delantal como una puerta de horno. **Sonido:** fuelle.
Líneas **[S]**: «A los pilares. Que yo no miro dónde vierto.» · «Hornada abierta. No me la enfríen.» · «Tres golpes y al agua. ¿Quién te enseñó a ti?»
Recuerdo, solo Korvus: *«No lo apagué, maestro. Ya puede sentarse.»* Si apagaste el Crisol, la frase cambia: *«Lo apagué yo, maestro. No pasó nada.»*

**La Soberana del Éter** (`aether_sovereign`). **Nombre namar: Naheru**, la Primera Voluntaria. Jefa del Sagrario Voltaico. Se grabó sana para demostrar que no dolía y lleva milenios sin admitir que sí. **Silueta:** altísima, sentada en un banco para dos. **Sonido:** una sola nota larga, afinada a la fuerza.
Líneas **[C]**, primer aliento copiado de la historia: «No duele. Anótelo.» · «Están a salvo. Les pregunto cada día.» · «Siéntese. El otro lado del banco está libre.»
Recuerdo, solo si Ishune vive o encuentras las tablillas de Sehet: *«Guardé tu sitio. No me grabé.»*
