# Despachar una orden

Se lee solo al escribir una orden para otro agente. El resto está en [SKILL.md](SKILL.md).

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
