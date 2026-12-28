# Visión: la guerra que se levantó

Atem: Echoes es una campaña de terror y acción sobre un soldado que volvió de la muerte, en una guerra donde los muertos de ambos bandos empezaron a levantarse esa misma noche. Es la propuesta de diseño de Claude; nada de esto está en el código todavía y el dueño puede cambiar cualquier parte.

## Lo que se conserva y lo que cambia

El corazón del canon se queda: la Grieta graba, no piensa, y la pregunta sigue siendo si amar a alguien es retenerlo o dejarlo ir. Se quedan también Mara, Kael, Montes, Olmedo, Nera, Ada, Voss y los cinco finales. Es lo mejor escrito del proyecto.

Cambian tres cosas:

- **La guerra llega antes.** Hoy los soldados vivos pesan de verdad en el Acto 4. Pasan a ser el enemigo inicial del Acto 1.
- **Los Ecos toman cuerpo.** Hasta ahora eran voces en radios, lámparas y metal. Ahora se levantan.
- **El origen del horror es el protagonista.** Une la mesa de Mara, la muerte del jugador y el enemigo nuevo en una sola causa.

## Los tres bandos

| Bando | Qué quiere | Cómo pelea | Qué provoca |
| --- | --- | --- | --- |
| **Pacto de las Orillas**, el tuyo | Conservar la costa y sus lámparas | Escuadra, radio, órdenes | Lealtad con dudas |
| **Marea del Retorno**, sahri | Que sus muertos regresen | Vivos: cobertura, flanqueo, miedo, rendición | Son personas con motivos |
| **Los Levantados** | Nada: repiten | Cuerpos de ambos ejércitos; no se cubren ni se rinden | Asco, pena y peligro |

Para la Marea, el primer muerto que se levanta es un milagro. Lleva generaciones pidiéndolo. Cuando entiende lo que hay dentro ya ha abierto las puertas de varios puestos. Eso le da un arco trágico y rompe el esquema de buenos contra malos.

**Eco** es la grabación. **Levantado** es una grabación dentro de un cuerpo. **Nombre** es un eco que todavía es alguien, tenga cuerpo o no.

## El secreto

La noche en que Mara trajo de vuelta al protagonista, la Grieta grabó la operación. No decidió nada: repite lo que oyó. Desde entonces repite esa operación en cada cadáver que tiene cerca, y la hace mal.

- **Pista visible desde el primer minuto.** Los Levantados despiertan con el mismo gesto que el protagonista en la mesa: una mano que busca el pulso. Nadie lo comenta.
- **Pista sonora.** Laten en dos golpes, el saludo del protagonista.
- **Revelación en el Acto 3.** Encaja en la confesión de Mara, que ya existe.
- **Precio.** Cada muerte y cada regreso del jugador dan a la Grieta otra grabación. Los Levantados mejoran, y la dificultad pasa a tener una causa dentro de la historia.

Respeta las siete reglas. Nadie vuelve: el cuerpo se mueve, la persona no. No hay contagio por mordisco ni mente parásita, que es lo que separa a los Levantados del Flood.

## Los cinco actos

| Acto | Función en la historia | Momento a tres bandos |
| --- | --- | --- |
| 1. Bastión Quebrado | Guerra conocida; después, el primer levantamiento | **La tregua de un minuto** |
| 2. Crisol Profano | Ambos ejércitos queman a sus muertos para que no se levanten | La cola del horno: soldados enemigos esperan turno junto a los tuyos |
| 3. Ciudadela del Velo | Se descubre de dónde viene | Una patrulla de la Marea protege a un Levantado porque es su padre |
| 4. Territorio de las Cenizas | Alianzas rotas contra algo peor | El depósito: la batalla grande |
| 5. El Trono del Fin | Soltar o retener | La antesala, con quienes sobrevivieron |

El Acto 2 gana una decisión más dura. Apagar el horno libera las voces, pero deja sin forma de impedir que los muertos se levanten.

**La tregua de un minuto.** A mitad del Acto 1, un tiroteo entre trincheras. Cae un soldado de la Marea; cae uno tuyo. El fuego sigue. El caído se incorpora, con la mano en el cuello. Los disparos paran poco a poco, en los dos lados. Alguien de la Marea lo llama por su nombre y corre a abrazarlo. El control no se quita nunca: el jugador puede disparar, y nadie se lo impide. Después, los dos ejércitos pelean contra lo mismo durante un minuto, y vuelven a ser enemigos.

## Estructura: un lugar por acto que recuerda

Cada acto es un territorio semiabierto con dos capas:

1. **Esqueleto fijo.** Cuatro hitos hechos a mano, atajos, refugios y secretos. Lo que se abre queda abierto; lo que se destruye queda destruido.
2. **Tramos variables.** Los caminos entre hitos cambian en cada incursión, porque la Grieta los repite con errores.

La tercera pieza es **el frente**. En cada incursión, las zonas están en manos de un bando distinto según lo que hizo el jugador. Así cambia quién espera detrás de una puerta, no solo cuántos.

