---
trigger: always_on
description: "Protege únicamente los recursos PWA de la raíz de public/. Las demás reglas de ingeniería viven en AGENTS.md."
---

# Zonas protegidas de public/

Esta regla evita que un cambio incidental rompa iconos, instalación PWA o caché de distribución. No congela el pipeline de assets del juego.

## Raíz de public/

No modificar, renombrar ni eliminar sin autorización explícita del usuario:

- public/icon.svg
- public/apple-touch-icon.png
- public/pwa-192x192.png
- public/pwa-512x512.png
- public/pwa-maskable-512x512.png

No dejar archivos temporales, volcados, prototipos ni recursos experimentales sueltos en la raíz de public/: Vite copia esa carpeta al build y los recursos pueden terminar incluidos en la distribución o en el precache PWA.

## Ubicación habilitada: public/assets/

public/assets/ está habilitada para los recursos reales del juego y su pipeline: manifest.json, spritesheets, tilesets, normal maps y mapas LDtk.

Que la carpeta esté habilitada no convierte cualquier archivo en válido: los assets incorporados deben corresponder al pipeline y a las rutas/manifiestos que los consumen. Mantén los prototipos fuera del árbol de distribución.

## Alcance de esta regla

- Una autorización para modificar un recurso protegido se limita al archivo y propósito autorizados; no desbloquea automáticamente los demás.
- Los límites de tamaño, determinismo, dependencias y calidad de código se definen únicamente en AGENTS.md. No se duplican aquí.
