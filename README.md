# Atem: Echoes

Juego de acción roguelike con simulación determinista, progresión RPG, campaña, Ciudad-Hub y cooperativo de 1 a 4 jugadores. El paquete npm, el servicio de Render y el `id` de la PWA conservan el identificador técnico `solo-un-roguelike-normal` para no romper instalaciones ni despliegues.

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

- El backend predeterminado es **`hybrid`** (Canvas 2D fuera de pantalla, presentado por PixiJS v8 con iluminación diferida, abismo GPU y post-FX).
- `?renderer=canvas` es el fallback explícito a Canvas 2D directo (y cualquier valor inválido o vacío de `?renderer=` también usa `canvas`).
- `?renderer=pixi` se conserva únicamente como alias de compatibilidad hacia `hybrid`; no existe un renderer Pixi independiente.
- Hybrid vuelve automáticamente a `canvas` si WebGL no está disponible, falla su inicialización o se pierde el contexto.

## Comandos principales

| Comando | Propósito |
|---|---|
| `npm run dev` | Servidor local con Vite integrado y API/WS |
| `npm run typecheck` | Comprobación de tipos |
| `npm run check:guards` | Guardas de tamaño (`750 L` / `1000 L` en `src/data/`), TypeScript en producción, determinismo y fronteras de capas |
| `npm test` | Suite automática |
| `npm run build` | Build web de producción |
| `npm run verify` | Typecheck + guards + tests + build |
| `npm run build:exe` | Build y preparación del empaquetado Electron |

CI ejecuta además un smoke test del servidor de producción contra `/api/health`.

## Arquitectura y reglas del proyecto

- [Forma de trabajo y dirección del juego (skill)](.agents/skills/atem-echoes/SKILL.md)
- [Diseño vigente: decisiones, visión, historia, rutas, jugabilidad y sensación](docs/design/)
- [Contrato de ingeniería para personas y agentes](AGENTS.md)
- [Arquitectura y fronteras del sistema](ARCHITECTURE.md)
- [Biblia visual del Acto 1](docs/art/VISUAL_BIBLE.md) y [progreso del plan](docs/PROGRESS.md)
- [Registro histórico de auditoría de integraciones (archivo)](docs/archive/integration-ledger.md)
- [Zonas protegidas de recursos PWA](.agents/rules/frozen-zones.md)
- [Skill de auditoría previa a PR](.agents/skills/audit-pr/SKILL.md)

## Flujo de contribución

1. Lee `AGENTS.md` y comprueba el estado de la rama antes de editar.
2. Trabaja en una rama dedicada y mantén el cambio enfocado.
3. Ejecuta las comprobaciones locales de `AGENTS.md`; el CI ejecuta el resto.
4. Abre un Pull Request hacia `main`; no hagas push directo a `main`. Las condiciones de entrega y verificación están en [AGENTS.md](AGENTS.md).

El código, los tests, `package.json`, los manifiestos y CI son la fuente de verdad cuando una descripción documental no coincide con el comportamiento implementado.
