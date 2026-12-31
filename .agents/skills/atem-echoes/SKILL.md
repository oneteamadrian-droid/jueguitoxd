---
name: atem-echoes
description: Dirección creativa de Atem Echoes (jueguitoxd). Usar solo al diseñar, decidir «qué sigue» o evaluar tono/jugabilidad; no en tareas puramente técnicas (basta AGENTS.md).
---

# Atem: Echoes — Dirección creativa

Cárgalo solo al diseñar mecánicas, historia, arte o decidir próximos hitos. Para tareas técnicas cerradas basta `AGENTS.md` y el código afectado (ahorro de contexto y cuota).

## Estado y lecturas selectivas

- **Estado actual:** revisa solo «Retomar aquí» en `docs/PROGRESS.md`. El código en `main` manda sobre cualquier resumen.
- **Lee solo la sección necesaria según el frente:**

| Frente | Documento |
| --- | --- |
| Código y fronteras | `AGENTS.md` y secciones afectadas de `ARCHITECTURE.md` |
| HUD, cámara, color, disparo, sonido | `docs/design/SENSACION.md` |
| Estilo, biomas, infección, crudeza, variabilidad | `docs/design/DIRECCION.md` |
| Combate, armas, enemigos, salas, dificultad | `docs/design/JUGABILIDAD.md` |
| Escenas, diálogos, personajes | `docs/design/HISTORIA.md`, `docs/lore/CANON.md`, `docs/lore/BIBLE.md` |
| Decisiones, consecuencias, finales | `docs/design/RUTAS.md` |
| Visión de actos y bandos | `docs/design/VISION.md` |
| Aspecto de personajes y lugares | `docs/art/VISUAL_BIBLE.md`, `docs/art/PLACES.md` |

Precedencia creativa: dueño > `docs/design/DECISIONES.md` > `docs/design/` > `docs/lore/` > `docs/ROADMAP.md`. Los documentos de diseño son guía viva para el juego, no muros rígidos contra mejoras arquitectónicas.

## Siete pilares del juego

1. **Cada encuentro es una escena:** antes, cambio a mitad y huella; sin bucle repetitivo.
2. **El miedo se gana:** se oye antes de verse, pocas veces bien preparadas; nunca quita control.
3. **La violencia pesa:** pocos efectos, mucho impacto y huella en el suelo.
4. **Los vivos son alguien; los Levantados lo fueron:** rasos dudan y se rinden, Mudos no; un Levantado repite lo último que hacía.
5. **Decidir duele y se paga tres veces:** al momento, en otro acto y al final; ambas opciones tienen razón, sin barra moral.
6. **La pantalla calla:** un peligro, una señal; un texto a la vez; los números, en pausa.
7. **Hay alegría:** humor de personajes, nunca del narrador.

## Checklist orientativa de calidad

- ¿El jugador nota la mejora o se elimina un fallo/límite real de arquitectura?
- ¿Se eliminó el código o sistema sustituido en el mismo PR (sin duplicar sistemas)?
- ¿Respeta el tono y rendimiento objetivo (60 FPS en integrada Radeon 780M) y funciona en cooperativo cuando aplica?
- Si añade contenido narrativo nuevo: ¿encaja en `CANON.md` sin romper sus reglas?
