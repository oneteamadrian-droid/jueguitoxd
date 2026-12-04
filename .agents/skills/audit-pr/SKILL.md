---
name: audit-pr
description: Audita la rama actual contra las reglas de AGENTS.md antes de abrir un PR. Usar siempre al finalizar cambios o antes de crear un Pull Request.
---
Ejecuta en orden y entrega una tabla compacta con los resultados reales:
1. Ejecuta `npm run verify` (`typecheck`, `test` y `build`). Si algo falla, detente y repórtalo.
2. Ejecuta `git diff --name-only main` y cuenta las líneas (`wc -l`) de cada archivo creado o modificado. Marca error si alguno supera 500 líneas.
3. Busca en el diff cualquier ocurrencia de `as any`, `@ts-ignore`, `@ts-expect-error`, o `Math.random` dentro de `src/core/`, `src/systems/`, `src/entities/` y `src/engine/`.
4. Confirma que no se tocaron zonas congeladas (salvo excepción explícita en el prompt) ni se añadieron dependencias npm nuevas.
5. Si todo pasa en verde, propone el título y resumen corto del PR.
