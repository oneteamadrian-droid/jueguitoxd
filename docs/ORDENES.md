# Órdenes y reparto

Se lee solo quien escribe órdenes para otro agente. Quien ejecuta una orden cerrada no lee este archivo ni la skill `atem-echoes`: le basta `AGENTS.md` y los archivos que la orden nombre.

## Quién hace qué

Claude dirige y responde del resultado. agy multiplica las manos. El flujo completo está en [FLUJO](FLUJO.md).

| Lo hace Claude | Lo hace agy |
| --- | --- |
| Dirección, plan de la entrega y guion clave | Variantes de algo que ya tiene ejemplo: salas, objetos, figuras, enemigos |
| El primer ejemplo de cada cosa, sobre todo si se ve | Textos ya escritos, sonidos y arte especificados |
| Guardado, red, núcleo del render, rendimiento y reglas básicas del combate | Interfaz con diseño cerrado |
| Fallos sin causa conocida | Pruebas, documentos y limpiezas |

- **Modelo de agy:** Gemini Neon, esfuerzo alto (`gemini-4-neon-high`).
- **Encargo corto, de una página.** El ejemplo ya construido explica más que la orden. Si contarlo cuesta casi tanto como hacerlo, lo hace Claude.
- **Un encargo es una parte de una entrega ya planificada,** nunca una idea suelta.
- Nunca dos agentes a la vez sobre los mismos archivos.
- **Claude lee siempre el diff completo,** no el resumen, y mira las capturas si se ve en pantalla.
- Si agy falla, una corrección concreta. Si falla otra vez, lo termina Claude.
- Quien ejecuta una orden cerrada no la rediseña; si el código la contradice, para e informa.

## Cómo se lanza agy

En un clon aparte, en la rama de la entrega, sin nadie más editando ahí:

```text
agy -p "<orden>" --mode accept-edits --add-dir <clon> --model gemini-4-neon-high --no-server --settings <ajustes.json> --output-format json
```

- `ajustes.json`: el clon en `trustedWorkspaces`; en `permissions.allow`, git de lectura, `npm run typecheck`, `npm run check:guards` y `npx tsx --test`; en `permissions.deny`, `git push`, `git commit` y `gh`. Nunca `--dangerously-skip-permissions`.
- `agy usage` da la cuota. Para corregir, se sigue la misma conversación con `--conversation <id>`.

## Plantilla de orden

En inglés, con los textos de juego en español listos para copiar. Las rutas y los hechos se comprueban leyendo el código antes de enviarla.

```text
Follow AGENTS.md and the files named below only (do not load the atem-echoes skill). Design is closed: if the code contradicts this order, stop and report instead of redesigning.

GOAL: <what the player notices, one sentence>
EXAMPLE TO MATCH: <file and function Claude already built; this is the quality bar>
READ FIRST: <2 to 4 exact files>
DO: <numbered steps; exact paths, ids, numbers and verbatim Spanish texts>
DO NOT TOUCH: <files, systems, balance numbers, saved ids>
DELETE: <what this replaces, or none>
DONE WHEN: <3 to 5 observable facts>
CHECKS: npm run typecheck, npm run check:guards, npx tsx --test <affected tests>. Every src/ file under 500 lines.
DELIVER: leave the changes uncommitted. Do not commit, push or open a PR. Report in 6 lines or fewer, including what you could not check.
```
