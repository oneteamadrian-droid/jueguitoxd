# Jugabilidad: cada sala pide otra cosa

El combate es brutal y exigente, pero no constante. El juego varía cuatro cosas: con qué disparas, cuántos vienen, cuánto ves y si hay que pelear. Los números de esta página son puntos de partida y se ajustan jugando.

## Un encuentro es una escena

El combate no es un bucle corto que se repite. Cada encuentro tiene tres tiempos y deja algo distinto de lo que había.

| Tiempo | Qué debe pasar | Ejemplo |
| --- | --- | --- |
| **Antes** | Se intuye quién está ahí y qué quiere | Tras la puerta, una escuadra respira al unísono. Alguien va fuera de ritmo |
| **Durante** | La situación cambia al menos una vez por algo que hace una persona, no por otra oleada | El que iba fuera de ritmo suelta el arma. Un Mudo le apunta a él, no a ti |
| **Después** | Queda una huella: un cuerpo, un superviviente, un ruido, una deuda | Está sentado contra la pared, con las manos a la vista. La puerta sigue abierta |

No todos llegan a ese detalle, pero todos responden: ¿por qué están aquí?, ¿qué cambia a mitad?, ¿qué queda? Un encuentro sin respuesta a las tres se rehace o se quita.

## Dos recursos que se cubren entre sí

| Familia | Qué gasta | Cómo se recupera | Carácter |
| --- | --- | --- | --- |
| **Balística** | Munición contada | Cajas, cadáveres y refugios | Golpe seco, retroceso y ruido que atrae |
| **Energía** | MP | Sola y despacio; más rápido al acertar cuerpo a cuerpo o en un parry | Precisa y silenciosa, pero ilumina y calienta |
| **Cuerpo a cuerpo** | Nada, salvo el tiempo que te expone | No aplica | Corta cuerpos antes de que se levanten |

- **Las habilidades también gastan MP.** Usar mucho un arma de energía te deja sin habilidad de clase. Ahí está la decisión.
- **Dos ranuras de arma, como ahora.** Llevar una de cada familia es lo prudente; llevar dos iguales es una apuesta.
- **Tres tipos de munición, no más:** ligera, pesada y explosiva. Se distinguen por color, forma y sonido.
- **Nunca te quedas sin salida.** El Pulso Táctico sigue siendo de energía y débil. El juego deja cerca la munición que te falta, sin llenarte los bolsillos.
- **El calor se queda** solo en las armas de energía.

### Reparto inicial de armas

| Balística | Energía |
| --- | --- |
| Escopeta de Metralla, Rifle Riel, Lanzacohetes de Escoria, Aguijoneador Óseo, Sierra de Rebote, Mortero de Plaga, Repetidor Gauss, Cañón Riel Brutalista, Mina de Latón | Pulso Táctico, Arco Voltaico, Báculo Voltaico, Haces de Purga, Arco de Escarcha, Núcleo Abisal, Matriz Prismática, Ojo de Escoria, Segador del Vacío |

Las demás armas a distancia se reparten al revisar una por una. Las de cuerpo a cuerpo que hoy cobran MP dejan de cobrarlo en el golpe normal y lo conservan en el golpe especial.

## Encuentros variables

| Encuentro | Cuántos | Frecuencia | Qué exige |
| --- | --- | --- | --- |
| **Acecho** | 1 o 2 | Rara | Oír, esperar y no gastar |
| **Duelo** | 1 a 3, muy peligrosos | Habitual | Leer, parar y castigar |
| **Escuadra** | 5 a 9, con rangos y tareas | La más común | Posición y prioridad |
| **Horda media** | 12 a 20, en oleadas cortas | De vez en cuando | Moverse y cortar cuerpos |
| **Marea** | 30 o más | Una o dos por acto, escrita | Resistir, no limpiar |

Dos encuentros seguidos nunca son del mismo tipo. Las hordas grandes esperan a que el mundo se dibuje en la GPU: hoy un combate con 35 enemigos cuesta 21,7 ms por fotograma, y a 60 FPS solo hay 16,6 ([medida](DIBUJO_GPU.md)).

## Los cuerpos

Solo en zonas con presencia de la Grieta. Un cadáver empieza a latir y hay unos cuatro segundos para cortarlo. Fuera de esas zonas los muertos se quedan quietos, y ese alivio también se nota.

