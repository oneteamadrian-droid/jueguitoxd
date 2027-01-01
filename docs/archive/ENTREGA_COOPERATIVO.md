# El cooperativo, de verdad para dos

**Hecho** en dos PR (#187 y el siguiente), el 31 de diciembre. Medido al terminar: de a dos viene entre un 43 y un 51 % más de gente en cada acto.

Contrato escrito antes de programar, con el juego ya probado entre dos: un anfitrión y un invitado con su partida entera cada uno, el servidor de salas real en medio y nadie más que ellos tocando teclas (`src/core/coopRig/`). Un revisor sin contexto compara las pruebas, las capturas y el código con esta página.

La historia sigue siendo de una persona (`DECISIONES.md`): el anfitrión es Tres y quien entra es un soldado de su escuadra. Pero un soldado abre puertas, tira de palancas, cura, compra y escucha.

## Qué sentirá quien entra de invitado

- «Esto también es para mí»: se acerca a algo, ve el aviso y la tecla hace algo.
- «Es mi mano»: lo que abre se abre en su pantalla, suena en sus oídos y se queda en su bolsillo.
- «Eso no me toca»: ante lo que decide Tres, el juego se lo dice con una frase. Nunca se queda callado.
- «Nos estamos ahogando los dos»: ser dos no hace fácil nada.

## Lo que pasa hoy (medido el 30 de diciembre, `main` f608b94)

| Dónde | El anfitrión | El invitado |
| --- | --- | --- |
| Los 11 puestos de Amarra | Aviso y acción en todos | Ni aviso ni acción en ninguno, tampoco el portal ni el maniquí. [E] da un tajo al aire |
| Forja de campamento, santuario, evento, punto de viaje | Su ventana | Lo que abre él sale **en la pantalla del anfitrión**. No ve ninguna ventana ni puede votar en las que llevan voto |
| Volver a Amarra desde un refugio | Se vuelve | Se lleva a todos a casa con una tecla y sin preguntar |
| Atajos, máquinas de sala, vagón, heridos | Funcionan | Funcionan, pero el sonido y el aviso los recibe el otro. En los atajos y la forja, además, da un tajo |
| Marcas de historia (actos 1 a 5 e interludios) | Las ve | No ve ni la marca, ni a la persona que está ahí, ni el nombre de quien habla. Y si sostiene [E] a ciegas encima, **decide él**: hoy puede devolver o quedarse la lámpara del Pozo |
| Cura [H] | Cura | No hace nada, y no ve cuántas le quedan |
| Forja, taquilla y atributos | Se aplican. Y **pisan los del invitado** | Se quedan en su máquina: Tres no se entera, y pelea con lo que trajo a la sala |
| Subir de nivel | Sube | Pierde sus números y recibe los del anfitrión. No gana experiencia propia |
| Botín de una élite rival, de la apuesta y de los eventos | Se lo queda él | Nada, aunque la matara |
| Caer, que te levanten, caer los dos | Funciona | Funciona |
| Cortarse la conexión | Le esperan 45 s en la sala | Su sitio y su vida solo se guardan 15 s |

**Dificultad para dos: está a medias.** La sala de espera promete «+45 % de vida y dos más por sala». Medido en los cinco actos: los enemigos comunes salen con la misma vida que en solitario; en el Bastión ni siquiera hay más gente, y en los otros cuatro son unos dos más por sala. Lo que sí se cumple: el jefe tiene un 65 % más, todos se mueven un 5 % más rápido y uno más puede atacar a la vez. Dos personas disparan el doble contra un tercio más de gente: de a dos, hoy es más fácil. Se corrige en la segunda parte y **sin inflar vidas**, que es regla de la casa: la mitad más de gente por sala en los cinco actos, en oleadas cuando no caben a la vez, y el texto de la sala dirá lo que de verdad pasa.

## Una sola mano

**Cada acción lleva a quien la hace.** La tecla del anfitrión, la del invitado, el botón táctil y el mando pasan por la misma lista de cosas que se pueden tocar, en el mismo orden, con el jugador como dato. La regla vale para lo que se añada mañana:

1. Quien actúa es quien está delante. Se mide en la máquina del anfitrión: desde lejos no se toca nada.
2. Lo que suena y lo que se escribe le llega a quien actuó. Lo que le pasa al sitio lo oyen los dos.
3. Las ventanas de uno se abren en su pantalla y no paran al otro. Las del grupo se abren en las dos y se votan.
4. Lo que uno coge, el otro ya no lo puede coger.
5. Un objeto, una estación, una decisión o un sonido nuevos que no digan qué ocurre cuando los toca un invitado **no compilan o rompen una prueba**.

## Qué puede hacer el invitado

| Cosa | Invitado |
| --- | --- |
| Portal, maniquí | Sí. Salen cuando están los dos listos, o un momento después de que lo esté Tres |
| Forja, taquilla, vestuario | Sí, con lo suyo. Al salir pelea con lo que se ha puesto. La clase se elige antes de entrar, como hasta ahora |
| Tablón de contratos, mesa del cartógrafo | Los lee: son los de esta campaña. Los firma Tres |
| Muro de nombres, cuaderno de Reyes | Los lee tal como están en esta campaña. Corregir el informe es de Tres |
| Enfermería, mesa de Brun, plaza, mesa de escucha | Sí, y le contestan a él. La cama siete espera a Tres |
| Suministros, bendición de salida | Sí |
| Alijo de contrabando | No: se paga con lo que Tres tiene guardado en su partida |
| Forja de campamento | Sí, con sus propios usos y sus reliquias. Cada uno en su ventana, a la vez |
| Santuario, evento, pacto de riesgo | Se abren a los dos y se votan, como estaba pensado. Lo que da un evento se lo queda quien lo abrió |
| Punto de viaje, volver a Amarra, seguir camino | Lo activa y lo propone. Lo ordena Tres |
| Máquinas, atajos, vagón, lámparas, frenos y campana del Descenso, máquina de premios, altar, armas, herrero, curandero, puertas | Sí |
| Heridos, voces de la radio, ecos | Sí: atiende, saca a quien llama y dice nombres |
| Recuerdos, papeles, rastros | Sí, los recoge |
| Escenas | Las ve todas, con su nombre delante. Las salta Tres |
| **Decisiones de historia** | No. Las ve, lee las opciones y ve a Tres elegir |

**Cuál es una decisión de historia:** la marca que ofrece dos o más respuestas, o la que se contesta con golpes de radio. Una marca con una sola respuesta es un trabajo, y un trabajo lo hace cualquiera. Las excepciones se escriben en la propia escena.

**Cómo se le dice que no.** Una línea corta, solo a él, en la voz del narrador y sin candados: «Eso lo contesta Tres.» «El mapa lo firma Tres.» «Se lo dices a Tres con la cabeza.» No se repite más que cada pocos segundos.

## Su progreso

El invitado gana la experiencia de lo que mata el grupo, en su propia partida, y sube con sus números. El botín de una élite es de quien la derriba, y un jefe deja algo para cada uno. El oro del grupo sigue siendo común. No gana nada de la historia ni de la campaña ajena: ni hechos, ni contratos, ni regiones.

## Si se va o se le corta

Su sitio, su vida y sus armas esperan los mismos 45 segundos que espera la sala, y mientras tanto ninguna puerta ni voto depende de él. Si se va, la partida sigue. Si se va el anfitrión, termina para todos, como hoy. Entrar a una partida ya empezada sigue sin poderse: se entra desde la sala, antes de salir.

La campaña es la del anfitrión y se guarda en su máquina.

## Cómo pueden jugar dos hoy

El enlace de Vercel no sirve para cooperativo: solo publica la página y no tiene quien junte a los dos. Hoy hay una forma que funciona, en la misma red: un PC corre el juego (`npm run dev`, o la aplicación de escritorio con la red local abierta) y el otro entra con la dirección que sale en pantalla y el código de sala.

Para jugar por internet hace falta un servidor siempre encendido. No se monta en esta entrega porque depende de las cuentas del dueño:
1. **Render**, que ya está configurado en `render.yaml` y no despliega desde el 27 de diciembre: gratis, pero se duerme y tarda un minuto en despertar.
2. **Render de pago u otro parecido**: unos dólares al mes y siempre despierto.

## Las cinco preguntas de CANON

- **¿Ruido, vivo o Nombre?** El invitado es un vivo, soldado de línea.
- **¿Qué grabó la Grieta aquí?** Nada nuevo.
- **¿Qué hecho lee o escribe?** Ninguno nuevo. Al contrario: deja de poder escribir los de otro.
- **¿Cómo se oye?** Cada uno oye su mano. Los golpes de radio que contestan a alguien son solo de Tres.
- **¿Rompe alguna regla?** No. Hoy se rompía una: los invitados decidían.

## Lo que no se puede perder

- Nada se ablanda. En solitario, la dificultad es la misma enemigo por enemigo; de a dos, sube.
- En solitario no cambia nada de lo que se ve, se oye ni se guarda.
- Las partidas anteriores cargan.
- La versión del protocolo sube (`1.11` con la primera parte, `1.12` con la segunda): dos juegos de distinta versión no entran juntos y lo dicen.
- El anfitrión nunca se fía: lo que pide el invitado se comprueba en su máquina, con límite de frecuencia y solo de lo permitido.
- Fuera: el servidor de internet, los cinco finales, los epílogos y sus hechos.

## Cómo se comprueba

Dos partidas enteras con el servidor real en medio, en cada acto y en Amarra. Para cada cosa que se puede tocar: el invitado ve el aviso, la usa, y la ventana, el sonido y el aviso son suyos; los dos a la vez no la cogen dos veces; desde lejos no pasa nada; lo de Tres se le niega con una frase. También caer, levantarse, cambiar de acto, guardar, cortarse a mitad y volver, e irse. Una partida guardada antes de esta entrega carga. **No se puede comprobar aquí:** dos equipos de verdad con su red, el mando y el táctil del invitado, y si de a dos se siente igual de duro.

Se entrega en dos partes: primero todo lo que se toca; después el progreso, la dificultad para dos, los sonidos que faltan y la reconexión.
