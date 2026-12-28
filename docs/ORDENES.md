# Órdenes y reparto

Se lee solo quien escribe órdenes para otro agente. Quien ejecuta una orden cerrada no lee este archivo ni la skill `atem-echoes`: le basta `AGENTS.md` y los archivos que la orden nombre.

## Quién hace qué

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

**En el relevo no se rebaja nada:** Claude Code va con Opus en esfuerzo alto y agy en esfuerzo alto. Una orden de Claude nunca pasa a agy ni a un modelo menor; si falta cuota, se espera.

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
