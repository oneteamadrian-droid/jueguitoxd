# jueguitoxd

Juego de acción roguelike con simulación determinista, progresión RPG, campaña, Ciudad-Hub y cooperativo de 1 a 4 jugadores. El nombre del paquete y del servicio todavía aparece como `solo-un-roguelike-normal` en parte de la configuración.

Este README es la entrada rápida al repositorio. Para reglas de trabajo y detalles técnicos, consulta la documentación enlazada abajo.

## Requisitos

- Node.js `>= 22.18` (declarado en `package.json#engines`).
- npm y `package-lock.json` como gestor y lockfile del proyecto.

## Desarrollo local

```bash
npm ci
npm run dev
```

El servidor Express integra Vite en modo middleware durante el desarrollo. Por defecto escucha en el puerto `3000`; abre `http://localhost:3000`. Puedes cambiar el puerto con la variable de entorno `PORT`.

## Renderizado

- El backend predeterminado es **Canvas 2D**.
- `?renderer=hybrid` activa el backend experimental Hybrid: Canvas 2D fuera de pantalla, presentado por PixiJS v8 con post-FX.
- `?renderer=pixi` se conserva únicamente como alias de compatibilidad hacia `hybrid`; no existe un renderer Pixi independiente.
- Hybrid vuelve a Canvas si WebGL no está disponible, falla su inicialización o se pierde el contexto.

El híbrido sigue siendo opt-in. Antes de convertirlo en predeterminado, valida en PC y móvil el mapeo del puntero, resize/orientación, rendimiento y fallback.

## Comandos principales

| Comando | Propósito |
|---|---|
| `npm run dev` | Servidor local con Vite integrado y API/WS |
| `npm run typecheck` | Comprobación de tipos |
| `npm run check:guards` | Guardas de tamaño, TypeScript, determinismo y feature manifest |
| `npm test` | Suite automática |
| `npm run build` | Build web de producción |
| `npm run verify` | Typecheck + guards + tests + build |
| `npm run build:exe` | Build y preparación del empaquetado Electron |

CI ejecuta además un smoke test del servidor de producción contra `/api/health`.

## Arquitectura y reglas del proyecto

- [Contrato de ingeniería para personas y agentes](AGENTS.md)
- [Arquitectura y fronteras del sistema](ARCHITECTURE.md)
- [Registro de auditoría de integraciones y código ambiguo](docs/integration-ledger.md)
- [Zonas protegidas de recursos PWA](.agents/rules/frozen-zones.md)
- [Skill de auditoría previa a PR](.agents/skills/audit-pr/SKILL.md)

## Flujo de contribución

1. Lee `AGENTS.md` y comprueba el estado de la rama antes de editar.
2. Trabaja en una rama dedicada y mantén el cambio enfocado.
3. Ejecuta `npm run verify` antes de entregar.
4. Abre un Pull Request hacia `main`; no hagas push directo ni merge automático a `main`.

El código, los tests, `package.json`, los manifiestos y CI son la fuente de verdad cuando una descripción documental no coincide con el comportamiento implementado.
