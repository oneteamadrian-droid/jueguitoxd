# AGENTS.md — Contrato de Ingeniería del Repositorio

Reglas técnicas y de flujo para cualquier persona o agente que trabaje en `oneteamadrian-droid/jueguitoxd` (agnóstico de herramienta o modelo). Distingue invariantes obligatorias (vigiladas por CI) de pautas de ingeniería.

**Dirección creativa del juego:** [`.agents/skills/atem-echoes/SKILL.md`](.agents/skills/atem-echoes/SKILL.md). Cárgalo solo al diseñar mecánicas, arte, historia o decidir «qué sigue»; para tareas puramente técnicas basta este archivo y el código afectado.

## 1. Fuente de verdad, alcance y optimización de cuota

- El código, los tests, las configuraciones y el CI de la rama objetivo mandan sobre cualquier documento.
- Antes de editar, comprueba rama, estado del árbol y cambios existentes; no sobrescribas trabajo ajeno ni des por vigentes auditorías históricas.
- Mantén el cambio enfocado al alcance pedido. No modifiques `server*.ts`, `electron/` o `.github/workflows/` salvo que la tarea lo requiera expresamente.
- **Eficiencia de contexto y cuota:**
  <!-- Evita quemar tokens leyendo archivos completos, cargando skills creativas en bugs técnicos o repitiendo verificaciones ya verdes -->
  - Busca símbolos/rutas antes de abrir archivos y lee solo el tramo necesario. De `ARCHITECTURE.md` y `docs/`, lee únicamente la sección que toque.
  - No cargues la skill de dirección creativa en tareas técnicas cerradas.
  - No repitas comprobaciones que ya pasaron sobre el mismo código. Muestra solo fallos y un resumen breve.
  - Si no puedes correr una verificación, indícalo explícitamente; nunca marques como verificado algo no ejecutado.

## 2. Fronteras de arquitectura (invariantes)

- `src/ui/` presenta estado y emite acciones vía `GameController` y sus contratos; nunca muta directamente la simulación.
- `src/core/`, `src/systems/`, `src/entities/` y `src/engine/` deben seguir siendo deterministas y ejecutables sin DOM (`SeededRng` / `RngStreamRegistry`, cero `Math.random()` en producción).
  <!-- Previene desincronizaciones en co-op, repeticiones no reproducibles y tests headless inestables -->
- `src/systems/` no importa estado cliente de UI/HUD (`screenClarity`, `src/ui/`). `npm run check:guards` lo vigila.
- `src/data/` contiene catálogos y configuración estática pura: puede usar `import type`, pero nunca dependencias de runtime hacia `src/systems/`, `src/renderer/` o `src/ui/`.
  <!-- Impide ciclos de importación y mantiene los catálogos reutilizables en tests y herramientas sin arrastrar simulación -->

## 3. Modularidad y tamaño orientado a contexto

<!-- El tope antiguo de 500 L fragmentó src/ en >925 archivos; 750 L (1000 L en src/data/) cabe en 1 ventana de lectura (~800 L) sin forzar microarchivos -->
- **Aviso suave (`> 500` líneas):** revisa si el módulo conserva una responsabilidad clara. Nunca obliga por sí solo a dividir código cohesivo.
- **Techo estricto (`check:guards`):** `750` líneas para archivos de producción en `src/` y `1000` líneas para catálogos estáticos en `src/data/` (`*.test.*` exentos).
- Evita crear microarchivos (`< 80` líneas) o fachadas pasamanos solo para bajar el conteo de líneas; consolida cuando mejore cohesión, legibilidad o pruebas.
- Mantén los docs de gobernanza y `ARCHITECTURE.md` por debajo de `20 KB` (límite de truncamiento en Antigravity: `24 KB`).

## 4. Tipado y pruebas

- TypeScript conserva `strict: true`.
- Prohibido `as any`, `@ts-ignore` y `@ts-expect-error` en código de producción de `src/`. Los archivos `*.test.*` están exentos para facilitar mocks y pruebas de payloads malformados.
- Añade o actualiza pruebas al cambiar simulación, combate, red, persistencia, seguridad, renderizado o flujos críticos de UI. Prueba invariantes y comportamiento observable (rangos, contratos, flujos), no cuotas artificiales ni igualdades frágiles de tuning.
- **Verificación local eficiente:** ejecuta una sola vez `npm run typecheck`, `npm run check:guards` y las pruebas afectadas con `npx tsx --test <archivos>`. El CI del PR ejecuta la suite completa, el build y el smoke del servidor: no los repitas en local salvo que cambies guardados, red, núcleo de simulación o no haya CI (en cuyo caso ejecuta `npm run verify`). Usa `npm run soak` bajo demanda antes de hitos grandes.

## 5. Flujo de entrega, evolución y guardados

- Trabaja en una rama dedicada y abre un PR hacia `main` (nunca push directo a `main`).
- Un PR está listo para fusionarse cuando: está al día con `main`, el CI está en verde, el diff completo fue revisado contra el objetivo y se borró el código sustituido en el mismo PR.
- **Evolución de guardados:** conserva compatibilidad en cambios rutinarios; en hitos de limpieza o reforma arquitectónica se permiten cortes limpios versionados (*schema bump* con migración mínima o reinicio limpio documentado) para retirar sistemas legados sin arrastrar adaptadores eternos.
  <!-- La regla antigua de retrocompatibilidad eterna impedía borrar sistemas sustituidos durante el desarrollo pre-lanzamiento -->
- Consulta al dueño antes de ejecutar cambios que contradigan decisiones vigentes de `docs/design/DECISIONES.md`, impliquen costes/despliegue/claves o sean irreversibles.

## 6. Dependencias, higiene y zonas protegidas

- Gestor y lockfile canónicos: `npm` + `package-lock.json`; Node.js `>= 22.18`.
- Se permiten dependencias nuevas si resuelven un problema real; indica motivo, licencia y peso en el PR.
- Respeta [`.agents/rules/frozen-zones.md`](.agents/rules/frozen-zones.md) para los iconos PWA en la raíz de `public/`. Usa `public/assets/` solo para assets reales del pipeline.
- No subas artefactos generados (`dist/`, `dev-dist/`, `electron/dist/`, `electron/server.cjs`, `electron/release/`) ni secretos/`.env` reales.
- Usa roles de color de `src/data/visualPalette.ts` (`getPalette`) en código nuevo del renderer.
- Mantén `ARCHITECTURE.md`, `README.md` y el resumen breve «Retomar aquí» de `docs/PROGRESS.md` alineados con el estado real cuando cambien fronteras o comandos.