**La zona avisa antes.** La lluvia suena al revés, las lámparas laten en dos golpes y los aliados hablan más bajo.

## Salas con carácter propio

| Tipo | Qué ves | Qué ocurre | Para qué sirve |
| --- | --- | --- | --- |
| **Clara** | Todo | Combate táctico, muchas opciones | Dominio y descanso para los ojos |
| **Penumbra** | Lo cercano y lo iluminado | Combate con información parcial | El estado normal del juego |
| **Oscura** | Tu luz y nada más; el resto se oye | Acecho o duelo | Terror |
| **De historia** | Lo que la escena necesite | Sin enemigos: una persona, un objeto, una decisión | Emoción y respiro |
| **Que cambia** | Empieza clara y se apaga, o al revés | La sala se transforma mientras estás dentro | Sorpresa con aviso |
| **Refugio** | Luz cálida | Guardar, curarse, hablar | Seguridad de verdad |
| **Hito** | A medida | Jefe, horda grande o escena clave | Lo que se recuerda |

### Cómo se mezclan

- Nunca hay más de dos salas oscuras seguidas. El miedo continuo deja de dar miedo.
- Hay una sala de historia, como mínimo, por cada tres de combate.
- Un refugio nunca miente. Si alguna vez entra algo en uno, ocurre una sola vez en toda la campaña y cierra un acto.
- La luz siempre tiene un motivo dentro del mundo: una ventana, un horno, un generador que alguien puede apagar.
- Una sala clara no es una sala segura. Lo más terrible del Acto 1, la tregua, pasa a plena vista.
- La sala no anuncia su tipo en el mapa. Se deduce por lo que se oye tras la puerta.

### Qué hace que una sala de historia no aburra

Siempre hay algo que tocar, algo que entender y algo que cambia. Dura entre uno y tres minutos, no encierra al jugador y nunca es un texto en una mesa. Quien tiene prisa la cruza; quien se queda descubre por qué esa puerta estaba cerrada desde dentro.

## Decisiones cerradas

| Tema | Cómo queda |
| --- | --- |
| **Parry** | Arriesgado, muy premiado y opcional. Rompe postura, devuelve MP y abre un remate |
| **Evitar combates** | Muy pocas veces, una o dos por acto, siempre preparadas |
| **Curas** | Pocas, lentas y expuestas. Un aliado puede cubrirte |
| **Mejora y equipamiento** | Se quedan como están, con su cantidad actual |
| **Clases** | Oficios que se cambian en el Hub, con maestros a los que conoces |
| **Dificultad** | Tres niveles. Cambian agresividad, recursos y margen de reacción, nunca la historia ni solo la vida del enemigo |

## Mejoras: qué cambia aunque el sistema se quede

El diseño se conserva. Solo cambia cuándo se enseña: en combate no se muestran contadores de sinergias; se consultan en pausa y en el Hub. Una mejora importante se reconoce en el cuerpo, el arma o el sonido.

## HUD y menú principal

**Problema observado.** En la sala 4, a nivel 1, el HUD ocupa siete zonas de la pantalla. El menú presenta cinco clases, cinco atributos, equipo, semilla y reto diario antes de que el jugador sepa quién es.

**Dirección.** El equipo de Dead Space buscaba quitar [«un muro de seguridad entre el jugador y el juego»](https://gamedeveloper.com/design/video-designing-i-dead-space-i-s-immersive-user-interface). Visto desde arriba, con personajes pequeños, llevarlo todo al cuerpo no se leería bien. Se propone una mezcla:

| Información | Dónde vive |
| --- | --- |
| Vida | Luz del traje, postura y respiración; indicador pequeño al recibir daño |
| Munición y MP | Junto al arma, solo al disparar, recargar o cambiar |
| Objetivo | Lo dice alguien por radio; se repite al pulsar una tecla |
| Mapa | Se despliega; no está siempre |
| Oro, puntos y combo | Fuera del combate |
| Sinergias | Pausa y Hub |

Un ajuste permite volver a un HUD completo a quien lo necesite.

**El menú es la mesa de Mara.** Una habitación, una lámpara y una radio encendida. Nueva campaña, continuar, cooperativo y ajustes: nada más. Clase, equipo y personalización pasan al Hub. La habitación refleja la partida: el cuaderno de Reyes, una silla vacía, la lluvia del acto en el que estás. Al continuar suenan dos golpes.