Prey: Mooncrash sirve de aviso: mapas fijos con enemigos y objetos al azar dan niveles cuidados, pero [el jugador se los aprende y la variación se queda corta](https://www.gamedeveloper.com/design/how-prey-mooncrash-gave-us-a-aaa-roguelike). Por eso varían también los tramos y el dueño de la zona.

El juego ya tiene lector de mapas LDtk y dos regiones de 9 y 8 sectores. Hoy son expediciones paralelas; su tecnología pasa a sostener los actos y su contenido útil se integra.

## Combate: peso, exigencia y tres ritmos

| Ritmo | Qué ocurre | Sensación |
| --- | --- | --- |
| **Choque** | Pocos segundos, muy violento | Brutal |
| **Asedio** | Combate sostenido, con posición, munición y cobertura | Exigente |
| **Acecho** | Casi nada en pantalla; ruido, luz y espera | Tensión |

Un director alterna los tres según lo que acaba de pasar. Left 4 Dead usa [subida, pico de 3 a 5 segundos, caída y calma de 30 a 45 segundos](https://compendium.tallmove.com/systems/ai-director), y cambia el ritmo, no la dificultad. Los tiempos propios se ajustan jugando.

**La regla central: los cuerpos importan.** Donde hay presencia de la Grieta, un cadáver empieza a latir. Hay 4,11 segundos, por los cuatro minutos y once segundos del protagonista, para ir hasta él y cortarlo. Si no, se levanta. Si es un Nombre, también se le puede reconocer. Cada baja crea una decisión: seguir disparando a los vivos o arrodillarse junto al muerto.

Reglas de apoyo:

- Enemigos peligrosos en número variable, más duros de leer que de matar. Su resistencia viene de la postura, el escudo y la posición, no de más vida.
- Todo ataque tiene [anticipación única, golpe instantáneo y una recuperación que deja una ventana](https://gdkeys.com/keys-to-combat-design-1-anatomy-of-an-attack/).
- Las armas del jugador también comprometen: retroceso, recarga con riesgo y fallo que se paga.
- Los vivos dudan, se cubren, arrastran a sus heridos y se rinden. Los Levantados no. Esa diferencia se aprende sin texto.

## Terror

- **Luz.** Pocas fuentes por sala y con motivo. Es lo que hace [End of Abyss](https://80.lv/articles/end-of-abyss-devs-explain-how-they-made-top-down-horror-feel-unsettling) para dar miedo desde arriba.
- **Información parcial.** Se oye antes de verse. [Darkwood](https://www.gamedeveloper.com/design/how-i-darkwood-i-s-visibility-mechanics-create-a-new-kind-of-horror) muestra movimiento sin decir qué lo causa.
- **Interfaz que se retira.** En acecho desaparecen minimapa, contadores y barras. La interfaz calla, pero nunca miente.
- **Sin sustos gratuitos.** Todo susto tuvo una pista que el jugador pudo oír o ver.
- **Pausa humana.** Humor, comida y cartas en el Hub. Sin ellas la oscuridad deja de notarse.

## Momentos cinematográficos

| Tipo | Control | Uso |
| --- | --- | --- |
| **Escena jugable** | Completo | El tipo por defecto; la tregua es el modelo |
| **Encuadre** | Parcial, hasta 20 segundos | Revelar un lugar, un jefe o una consecuencia |
| **Cinemática** | Ninguno, hasta 90 segundos y siempre se puede saltar | Apertura, cierre de cada acto y finales |

Una escena solo existe si [cambia algo en el juego](https://www.gamedeveloper.com/design/better-game-design-through-cutscenes). El director de escenas actual maneja líneas, silencios, aliento, golpes y luz. Falta que mueva cámara, actores, sonido y música.

## Arte y sonido

- Protagonista con la misma silueta compacta y personalizable, contorno oscuro, luz de borde y materiales gastados.
- Pacto: líneas rectas y metal. Marea: tela blanca de sal y curvas. Levantados: el uniforme que llevaban, con costuras, postura mal montada y un pecho que se hincha sin aire.
- Cada bando se reconoce por silueta, por luz y por sonido, sin leer nada.
- El silencio es un recurso contado: dos veces por acto como máximo.

## Técnica

| Decisión | Motivo |
| --- | --- |
| Conservar TypeScript y la simulación determinista | Es la base más sólida: corre sin pantalla y tiene pruebas |
| Prueba medida para dibujar el mundo en la GPU con PixiJS | El dibujo 2D de una sala cuesta de 14 a 31 ms a 1080p alto según el registro del repo, y 60 FPS dejan 16,6 ms por frame |
| Bandos como dato de cada actor | Hoy los enemigos solo buscan al jugador vivo más cercano |
| Cuerpos persistentes en la sala | Los necesita la regla central |
| Conservar mejora y equipamiento | El dueño los da por bien diseñados; se simplifica cuándo se muestran |
| Motor nuevo | No por ahora: solo si la prueba de GPU fracasa |

## Forma de trabajo y orden

La forma de trabajo está en la skill `.agents/skills/atem-echoes/SKILL.md`; el orden de construcción, en [ROADMAP](../ROADMAP.md).

## Riesgos

- **Parecerse al Flood.** Se evita con el gesto del pulso, los nombres y la ausencia de mente.
- **Que cortar cuerpos canse.** Solo ocurre en zonas con presencia de la Grieta, y varias armas cortan a distancia con un coste.
- **Tres bandos ilegibles.** Pocos combates a tres, siempre preparados.
- **Rehacer demasiado a la vez.** Cada paso deja el juego jugable.
