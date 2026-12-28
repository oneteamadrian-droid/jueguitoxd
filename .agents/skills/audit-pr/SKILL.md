---
name: audit-pr
description: "Audita una rama frente a AGENTS.md y al CI antes de entregar o abrir un PR. Ejecutar una sola vez al final del trabajo."
---

# Audit PR

Audita la rama actual contra main y entrega resultados reales. No presupongas que una comprobación pasó.

## Secuencia

1. **Identifica el alcance.** Comprueba rama, commit base, git status y archivos modificados. Usa `git diff --name-only main...HEAD` y revisa el diff completo para detectar cambios fuera de alcance. Si te lanzó el relevo, los cambios están sin commit: usa `git status` y `git diff main`.
2. **Comprobaciones locales, una vez.** `npm run typecheck`, `npm run check:guards` y las pruebas de lo tocado con `npx tsx --test <archivos>`. El CI ejecuta la suite completa, el build y el arranque. Usa `npm run verify` completo solo si cambian guardados, red o el núcleo de la simulación, o si no hay CI. Si ya se ejecutaron sobre este mismo código, usa ese resultado. Si algo falla, no declares el PR listo.
3. **Tamaño de archivos.** Cuenta líneas de los archivos de producción modificados en src/. Marca error si alguno supera 500 líneas. Desde 470 líneas, informa una advertencia y evalúa cohesión; no lo conviertas en fallo automático por crecimiento neto.
4. **Reglas del diff.** Revisa que el cambio no introduzca `as any`, `@ts-ignore`, `@ts-expect-error` ni `Math.random()` en las rutas prohibidas. check:guards inspecciona el conjunto de src/; usa la inspección del diff para explicar cualquier hallazgo y su ubicación.
5. **Zonas y dependencias.** Confirma que no se modificaron archivos protegidos de la raíz de public/ sin autorización explícita. Revisa package.json, package-lock.json y electron/package.json: una dependencia nueva debe indicar motivo, licencia, peso y cómo volver atrás; un lockfile actualizado por una modificación autorizada no es una infracción.
6. **Auditoría de alcanzabilidad cuando corresponda.** Si el cambio elimina módulos o exports aparentemente sin uso, ejecuta `node scripts/audit-reachability.mjs --strict` y revisa también imports, llamadas dinámicas, manifiestos y tests. Este script es una heurística: su salida no autoriza por sí sola una eliminación.
7. **Calidad.** Contesta las preguntas de «Puertas de calidad» en [atem-echoes](../atem-echoes/SKILL.md): qué nota el jugador, qué se quitó, qué quedó duplicado y si cargan las partidas anteriores.
8. **Entrega.** En seis líneas o menos: resultado, qué se corrigió y qué quedó sin comprobar.

## Límites de la skill

Esta skill audita y reporta. No hace merge. Subir la rama y abrir el PR está autorizado; fusionar o empujar a `main`, nunca. Los PR del relevo los sube, abre y fusiona el propio relevo, solo con el CI en verde; los demás los fusiona el dueño.
