---
name: audit-pr
description: "Audita una rama frente a AGENTS.md y al CI antes de entregar o abrir un PR. Ejecutar una sola vez al final del trabajo."
---

# Audit PR

Audita la rama actual contra `main` con comprobaciones reales. No presupongas que una verificación pasó.

## Secuencia

1. **Alcance.** Comprueba rama, commit base, `git status` y `git diff --name-only main...HEAD` (o `git diff main` si hay cambios sin commit) para detectar ediciones fuera de alcance.
2. **Comprobaciones locales (una vez).** `npm run typecheck`, `npm run check:guards` y `npx tsx --test <archivos afectados>`. Deja suite completa, build y smoke del servidor al CI, salvo que cambies guardados, red, núcleo de simulación o no haya CI (`npm run verify`). Si ya pasaron sobre este mismo código, no los repitas.
3. **Tamaño y cohesión.** `check:guards` avisa a partir de `500 L` y falla a partir de `750 L` (`1000 L` en `src/data/`; `*.test.*` exentos). En archivos en zona de aviso (`500–750 L`), evalúa cohesión sin forzar micro-fragmentación.
4. **Invariantes del diff.** Confirma cero `as any`/`@ts-ignore`/`@ts-expect-error` en producción de `src/`, cero `Math.random()` en rutas deterministas, respeto de fronteras `sim↔UI` y `src/data/` sin runtime de simulación/UI.
5. **Zonas protegidas y dependencias.** Confirma que no se tocaron iconos PWA de la raíz de `public/` sin autorización y que cualquier dependencia nueva en `package.json` justifica motivo, licencia y peso.
6. **Código muerto (cuando corresponda).** Si el PR retira módulos o sustituye sistemas, ejecuta `node scripts/audit-reachability.mjs` como heurística de apoyo para detectar restos huérfanos.
7. **Entrega.** En 6 líneas o menos: resultado, qué se corrigió y qué quedó sin comprobar.
