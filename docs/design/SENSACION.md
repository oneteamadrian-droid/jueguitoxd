# Sensación: menos cosas, más peso

Lo que más molesta hoy es que la pantalla parece un popurrí de estadísticas y texto. La respuesta es quitar primero y golpear más fuerte con lo que queda. Los números son puntos de partida.

## El desorden está en dos sitios

Al ocultar el HUD en una captura real de la sala 4, seguían en el suelo corchetes, rombos, círculos, líneas de apuntado de tres colores y rótulos. Limpiar el HUD no basta: también hay que limpiar el mundo.

| Regla | Cómo se aplica |
| --- | --- |
| **Un peligro, una señal** | El cuerpo del enemigo avisa primero. Solo los ataques a distancia o de área añaden una marca |
| **Un solo lenguaje de amenaza** | Un color y una forma para «te va a dar». Se retiran corchetes, rombos y líneas redundantes |
| **Un texto a la vez** | O habla alguien, o aparece un aviso. Nunca los dos |
| **Nada que explique lo que ya se ve** | Fuera rótulos como «Presión de recursos»: lo dice alguien o se nota |
| **Los números viven en pausa** | Daño, combo, oro y sinergias salen del combate. El daño numérico queda como ajuste |
| **La luz señala** | Lo importante está iluminado; el resto cae en sombra |

Prueba rápida para cada pantalla: se congela un frame y, en un segundo, debe saberse dónde estás, qué te amenaza y a dónde ir.

## Lo que se aprende de otros juegos

