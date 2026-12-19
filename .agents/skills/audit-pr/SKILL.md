---
name: audit-pr
description: "Audita una rama frente a AGENTS.md y al CI antes de entregar o abrir un PR. Ejecutar una sola vez al final del trabajo."
---

# Audit PR

Audita la rama actual contra main y entrega resultados reales. No presupongas que una comprobación pasó.

## Secuencia

1. **Identifica el alcance.** Comprueba rama, commit base, git status y archivos modificados. Usa `git diff --name-only main...HEAD` y revisa el diff completo para detectar cambios fuera de alcance.
2. **Verificación agregada.** Ejecuta `npm run verify` una sola vez. Este comando ejecuta, en orden:
   - `npm run typecheck`
   - `npm run check:guards` (límite de líneas, silencios de TypeScript, determinismo y feature-manifest)
   - `npm test`
   - `npm run build`

   Si falla un paso, detente, informa el error y no declares el PR listo. No ejecutes de nuevo cada subcomando si verify ya terminó correctamente.
3. **Tamaño de archivos.** Cuenta líneas de los archivos de producción modificados en src/. Marca error si alguno supera 500 líneas. Desde 470 líneas, informa una advertencia y evalúa cohesión; no lo conviertas en fallo automático por crecimiento neto.
4. **Reglas del diff.** Revisa que el cambio no introduzca `as any`, `@ts-ignore`, `@ts-expect-error` ni `Math.random()` en las rutas prohibidas. check:guards inspecciona el conjunto de src/; usa la inspección del diff para explicar cualquier hallazgo y su ubicación.
5. **Zonas y dependencias.** Confirma que no se modificaron archivos protegidos de la raíz de public/ sin autorización explícita. Revisa package.json, package-lock.json y electron/package.json: una dependencia nueva debe tener aprobación previa y justificación; un lockfile actualizado por una modificación autorizada no es una infracción.
6. **Auditoría de alcanzabilidad cuando corresponda.** Si el cambio elimina módulos o exports aparentemente sin uso, ejecuta `node scripts/audit-reachability.mjs --strict` y revisa también imports, llamadas dinámicas, manifiestos y tests. Este script es una heurística: su salida no autoriza por sí sola una eliminación.
7. **Entrega.** Resume en una tabla: rama/base, archivos y alcance, typecheck, guards, tests, build, zonas protegidas, dependencias y CI si está disponible. Propón título y descripción breve del PR. Indica expresamente cualquier verificación no ejecutada.

## Límites de la skill

Esta skill audita y reporta. No hace merge ni sustituye la revisión del mantenedor. Push, creación del PR y merge se hacen solo según la instrucción explícita del usuario.
