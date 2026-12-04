---
trigger: always_on
description: "Zonas congeladas del repositorio prohibidas salvo autorización explícita en el prompt."
---

# Zonas Congeladas del Repositorio

Salvo autorización explícita en el prompt del usuario, **NO modificar, renombrar ni eliminar** archivos dentro de las siguientes zonas congeladas:

- `public/` (no dejar archivos temporales, volcados ni prototipos sueltos; todo se precachea en el Service Worker PWA)

Además, evitar agrandar los monolitos existentes (`src/core/World.ts`, `src/renderer/CanvasRenderer.ts`, `src/core/GameController.ts`) con funcionalidad nueva no relacionada; extraer a módulos dedicados bajo 500 líneas.
