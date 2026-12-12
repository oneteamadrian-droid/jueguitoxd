# AGENTS.md — Reglas de Ingeniería y Gobierno del Repositorio

Estas reglas aplican a cualquier agente de IA o desarrollador que trabaje en `solo-un-roguelike-normal` (`oneteamadrian-droid/jueguitoxd`).

## 1. Tamaño y Modularidad de Archivos

- **Límite objetivo**: ~400 líneas por archivo de producción nuevo o refactorizado.
- **Máximo estricto**: **500 líneas** por archivo de producción en `src/` (verificado automáticamente por `npm run check:guards`). Si un módulo supera este umbral, debe dividirse por responsabilidad cohesiva antes de abrir el PR.
- **Zona roja (`>= 470` líneas)**: cualquier archivo de producción en `src/` que esté entre `470` y `500` líneas debe mantenerse con cambio neto `<= 0` (no agrandarlo; extraer nueva funcionalidad a módulos cohesivos dedicados).

## 2. Disciplina de Pull Requests y Calidad

- **Responsabilidad por PR**: cada PR debe abordar máximo 3 objetivos acotados (por ejemplo, una refactorización, un bugfix o una feature específica), sin mezclar limpieza no relacionada con cambios de lógica.
- **Verificación obligatoria antes de abrir un PR**: todos los checks locales deben pasar sin errores:
  1. `npm run typecheck` (`tsc --noEmit` con `"strict": true`)
  2. `npm run check:guards` (`node scripts/check-guards.mjs`)
  3. `npm test` (descubrimiento automático de `src/**/*.test.ts` sobre la suite completa)
  4. `npm run build` (`vite build`)
  *(Atajo equivalente: `npm run verify`)*
- No hacer push directo ni merge automático a `main`; trabajar siempre en ramas dedicadas y abrir PR para revisión.
- Todo cambio de lógica de simulación, red o UI crítica debe ir acompañado de tests automatizados que cubran el comportamiento nuevo o corregido.
- **Prohibido silenciar TypeScript:** cero usos de `as any`, `@ts-ignore` o `@ts-expect-error` en `src/`.
- **Determinismo estricto:** prohibido `Math.random()` dentro de `src/core/`, `src/systems/`, `src/entities/` y `src/engine/`; usar siempre `SeededRng` / `RngStreamRegistry`.

## 3. Dependencias y Tooling

- **Evitar a menos que sea extremadamente necesario añadir dependencias npm nuevas** (`dependencies` o `devDependencies` en `package.json` o `electron/package.json`) sin aprobación explícita previa del mantenedor.
- Usar **npm** y `package-lock.json` como gestor de paquetes canónico (en línea con `.github/workflows/ci.yml`, `Dockerfile` y `.npmrc`). No introducir lockfiles alternativos ni modificar versiones de dependencias sin motivo justificado.
- Requerimiento de entorno: Node.js `>= 22.18` (según `package.json#engines`).

## 4. Higiene del Repositorio y `public/`

- **Raíz de `public/` congelada**: los iconos y archivos PWA en la raíz (`public/icon.svg`, `public/apple-touch-icon.png`, `public/pwa-192x192.png`, `public/pwa-512x512.png`, `public/pwa-maskable-512x512.png`) no deben modificarse, renombrarse ni eliminarse sin autorización explícita. Tampoco deben dejarse archivos temporales, volcados ni prototipos sueltos dentro de `public/` (todo lo que esté en `public/` se copia a `dist/` y queda precacheado por el Service Worker PWA).
- **`public/assets/` habilitada**: `public/assets/` es la carpeta oficial del pipeline visual/sprites (`manifest.json`, spritesheets, normal maps, tilesets y mapas LDtk).
- No commitear artefactos generados de compilación o desarrollo (`dist/`, `dev-dist/`, `electron/dist/`, `electron/server.cjs`, `electron/release/`).
- No incluir secretos, claves de API ni archivos `.env` reales en commits o scripts.

## 5. Fronteras de Arquitectura

- Mantener separadas las capas: `src/ui/` (React/HUD) no debe mutar el estado interno de simulación directamente; toda interacción pasa por `GameController`.
- Mantener la simulación (`src/core/`, `src/systems/`, `src/entities/`, `src/engine/`) determinista (`SeededRng`) y libre de dependencias directas del DOM para que siga ejecutándose headless en `npm test`.
- No modificar archivos fuera del alcance explícito de la tarea (en particular `server*.ts`, `electron/` o `.github/workflows/` cuando la tarea sea solo de frontend/documentación).
- Los catálogos de contenido estático nuevo deben agregarse en `src/data/` (importando solo tipos de `src/core/types.ts` u otros módulos de `src/data/`).
