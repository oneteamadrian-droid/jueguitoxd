# AGENTS.md — Contrato de Ingeniería del Repositorio

Estas pautas orientan a cualquier persona o agente que trabaje en `oneteamadrian-droid/jueguitoxd`. Distinguen las invariantes técnicas de las preferencias de trabajo: las primeras se cumplen; las segundas se aplican con criterio y sin fragmentar artificialmente el proyecto.

## 1. Fuente de verdad y alcance

- El código, las pruebas, las configuraciones y el CI de la rama objetivo son la fuente de verdad sobre el comportamiento actual. La documentación describe ese estado, pero no lo reemplaza.
- Antes de trabajar, comprueba la rama, el estado del árbol, el commit base y los cambios existentes. No sobrescribas trabajo ajeno ni asumas que un handoff o una auditoría histórica siguen vigentes.
- Mantén el cambio dentro del alcance solicitado. Una tarea documental no autoriza cambios en lógica de juego, servidor, empaquetado o despliegue.
- Si una decisión afecta identidad, reglas de juego, balance o producto y no está definida en el código o en una instrucción explícita, documenta la incertidumbre; no la conviertas en una decisión unilateral.

## 2. Fronteras de arquitectura

- `src/ui/` presenta estado y emite acciones; no debe mutar directamente el estado interno de simulación. Las interacciones pasan por `GameController` y sus contratos.
- La simulación de `src/core/`, `src/systems/`, `src/entities/` y `src/engine/` debe permanecer determinista y ejecutable sin DOM para permitir pruebas headless.
- Los catálogos estáticos nuevos van en `src/data/`. Deben importar únicamente tipos de `src/core/types.ts` u otros módulos permitidos de `src/data/`; evita introducir dependencias de runtime hacia la simulación.
- No modifiques `server*.ts`, `electron/` o `.github/workflows/` en una tarea limitada a frontend o documentación, salvo que el alcance lo autorice expresamente.

## 3. Modularidad y tamaño

- **Límite estricto:** los archivos de producción dentro de `src/` no pueden superar 500 líneas. `npm run check:guards` lo verifica.
- **Objetivo orientativo:** alrededor de 400 líneas es una referencia para módulos nuevos o refactorizados, no una cuota ni una razón para dividir código cohesivo.
- **Zona de atención:** desde 470 líneas, revisa si el módulo conserva una responsabilidad clara y si la nueva lógica merece un módulo separado. La guarda solo informa esta zona; no impone por sí misma un límite de crecimiento neto.
- Extrae código cuando mejore la cohesión, las pruebas o la comprensión. No crees archivos diminutos ni capas adicionales solo para cumplir una cifra.

## 4. Calidad, pruebas y Pull Requests

- Each PR delivers a change the player notices or removes a concrete bug or technical limit. Rewrites and replacing whole systems are allowed; delete the replaced code. Large changes use playable milestones and a known rollback point.
- Añade o ajusta pruebas cuando cambies comportamiento de simulación, combate, red, persistencia, seguridad, renderizado o flujos críticos de UI. Prueba invariantes observables, no cuotas artificiales de líneas o número de tests.
- Antes de entregar cambios, ejecuta `npm run verify`. Es el comando agregado para typecheck, guardas, tests y build. No repitas por separado los mismos comandos si ya completaste `verify`, salvo que necesites diagnosticar un fallo.
- CI ejecuta además una comprobación de arranque del servidor en producción; no confundas ese paso de CI con el contenido de `npm run verify`.
- Trabaja en una rama dedicada y abre un PR hacia `main`. No hagas push directo ni merge automático a `main`. La revisión y el merge corresponden al mantenedor.
- Todo contenido nuevo responde en su PR las cinco preguntas de docs/lore/CANON.md. Para escribir texto de juego, parte de docs/lore/BIBLE.md, que indica qué archivo leer.
- Si no puedes ejecutar una comprobación, informa qué quedó sin ejecutar; nunca marques como verificado algo que no corriste.

## 5. Tipado y determinismo

- TypeScript debe conservar `strict: true`.
- En `src/` no uses `as any`, `@ts-ignore` ni `@ts-expect-error`. Corrige el tipo o introduce un contrato explícito.
- No uses `Math.random()` en `src/core/`, `src/systems/`, `src/entities/` ni `src/engine/`. Usa `SeededRng` y los streams de `RngStreamRegistry` que correspondan.
- La guarda `npm run check:guards` comprueba también que las entradas de `scripts/feature-manifest.json` sigan apuntando a archivos, exports y llamadores de producción existentes. No elimines una entrada para ocultar una integración rota: actualiza el manifiesto cuando una feature se retire de verdad.
- Registra toda feature y contenido nuevo en `scripts/feature-manifest.json`; los números de balance aprobados viven en `src/data/lockedBalanceNumbers.test.ts`.

## 6. Dependencias y tooling

- Usa npm y `package-lock.json` como gestor y lockfile canónicos.
- El entorno del proyecto requiere Node.js `>= 22.18`.
- New dependencies, libraries or an engine change are allowed when the task spec lists them (that is the owner's approval) with license, bundle impact and rollback. An engine or renderer migration needs a measured spike first.
- No introduzcas lockfiles alternativos ni cambies versiones sin una razón verificable.

## 7. Higiene, secretos y zonas protegidas

- La raíz de `public/` contiene iconos y recursos PWA protegidos. Consulta `.agents/rules/frozen-zones.md` antes de tocar esos archivos.
- `public/assets/` es la ubicación habilitada para assets reales del juego: spritesheets, tilesets, normal maps, mapas LDtk y su manifiesto. No la uses como depósito de prototipos, volcados o temporales.
- No subas artefactos generados como `dist/`, `dev-dist/`, `electron/dist/`, `electron/server.cjs` o `electron/release/`.
- No incluyas secretos, claves, tokens ni archivos `.env` reales en commits. Usa `.env.example` para documentar variables no sensibles.
- Los roles de color provienen de `src/data/visualPalette.ts` (`getPalette`); no hardcodees colores en código nuevo del renderer.

## 8. Mantenimiento de documentación

- Actualiza `ARCHITECTURE.md` cuando cambien las fronteras, los flujos o los backends. Verifica las rutas y nombres contra el código antes de afirmarlos.
- Trata `docs/integration-ledger.md` como registro de auditoría: sus estados deben incluir procedencia y fecha/commit, y una propuesta de eliminación nunca equivale a autorización para borrar.
- Mantén los comandos, versiones y rutas de `README.md` alineados con `package.json`, los scripts y CI.
- Distingue hechos comprobados, decisiones vigentes, propuestas y cuestiones abiertas. Evita cifras volátiles en documentos que deban durar.
