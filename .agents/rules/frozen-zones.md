---
trigger: glob
globs: "public/**"
description: "Protege los recursos PWA de la raíz de public/ y delimita public/assets/."
---

# Zonas protegidas de public/

Evita que un cambio incidental rompa iconos, instalación PWA o caché de distribución. No congela el pipeline de assets del juego.

## Raíz de public/

No modificar, renombrar ni eliminar sin autorización explícita del usuario:

- `public/icon.svg`
- `public/apple-touch-icon.png`
- `public/pwa-192x192.png`
- `public/pwa-512x512.png`
- `public/pwa-maskable-512x512.png`

No dejar temporales, volcados ni prototipos sueltos en la raíz de `public/` (Vite copia todo al build y precache PWA).

## Ubicación habilitada: `public/assets/`

Habilitada para assets reales del pipeline (`manifest.json`, spritesheets, tilesets, normal maps y mapas LDtk). Mantén prototipos fuera del árbol de distribución.
