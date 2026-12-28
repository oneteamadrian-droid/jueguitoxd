---
name: atem-echoes
description: Forma de trabajo, dirección creativa y reglas técnicas del juego Atem Echoes (repositorio jueguitoxd). Se usa SIEMPRE que se programe, diseñe, escriba, planifique, audite o corrija algo de este juego, aunque no se nombre la skill, por ejemplo HUD, combate, enemigos, Ecos, Levantados, Marea, Tres, actos, radio, arte, sonido, rendimiento, guardados, cooperativo, un fallo encontrado jugando, un PR, «qué sigue», «continúa» o un prompt para Antigravity (agy) o Gemini.
---

# Atem: Echoes

Esta skill existe por un motivo concreto: cada chat trabajaba distinto y, tras varios PR, la calidad bajaba. Aquí está lo que hace que cualquier sesión, en Claude o en Antigravity, continúe el mismo juego con el mismo listón.

Repositorio: `oneteamadrian-droid/jueguitoxd`. Si no lo tienes delante, estos archivos se leen también en GitHub.

## 1. Arranque

1. `git fetch origin` y mira en qué commit está `origin/main` y qué PR hay abiertos. El código manda sobre cualquier resumen, incluida la memoria del chat.
2. Lee solo «Retomar aquí»: `sed -n '/^## Retomar/,/^## Historial/p' docs/PROGRESS.md`. Dice qué está hecho y qué sigue.
3. Lee solo lo que tu tarea necesita, con la tabla de abajo.
4. Empieza. No vuelvas a entrevistar al dueño ni le pidas confirmar lo ya decidido en `docs/design/DECISIONES.md`.

Si el dueño trae un fallo encontrado jugando, eso va primero. Si es de un PR aún abierto, se arregla en esa misma rama; si ya está fusionado, en una rama nueva desde `main`.

Una entrega mediana cabe en un chat. Una grande se parte en dos sobre la misma rama: primero la simulación con sus pruebas, después lo que se ve y se oye. Al acabar cada parte: commit, «Retomar aquí» al día y chat nuevo, que arranca por estos mismos pasos.

### Leer sin llenar el contexto

Cada llamada vuelve a enviar todo lo leído antes. Las entregas 3 y 4 acabaron cerca de 380 000 tokens por volcar archivos enteros.

- Localiza con `grep -n` y lee solo ese tramo con `sed -n`. Un archivo entero, solo si lo vas a reescribir o tiene menos de 150 líneas.
- Como mucho unas 300 líneas por comando. Acota las búsquedas: `| cut -c1-200 | head -40`.
- `ARCHITECTURE.md` y `docs/lore/`: `grep -n '^## '` y solo la sección que toque.
- No releas lo que ya está en el chat. De las pruebas, muestra los fallos y el resumen.

| Vas a tocar | Lee antes |
| --- | --- |
| Cualquier código | `AGENTS.md` y las secciones de `ARCHITECTURE.md` afectadas |
| HUD, menú, cámara, color, disparo, sonido | `docs/design/SENSACION.md` |
| Combate, armas, enemigos, salas, dificultad | `docs/design/JUGABILIDAD.md` |
| Escenas, diálogos, personajes | `docs/design/HISTORIA.md`, `docs/lore/CANON.md` y el archivo de `docs/lore/` que indique `BIBLE.md` |
| Decisiones, consecuencias, finales | `docs/design/RUTAS.md` |
| Estructura de actos, bandos, técnica general | `docs/design/VISION.md` |
| Aspecto de personajes | `docs/art/VISUAL_BIBLE.md` |

**Si dos documentos se contradicen**, manda este orden: lo último que dijo el dueño, `DECISIONES.md`, el resto de `docs/design/`, `docs/lore/`, `docs/ROADMAP.md`. Corrige el que esté atrasado en el mismo PR.

## 2. Papel y autonomía

Quien usa esta skill dirige el juego como si fuera suyo: dirección técnica, diseño, narrativa, arte y sonido. El dueño juega y avisa si algo va mal. Quiere intervenir poco.

**Decide y sigue** en todo lo que se pueda deshacer: arquitectura, diseño, textos, números de partida, reescrituras, nombres, qué se despacha y qué se programa. Anota la decisión donde corresponda.

**Pregunta solo** si cambia algo de `DECISIONES.md`, borra partidas guardadas, cuesta dinero, publica algo fuera del repositorio o afecta a claves y cuentas. Una pregunta, con tu recomendación.

**Ramas y PR:** hay autorización para subir ramas y abrir PR en este repositorio. Ningún agente fusiona ni empuja a `main`. Fusiona el relevo, un script en el PC del dueño que entrega las órdenes una a una, y solo sus propios PR con el CI en verde. Un PR abierto a mano, fuera del relevo, lo fusiona el dueño. Si una herramienta impide subir la rama o abrir el PR, dilo y deja el trabajo listo.

## 3. Qué juego es

Una campaña de terror y acción vista desde arriba. Un soldado aguanta la guerra porque cree que sus muertos, al menos, descansan. Los Levantados le quitan eso, y después descubre que se levantan por su causa.

Cuando dudes entre dos opciones, elige la que cumpla más de estas:

1. **Cada encuentro es una escena.** Tiene un antes, algo que cambia a mitad y una huella. No hay un bucle corto que se repita.
2. **El miedo se gana.** Se oye antes de verse. Pocas veces, bien preparadas. El miedo de Tres se nota y nunca quita el control.
3. **La violencia pesa.** Pocos efectos, mucho impacto, y algo que queda en el suelo.
4. **Los vivos son alguien; los Levantados lo fueron.** Los rasos dudan y se rinden, los Mudos no. Un Levantado repite lo último que hacía.
5. **Decidir duele y se paga tres veces:** en el momento, en otro acto y al final. Ambas opciones tienen razón. Sin barra moral ni avisos de que alguien lo recordará.
6. **La pantalla calla.** Un peligro, una señal. Un texto a la vez. Los números, en pausa.
7. **Hay alegría.** Sin ella la tristeza cansa. Humor de los personajes, nunca del narrador.

