---
trigger: always_on
description: "Zonas congeladas del repositorio prohibidas salvo autorización explícita en el prompt."
---

# Zonas Congeladas del Repositorio

Salvo autorización explícita en el prompt del usuario, **NO modificar, renombrar ni eliminar** archivos dentro de las siguientes zonas congeladas:

- **Raíz de `public/`** (`public/icon.svg`, `public/apple-touch-icon.png`, `public/pwa-192x192.png`, `public/pwa-512x512.png`, `public/pwa-maskable-512x512.png` y no dejar archivos temporales, volcados ni prototipos sueltos en `public/`; todo se precachea en el Service Worker PWA).
- **Excepción habilitada**: `public/assets/` está habilitada para el pipeline visual/sprites (`manifest.json`, spritesheets, tilesets, normal maps y mapas).

Además, rige la regla general de tamaño en `src/`: todos los archivos de producción deben mantenerse en **`<= 500` líneas**, y cualquier archivo en **zona roja (`>= 470` líneas)** debe conservar cambio **neto `<= 0`** (extraer nueva funcionalidad a módulos cohesivos dedicados).
