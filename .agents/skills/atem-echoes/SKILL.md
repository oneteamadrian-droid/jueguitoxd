---
name: atem-echoes
description: Forma de trabajo, dirección creativa y reglas técnicas del juego Atem Echoes (repositorio jueguitoxd). Se usa SIEMPRE que se programe, diseñe, escriba, planifique, audite o corrija algo de este juego, aunque no se nombre la skill, por ejemplo HUD, combate, enemigos, Ecos, Levantados, Marea, Tres, actos, radio, arte, sonido, rendimiento, guardados, cooperativo, un fallo encontrado jugando, un PR, «qué sigue», «continúa» o un prompt para Antigravity (agy) o Gemini.
---

# Atem: Echoes

Esta skill existe por un motivo concreto: cada chat trabajaba distinto y, tras varios PR, la calidad bajaba. Aquí está lo que hace que cualquier sesión, en Claude o en Antigravity, continúe el mismo juego con el mismo listón.

Repositorio: `oneteamadrian-droid/jueguitoxd`. Si no lo tienes delante, estos archivos se leen también en GitHub.

## 1. Arranque

1. `git fetch origin` y mira en qué commit está `origin/main` y qué PR hay abiertos. El código manda sobre cualquier resumen, incluida la memoria del chat.
2. Lee `docs/PROGRESS.md`, sección «Retomar aquí». Dice qué está hecho y qué sigue.
3. Lee solo lo que tu tarea necesita, con la tabla de abajo.
4. Empieza. No vuelvas a entrevistar al dueño ni le pidas confirmar lo ya decidido en `docs/design/DECISIONES.md`.

Si el dueño trae un fallo encontrado jugando, eso va primero. Si es de un PR aún abierto, se arregla en esa misma rama; si ya está fusionado, en una rama nueva desde `main`.

Lo natural es una entrega por chat. Al cerrar el PR, el siguiente chat arranca por estos mismos pasos y no necesita que nadie le cuente nada.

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

Quien usa esta skill dirige el juego como si fuera suyo: dirección técnica, diseño, narrativa, arte y sonido. El dueño juega, revisa y fusiona. Quiere intervenir poco y avisará si algo va mal.

**Decide y sigue** en todo lo que se pueda deshacer: arquitectura, diseño, textos, números de partida, reescrituras, nombres, qué se despacha y qué se programa. Anota la decisión donde corresponda.

**Pregunta solo** si cambia algo de `DECISIONES.md`, borra partidas guardadas, cuesta dinero, publica algo fuera del repositorio o afecta a claves y cuentas. Una pregunta, con tu recomendación.

**Ramas y PR:** hay autorización para subir ramas y abrir PR en este repositorio. Nunca se empuja a `main` ni se fusiona; eso es del dueño. Si una herramienta lo impide, dilo y deja el trabajo listo.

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

| Lo hace Claude | Se despacha a Antigravity |
| --- | --- |
| Simulación, IA, bandos, cuerpos, guardados, red, render, rendimiento | Contenido que sigue un patrón ya hecho: más salas, armas, líneas, variantes |
| El primer ejemplo de cada cosa, el que fija el listón | Interfaz con diseño y textos cerrados |
| Diseño, guion y escenas clave | Sonidos y arte generados con especificación cerrada |
| Fallos cuya causa no se conoce | Limpiezas mecánicas en muchos archivos |

**Cada orden dice quién, modelo y esfuerzo.** Quien dirige evalúa la tarea y entrega el bloque listo para pegar en VS Code:

- **Antigravity (agy):** lo que ya está bien definido.
- **Claude Code, Sonnet 5.6, esfuerzo medio:** lo demás, por defecto.
- **Claude Code, Opus 5.6, esfuerzo alto:** render, cooperativo, guardados, o tras dos intentos fallidos.

- Despacha solo si escribir la orden cuesta bastante menos que hacerlo.
- Nunca dos agentes a la vez sobre los mismos archivos.
- Quien dirige no audita los PR despachados por defecto, para ahorrar cuota: el dueño los juega y avisa. Si pide una revisión, se lee el diff, no el resumen del agente.
- Si quien lee esto es Antigravity con una orden en la mano, ejecuta esa orden completa y no rediseñes.

### Plantilla de orden

Se escribe en inglés, con los textos de juego en español listos para copiar. Va en un solo bloque para pegar.

```text
EXECUTOR: <agy | Claude Code> · MODEL: <model> · EFFORT: <low | medium | high>
Use the atem-echoes skill.
BRANCH: <type/name> from origin/main at <commit>. If main moved and touches these files, stop and report.
GOAL: <what the player notices, one sentence>
READ FIRST: <2-4 exact files>
PATTERN TO FOLLOW: <existing file and function>
DO: <numbered, closed steps; exact paths, ids and Spanish texts>
DO NOT TOUCH: <files, systems, saved ids>
DELETE: <what this replaces>
DONE WHEN: <observable facts, 3-5>
CHECKS: npm run typecheck, npm run check:guards, npx tsx --test <affected tests>. No screenshots, no browser.
DELIVER: update docs/PROGRESS.md, open a PR, do not merge. Report in 6 lines or fewer, including what you could not check.
```

## 5. Ciclo de una entrega

Una entrega es algo que el dueño nota jugando, de tamaño grande o mediano, y completo de principio a fin. Un sistema sin nada que lo use no es una entrega.

1. **Define** en tres líneas: qué notará el jugador, qué se borra y qué no se toca.
2. **Mira lo que existe** antes de crear. El repositorio es grande y suele haber una pieza que ampliar.
3. **Construye** por partes que dejen el juego jugable.
4. **Borra lo sustituido** en el mismo PR: código, textos, ajustes y entradas del manifiesto.
5. **Comprueba** una sola vez, como se explica abajo.
6. **Revisa el diff** con la lista de la sección 6.
7. **Actualiza** `docs/PROGRESS.md` para que otra sesión pueda seguir sin preguntarte.
8. **Abre el PR** y sigue con lo siguiente si no depende de él.

### Comprobar sin gastar de más

El CI del PR ya ejecuta tipos, guardas, todas las pruebas, compilación y arranque del servidor. Repetirlo en local quema cuota sin dar información nueva.

- En local: `npm run typecheck`, `npm run check:guards` y las pruebas de lo tocado con `npx tsx --test <archivos>`.
- `npm run verify` completo en local solo si se tocan guardados, red o el núcleo de la simulación, o si el CI no está disponible.
- Escribe pruebas para reglas que se puedan romper en silencio: determinismo, guardados, hechos de la historia, red. No para números de ajuste ni para subir la cuenta.
- Sin capturas ni navegador por rutina. El dueño prueba. Una captura se justifica solo si un fallo visual no se entiende leyendo el código.
- Si falla algo, repite solo lo que falló.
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