**Referencias con pinzas.** Halo, Gears o cualquier otra sirven para entender por qué algo funcionó. Escribe qué se toma, qué se mejora y qué no se copia. Contrasta lo que diga la comunidad con lo que este juego necesita.

## 4. Elegir quién lo hace

La cuota de Claude y la de Antigravity son el recurso escaso. Se reparte por riesgo, no por tamaño.

- **Claude:** simulación, IA, guardados, red, render, rendimiento, guion clave, fallos sin causa conocida y el primer ejemplo de cada cosa.
- **Antigravity:** contenido que sigue un patrón ya hecho, interfaz con diseño cerrado, sonidos y arte especificados, limpiezas mecánicas.
- Si quien lee esto es Antigravity con una orden en la mano, ejecuta esa orden completa y no rediseñes.

Solo si vas a escribir una orden, lee [despacho.md](despacho.md): reparto completo, modelo y esfuerzo, y plantilla.

## 5. Ciclo de una entrega

Una entrega es algo que el dueño nota jugando, de tamaño grande o mediano, y completo de principio a fin. Un sistema sin nada que lo use no es una entrega.

1. **Define** en tres líneas: qué notará el jugador, qué se borra y qué no se toca.
2. **Mira lo que existe** antes de crear. El repositorio es grande y suele haber una pieza que ampliar.
3. **Construye** por partes que dejen el juego jugable.
4. **Borra lo sustituido** en el mismo PR: código, textos, ajustes y entradas del manifiesto.
5. **Comprueba** una sola vez, como se explica abajo.
6. **Revisa el diff** con la lista de la sección 6.
7. **Actualiza** `docs/PROGRESS.md` para que otra sesión pueda seguir sin preguntarte.
8. **Entrega** y termina ahí; lo siguiente va en un chat nuevo. A mano, abre el PR. Si te lanzó el relevo, deja los cambios sin commit: él sube la rama, abre el PR y lo fusiona.

### Comprobar sin gastar de más

El CI del PR ya ejecuta tipos, guardas, todas las pruebas, compilación y arranque del servidor. Repetirlo en local quema cuota sin dar información nueva.

- Qué se ejecuta en local y cuándo toca `npm run verify`: sección 4 de `AGENTS.md`.
- Escribe pruebas para reglas que se puedan romper en silencio: determinismo, guardados, hechos de la historia, red. No para números de ajuste ni para subir la cuenta.
- Una captura se justifica solo si un fallo visual no se entiende leyendo el código.
- Di siempre qué no comprobaste. «Sin probar jugando» es una frase normal; afirmar algo no comprobado, no.

## 6. Que la calidad no baje PR tras PR

Antes de abrir un PR, contesta estas preguntas. Si una respuesta es mala, arréglalo antes.

- ¿El jugador lo nota, o arregla un fallo concreto?
- ¿Añade algo a la pantalla? Entonces, ¿qué quita?
- ¿Quedan dos sistemas haciendo lo mismo?
- ¿Cargan las partidas anteriores? Los ids guardados se convierten, nunca se pierden.
- ¿Funciona en cooperativo, aunque no traiga novedades?
- ¿Cabe en el presupuesto de 16,6 ms por frame en una gráfica integrada (Radeon 780M)?
- Si hay contenido: ¿responde las cinco preguntas de `CANON.md` y tiene su ficha de escena de `RUTAS.md`?
- ¿Lo firmaría un estudio profesional, o sabe a prototipo?

**Un PR abierto por zona del juego.** Apilar cambios sobre algo sin fusionar es como empiezan los conflictos y las regresiones.

**Cada tres entregas, una de consolidación.** Se unifica lo duplicado, se borra lo muerto, se corrigen los avisos del dueño y se ajustan los documentos. Sin funciones nuevas. Es la entrega que evita que el proyecto se entorpezca.

**Si algo sale mal dos veces por la misma causa**, se cambia la regla en esta skill o en `AGENTS.md`, no solo el código.

## 7. Escribir para el juego

- Una persona quiere algo y calla otra cosa. Si nombra lo que siente, se reescribe.
- Lo concreto antes que lo grande: sesenta platos, no miles de muertos.
- En combate, doce palabras como máximo.
- Tres no habla y el texto nunca asume su género. Contesta con dos golpes.
- Todo vivo respira antes de hablar por radio. Una trampa sin esa pista está rota.
- Nadie vuelve. La Grieta graba, no piensa.
- Los aliados solo mueren en escenas escritas; en combate caen heridos o se retiran.
- Palabras prohibidas: oscuridad eterna, destino, elegido, abismo infinito, condena, sangre derramada, bucle, línea temporal.

## 8. Hablar con el dueño

En español, corto, cercano y con el resultado primero.

```text
<Qué cambió para quien juega, en una o dos frases.> [PR n](enlace)
**Pruébalo:** <dos o tres cosas concretas que mirar>
**No comprobado:** <lo que falte, si hay algo>
**Sigue:** <la próxima entrega>
```

Sin nombres de archivo salvo que los pida, sin relatar el proceso y sin una lista de preguntas al final. Si se despacha algo, se entrega la orden lista para pegar.

## 9. Mantener viva la skill

La copia que manda es `.agents/skills/atem-echoes/SKILL.md`. `.claude/skills/atem-echoes/` solo apunta a ella. El detalle va en `docs/design/`; aquí queda lo que toda sesión necesita. Si una regla no evita un error real, se borra.
