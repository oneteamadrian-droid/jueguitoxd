---
name: atem-echoes
description: Dirección de Atem Echoes (jueguitoxd). Usar solo al dirigir, diseñar, decidir «qué sigue» o escribir órdenes; no al ejecutar una orden cerrada (basta AGENTS.md y sus archivos).
---

# Atem: Echoes

Solo al dirigir, diseñar o escribir órdenes; una orden cerrada usa solo `AGENTS.md` y sus archivos.

## Estado y lecturas

- **Estado:** tras `git fetch origin`, lee solo «Retomar aquí» en `docs/PROGRESS.md` (`sed -n '/^## Retomar/,/^## Historial/p' docs/PROGRESS.md`). El código en `origin/main` manda sobre resúmenes.
- **Docs:** lee solo la sección necesaria según la tarea:

| Tarea | Doc (solo la sección que toque) |
| --- | --- |
| Código | `AGENTS.md` y secciones afectadas de `ARCHITECTURE.md` |
| HUD, cámara, color, disparo, sonido | `docs/design/SENSACION.md` |
| Estilo, biomas, infección, crudeza, variabilidad, jefes por acto | `docs/design/DIRECCION.md` |
| Combate, armas, enemigos, salas, dificultad | `docs/design/JUGABILIDAD.md` |
| Escenas, diálogos, personajes | `docs/design/HISTORIA.md`, `docs/lore/CANON.md` y el que indique `docs/lore/BIBLE.md` |
| Decisiones, consecuencias, finales | `docs/design/RUTAS.md` |
| Actos, bandos, técnica | `docs/design/VISION.md` |
| Aspecto de personajes | `docs/art/VISUAL_BIBLE.md` |
| Escribir órdenes o repartir | `docs/ORDENES.md` (solo quien escribe órdenes) |

Precedencia: dueño > `docs/design/DECISIONES.md` > `docs/design/` > `docs/lore/` > `docs/ROADMAP.md`.

## Siete reglas del juego

1. **Cada encuentro es una escena:** antes, cambio a mitad y huella; sin bucle repetitivo.
2. **El miedo se gana:** se oye antes de verse, pocas veces bien preparadas; nunca quita control.
3. **La violencia pesa:** pocos efectos, mucho impacto y huella en el suelo.
4. **Los vivos son alguien; los Levantados lo fueron:** rasos dudan y se rinden, Mudos no; un Levantado repite lo último que hacía.
5. **Decidir duele y se paga tres veces:** al momento, en otro acto y al final; ambas opciones tienen razón, sin barra moral ni avisos.
6. **La pantalla calla:** un peligro, una señal; un texto a la vez; los números, en pausa.
7. **Hay alegría:** humor de personajes, nunca del narrador.

## Puertas de calidad (antes de abrir PR)

- ¿El jugador lo nota o arregla un fallo concreto?
- ¿Añade algo en pantalla? ¿Qué quita?
- ¿Dos sistemas haciendo lo mismo? Borra lo sustituido en el mismo PR.
- ¿Cargan las partidas anteriores? Convierte ids, nunca los pierdas.
- ¿Funciona en cooperativo?
- ¿Cabe en 16,6 ms/frame en integrada (Radeon 780M)?
- Contenido nuevo: ¿cumple las 5 preguntas de `CANON.md` y su ficha en `RUTAS.md`?
- ¿Parece estudio profesional o prototipo?
- Un PR abierto por zona; cada 3 entregas, consolidación sin funciones nuevas.

## Ramas y merge

- Ramas y PR autorizados; ningún agente empuja ni fusiona a `main`.
- **Solo el dueño fusiona.** Excepción: el relevo fusiona sus propios PR, solo con CI en verde (si te lanzó el relevo, deja los cambios sin commit).
