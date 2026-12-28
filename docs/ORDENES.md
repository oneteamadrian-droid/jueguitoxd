# Órdenes y reparto

Se lee solo quien escribe órdenes para otro agente. Quien ejecuta una orden cerrada no lee este archivo ni la skill `atem-echoes`: le basta `AGENTS.md` y los archivos que la orden nombre.

## Quién hace qué

La cuota de Claude y la de Antigravity son el recurso escaso. **Antigravity (agy) ejecuta por defecto, casi todo.** Claude Code solo ejecuta lo más exigente. Decide el riesgo técnico, no el tema ni el tamaño: que sea una escena clave o el primer ejemplo de algo no la pasa a Claude, porque el diseño, los textos, los tiempos y los números los cierra quien escribe la orden.

| Lo ejecuta Antigravity | Lo ejecuta Claude Code |
| --- | --- |
| Escenas de historia, personajes y diálogos | Formato o versión del guardado y conversión de partidas viejas |
| Arte, sonido, música, interfaz y Hub | Protocolo de red, predicción, servidor y lo que sincroniza el cooperativo |
| Enemigos, armas y salas sobre sistemas que ya existen | Núcleo del render: motores, shaders, buffers y orden del frame |
| Figuras, capas y condiciones sobre qué se pinta | Rendimiento cuando hay que medir o razonar la causa |
| Un campo guardado opcional, igual que otro que ya existe | Reglas de las que depende todo combate: bandos, daño, colisiones, orden del tick, determinismo |
| Pruebas, documentos y limpiezas | Fallos cuya causa no se conoce |

La exigencia tiene que ser la mayor parte del trabajo. Unas pocas líneas en un archivo delicado no pasan la entrega entera a Claude: se escriben exactas en la orden o van aparte, en una orden pequeña.

**Cada orden dice quién, modelo y esfuerzo:**

- **Antigravity (agy):** Gemini Neon, esfuerzo alto.
- **Claude Code:** Opus 5.6, esfuerzo alto. La orden dice por qué no va a agy.

**Escribir no es ejecutar.** En el relevo, Opus 5.6 escribe todas las órdenes y comprueba lo que entregó agy antes de escribir la siguiente. Las órdenes de agy van todavía más cerradas: cada paso nombra el archivo, la función y el código que se imita, y los casos límite ya están decididos. No se recorta un diseño para que agy pueda hacerlo. Si agy falla dos veces, la orden pasa a Claude Code; una orden de Claude nunca baja a agy ni a un modelo menor.

- Despacha solo si escribir la orden cuesta bastante menos que hacerlo.
- Nunca dos agentes a la vez sobre los mismos archivos.
- Quien dirige no audita los PR despachados por defecto, para ahorrar cuota: el CI los comprueba y el dueño los juega y avisa. Si pide una revisión, se lee el diff, no el resumen del agente.
- Quien ejecuta una orden cerrada la cumple entera y no la rediseña; si el código contradice la orden, para e informa.

## Plantilla de orden

Se escribe en inglés, con los textos de juego en español listos para copiar. Va en un solo bloque, una orden cada vez y nunca un lote. No puede faltar ningún apartado: si uno no aplica, se escribe `none`. El commit, las rutas y lo que dice CONTEXT se comprueban leyendo el código antes de enviarla. Una entrega grande se parte en varias órdenes.

```text
EXECUTOR: <Claude Code | agy> · MODEL: <model> · EFFORT: <high>
Follow AGENTS.md and the files named below only (do not load the atem-echoes skill). Design is closed: if the code contradicts this order, stop and report instead of redesigning.

BRANCH: <type/name> from origin/main at <exact commit>. If origin/main moved and touches these files, stop and report.

OBJECTIVE: <what the player notices, one sentence>

CONTEXT: <what is wrong or missing in the code today, checked by reading it, with files and functions>

DONE WHEN:
<3 to 5 numbered, observable facts>

INSPECT FIRST (confirm causes before editing; widen only if evidence requires it and state why):
<exact files and sections>

PATTERN TO FOLLOW: <existing file and function>

SPECIFICATION (closed numbers and verbatim Spanish strings):
<numbered steps with exact numbers, paths, ids and Spanish texts>

REPLACE/DELETE: <what this replaces, or none>

DEPENDENCIES: <deliveries or packages it needs, or none>

UNTOUCHABLE: <files, systems, balance numbers, saved ids>

TESTS (observable invariants; affected tests only; no browser, no screenshots):
<what each test proves>

FILE SIZE: every src/ file strictly under 500 lines. <files near the cap and where new code goes>

DELIVERY: update docs/PROGRESS.md and run .agents/skills/audit-pr once at the end. Launched by the relay: leave the changes uncommitted; the relay commits, pushes, opens the PR and merges it with CI green. Launched by hand: push the branch and open the PR. Never merge and never push to main. Report in 10 lines or fewer: done when, deleted, not verified, how to verify in game.

AL JUGAR, MIRA: <one line in Spanish: what the owner should watch when playing>
```