| Juego | Lo comprobado | Qué se toma |
| --- | --- | --- |
| **Halo** | Su creador aclara que los «30 segundos de diversión» se citan a medias: [la clave era cambiar siempre el contexto](https://www.engadget.com/2011-07-14-half-minute-halo-an-interview-with-jaime-griesemer.html) | Solo la segunda mitad: el contexto. Un bucle corto y repetible se descarta; cada encuentro se construye como una escena (ver JUGABILIDAD) |
| **Gears of War** | Desarrolladores de otros estudios destacan [lo rotundo de las armas, la respuesta del entorno y la recarga activa, que convirtió un botón rutinario en riesgo](https://www.gamesradar.com/still-the-best-opening-of-all-time-developers-look-back-on-gears-of-war-the-shooter-that-kickstarted-a-bold-new-era-of-console-gaming) | Armas pesadas, entorno que se rompe y una recarga con decisión |
| **Gears of War** | Bleszinski cuenta que [gran parte salió de su propia tristeza](https://www.gamesradar.com/cliffy-b-goes-behind-scenes-first-gear-war), y que retiraron los láseres para acercarlo a Vietnam | Brutalidad con pena debajo; menos neón |
| **Limbo** | [Música y sonido son un mismo ambiente](https://audiokinetic.com/en/blog/interview-with-martin-stig-andersen-composer-and-sound-designer-on-playdeads-limbo); los pasos, algo altos, dan la referencia en el casi silencio | Los pasos y la respiración de Tres miden el silencio |

## Movimiento

- Tres arranca y frena con un instante de inercia. Se nota en los pies y los hombros, no como retraso del control.
- El dash gasta aguante y deja una recuperación breve. Dos seguidos se pueden hacer; el tercero te deja expuesto.
- Apuntar da firmeza y quita velocidad. Correr hace ruido.
- El peso nunca se come una orden: lo que se pulsa se obedece, o se guarda un instante y se ejecuta después.

## Disparo

Cada tiro tiene cinco partes, siempre en este orden: fogonazo breve, retroceso del cuerpo, golpe en el objetivo, reacción del entorno y lo que queda.

| Parte | Hoy | Objetivo |
| --- | --- | --- |
| Fogonazo | Resplandor de color | Un frame blanco cálido que ilumina la sala |
| Retroceso | Sacudida de cámara | Empuja al soldado y la cámara en la dirección del tiro |
| Impacto | Chispas | El enemigo cede por donde recibe: pierde el paso, suelta el arma, cae sobre algo |
| Entorno | Marcas en el suelo, con un tope de 64 | Astillas, polvo, cristal; la cobertura se gasta |
| Lo que queda | Casi nada | Casquillos, humo, sangre, el cuerpo |

**Recarga con decisión.** Recargar en el momento justo la acorta y refuerza las primeras balas; fallar la alarga. En una zona con la Grieta, el momento justo coincide con el latido del cadáver más cercano. Toma la idea de Gears y la une a este mundo.

**El golpe de congelación** queda reservado a escopeta, cuerpo a cuerpo, parry y remate. Si todo se congela, nada pesa.

## Sangre y cuerpos, sin hundir el rendimiento

La violencia es explícita y tiene consecuencias: los cuerpos se quedan, y los tuyos también. El equipo de referencia es una gráfica integrada Radeon 780M, la que figura en las pruebas del repositorio.

1. **Solo está vivo lo que puede levantarse.** El resto de cuerpos se dibuja una vez en la textura del suelo y deja de costar por separado.
2. **Sangre con tope fijo.** Un número máximo de manchas; al llenarse, se funde la más antigua. Un equipo de Unreal guarda [unos 256 charcos en una lista que se sobrescribe y los une en una sola máscara](https://www.unrealengine.com/en-US/tech-blog/optimizing-blood-and-vfx-systems-in-ue5-for-let-them-come-onslaught).
3. **Desmembramiento por piezas preparadas**, no calculado al vuelo.
4. **Casquillos y astillas** se mueven medio segundo y pasan al suelo.
5. **Presupuesto antes que efecto.** Nada entra si la horda grande baja de 60 FPS en ese equipo; se simplifica primero lo que está lejos.
6. **Opción de contenido** para reducir sangre y desmembramiento sin quitar información de juego.

## Cámara

| Momento | Cámara |
| --- | --- |
| Exploración | Media, con un poco de adelanto hacia donde apuntas |
| Terror | Cercana y lenta; tarda en enseñar lo que se oye |
| Escuadra | Media, estable |
| Horda | Abierta, para leer la oleada |
| Punto de quiebre | Se acerca a la persona, no al jugador |

El cambio siempre es gradual y nunca ocurre durante un ataque que haya que esquivar.

## Color

Base apagada y sucia. Un color fuerte por acto, y solo ese, para lo que importa.

| Acto | Base | Color fuerte |
| --- | --- | --- |
| 1. Bastión | Hormigón mojado, azul grisáceo | Ámbar de lámpara |
| 2. Crisol | Hollín y óxido | Naranja de horno |
| 3. Ciudadela | Blanco sucio, cristal | Verde pálido |
| 4. Cenizas | Ceniza y barro | Rojo de bengala |
| 5. Trono | Limpio, casi doméstico | Blanco cálido: lo inquietante es que sea acogedor |

La sangre es oscura, no roja viva, para no competir con el color del acto. Las amenazas conservan un color propio que nunca se usa de adorno.

## Sonido, voz y silencio

La música está más presente que en la primera propuesta, y el silencio se usa como un golpe más.

| Estado | Qué suena |
| --- | --- |
| Exploración | Ambiente musical muy bajo, mezclado con lluvia, metal y viento |
| Escuadra | Percusión seca que sigue el ritmo de respiración sahri |
| Horda | Música completa |
| Terror | La música se retira capa a capa; quedan pasos y respiración |
| Refugio | Un tema cálido, distinto en cada acto |
| Pérdida | Se corta en seco, sin acorde triste |

- **Casi silencio, no silencio total.** [El silencio relativo inquieta más, y el que sigue a un ruido fuerte es de los que más ansiedad producen](https://gamedeveloper.com/audio/composing-video-game-music-to-build-suspense-part-5-semi-silence).
- **El silencio no siempre anuncia algo.** Si siempre precediera a un ataque, dejaría de dar miedo.
- **Voces:** respiraciones, gritos, esfuerzo y unas pocas frases clave por acto. El resto, texto breve con el nombre de quien habla.
- **La firma sonora de cada bando** se reconoce a ciegas: radio y botas, respiración al unísono, dos golpes sin aire.

## Orden para limpiar la pantalla

1. HUD casi vacío, con ajuste para volver al completo.
2. Señales de peligro unificadas en el mundo.
3. Menú en la mesa de Mara; clase, equipo y personalización pasan al Hub.
4. Color base y color fuerte del Acto 1.
5. Disparo, impacto y lo que queda en el suelo.
6. Cámara y música según el momento.
