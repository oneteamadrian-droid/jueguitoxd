# Solo un Roguelike Normal · v1.0

Roguelike táctico de acción en Canvas (TypeScript + React + Vite). Salas procedurales, sinergias
elementales, mascotas, jefes, pactos malditos… y ahora **cooperativo para hasta 6 jugadores**
(LAN y online, PC + Android) con la dificultad adaptada al tamaño del escuadrón.

> Guía paso a paso para publicarlo: **[GUIA_LANZAMIENTO.md](GUIA_LANZAMIENTO.md)**

## Novedades de la v1.0

| Área | Qué hay |
| --- | --- |
| **Cooperativo 1–6** | Anfitrión + hasta 5 jugadores. Cada uno con su héroe, nombre y color. Jugadores **caídos** que se reaniman al acercarse un compañero (más compañeros = más rápido). La partida solo termina si caen **todos**. Los caídos se levantan con media vida al pasar de sala. |
| **Dificultad adaptada** | Vida de enemigos, cantidad de hostiles, cupo de ataques simultáneos, velocidad y oro escalan de 1 a 6 jugadores (`COOP_SCALING` en `src/core/config.ts`). |
| **Reliquias por turnos** | Al final de cada etapa cada jugador elige **su** mejora en **su** pantalla (20 s máx., luego se resuelve sola para que nadie bloquee la sala). |
| **Plataformas** | PC (navegador o `.exe`), Android (navegador / PWA instalable), cruzado entre ambos. |
| **LAN sin instalar nada** | El `.exe` de Windows lleva el servidor dentro: crea una sala y los móviles de la misma Wi‑Fi entran escribiendo la dirección que muestra el lobby. |
| **Online** | Servidor en Docker/Render incluido (`Dockerfile`, `render.yaml`). |
| **Mando** | Xbox / PlayStation / mandos Bluetooth de Android (ver abajo). |
| **Perfil guardado** | Partidas, mejor etapa, bajas y tiempo jugado (en el navegador). |
| **Reto diario** | La misma mazmorra para todos durante el día; se guarda tu mejor puntaje. |
| **Vibración** | En móviles compatibles al recibir daño, dash y jefes. Se desactiva con `localStorage['jueguitoxd.haptics']='0'`. |
| **Calidad** | 39 pruebas automáticas (incluye simulación de 6 jugadores y protocolo de red), revisión de tipos y CI en GitHub. |

## Controles

| | PC | Móvil | Mando |
| --- | --- | --- | --- |
| Mover | `WASD` | Joystick izq. | Stick izq. |
| Apuntar / disparar | Ratón / clic izq. | Joystick der. | Stick der. + `RT`/`RB` |
| Espada | Clic der. / `E` | Botón ESPADA | `B` / `LB` |
| Pulso (habilidad) | `C` | Botón PULSO | `X` |
| Dash | `Espacio` | Botón DASH | `A` |
| Interactuar | `E` | (botón contextual) | `Y` |
| Cambiar arma | `1` `2` `Q` | Barra de armas | D‑pad ◀ ▶ |
| Menú | `Esc` | Botón ‖ | `Start` |

En cooperativo el menú **no pausa** la partida (los demás siguen jugando).
Las pantallas de menú/mejoras se manejan con ratón o toque.

## Comandos

```bash
npm install          # una vez
npm run dev          # desarrollo (servidor + juego) en http://localhost:3000
npm run verify       # tipos + pruebas + compilación (lo mismo que hace GitHub)
npm run build        # genera la carpeta dist/
npm start            # sirve dist/ + salas multijugador (necesita Node 22.18 o superior)
npm run build:exe    # prepara los archivos del .exe de Windows (lo usa GitHub Actions)
```

## Arquitectura (resumen)

- **Motor**: bucle de paso fijo a 60 Hz (`src/engine`), sistemas de movimiento, armas, IA, colisiones y
  progresión (`src/systems`), estado en `World` (`src/core`).
- **Cooperativo**: el **anfitrión simula todo** (ejecuta los mismos sistemas de un jugador, una vez por héroe,
  apuntando `world.player` a cada uno). Los clientes envían su entrada a 30 Hz y reciben *snapshots* a 20 Hz
  (≈7 KB) que dibujan con interpolación. El servidor (`server.ts`) solo retransmite. Efectos y sonidos
  viajan como eventos pequeños y se reproducen con el mismo código de “game feel” que el modo solitario.
  Código clave: `src/core/netSnapshot.ts`, `src/core/GameController.ts` (sección CO‑OP), `src/engine/RemoteInput.ts`.
- **Seguridad básica del servidor**: límite de conexiones por IP, límite de mensajes de entrada por segundo,
  entradas saneadas y acotadas, detección de conexiones muertas, control de versión de protocolo.

## Limitaciones conocidas de la v1.0

- La partida vive en el dispositivo del **anfitrión**: si se va, la sala termina. Recomendado: un PC.
- Sin predicción en el cliente: el movimiento propio llega con la latencia de red (+ ~100 ms de suavizado).
  Muy bien en LAN; aceptable online con buena conexión. Es la primera mejora prevista.
- Las reliquias de fin de etapa son por turnos (no simultáneas).
- Solo la PWA servida por **HTTPS** (Render / Pages) se puede “instalar”; por LAN (`http://192.168…`) funciona como página web normal.

## Hoja de ruta sugerida (v1.1+)

1. Predicción del movimiento propio en clientes y reducción del tamaño de snapshots.
2. Reliquias simultáneas, más reliquias/enemigos/biomas, progreso permanente entre partidas.
3. Menús con mando, logros, ajustes de sonido/vibración guardados.
4. APK nativo (Capacitor) y tienda de Google Play.
