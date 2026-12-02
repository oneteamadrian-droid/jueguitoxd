# Guía de lanzamiento (para no programadores)

Todo se hace con el navegador, sin instalar herramientas técnicas. Haz los pasos **en orden**.

---

## PARTE 1 · Subir esta versión a tu GitHub

1. Descarga y **descomprime** el ZIP que te entregué. Verás una carpeta con `src`, `public`, `server.ts`, etc.
2. Abre tu repositorio: `https://github.com/oneteamadrian-droid/jueguitoxd`
3. **Borra el workflow viejo** (si no, seguirá corriendo uno repetido):
   `.github` → `workflows` → `build.yml` → icono de **papelera** (arriba a la derecha) → **Commit changes**.
4. Pulsa **Add file → Upload files**.
5. Abre la carpeta descomprimida y **arrastra TODO su contenido** (carpetas y archivos, incluida la carpeta
   oculta `.github` y los archivos que empiezan por punto como `.npmrc`) a la zona de subida.
   - Si tu sistema no te deja ver archivos ocultos: en Windows → pestaña *Vista* → marcar *Elementos ocultos*;
     en Mac → `Cmd + Shift + .`.
   - GitHub permite 100 archivos por subida. El proyecto tiene 87, así que cabe en una sola vez.
     Si GitHub se queja, sube primero la carpeta `src` y luego el resto.
6. Abajo escribe como mensaje: `Versión 1.0 cooperativo` y pulsa **Commit changes**.
7. Ve a la pestaña **Actions**. Verás “CI (revisión automática)” ejecutándose. Espera 2–3 minutos:
   - ✅ **verde** = todo bien (tipos, 39 pruebas, compilación, arranque del servidor).
   - ❌ **rojo** = abre el paso que falló, copia el mensaje y pégamelo para arreglarlo.

> Si usas **GitHub Desktop** en vez de la web: clona el repo, copia el contenido descomprimido encima
> (reemplazando), borra `.github/workflows/build.yml`, escribe el mensaje y pulsa *Commit* y *Push*.

---

## PARTE 2 · Jugar en red local (LAN) — la forma más fácil

Necesitas un PC con Windows como anfitrión y los demás dispositivos en **la misma Wi‑Fi**.

### 2.1 Crear el `.exe` (una sola vez)
1. En GitHub: pestaña **Releases** → **Draft a new release**.
2. En *Choose a tag* escribe `v1.0.0` → **Create new tag**. Título: `v1.0.0`. Pulsa **Publish release**.
3. Ve a **Actions** → “Crear versión (Windows .exe + web)”. Tarda ~5–8 minutos.
   Al terminar (✅), el archivo `SoloUnRoguelikeNormal-Windows.exe` queda adjunto en esa Release.
   (Si lo prefieres sin crear Release: Actions → ese flujo → **Run workflow**, y descarga el archivo de la sección *Artifacts*.)

> ⚠️ Este paso (el empaquetado del `.exe`) es el único que **no pude ejecutar aquí**. Si el flujo falla,
> copia el error y pásamelo.

### 2.2 Jugar
1. Descarga el `.exe` y ábrelo. Windows mostrará dos avisos normales porque el programa no está firmado:
   - **SmartScreen**: *Más información* → *Ejecutar de todas formas*.
   - **Firewall**: marca **Redes privadas** → *Permitir acceso*. (Sin esto, los móviles no podrán conectarse.)
2. En el juego: **Multijugador** → pestaña **Red local (LAN)** → **Crear sala nueva**.
3. El lobby muestra una dirección como `http://192.168.1.20:3000` y un **código** de 5 letras.
4. En cada móvil/PC de la misma Wi‑Fi: abre **esa dirección** en Chrome → **Multijugador** → escribe el código → **Unirse**.
5. Cuando todos estén en “Listo”, el anfitrión pulsa **Iniciar partida**.

---

## PARTE 3 · Jugar online (PC + Android desde cualquier lugar)

Usa **Render** (gratis). Sirve el juego **y** las salas multijugador, con HTTPS (necesario para instalar la app en Android).

1. Crea cuenta en <https://render.com> (puedes entrar con tu GitHub).
2. **New +** → **Blueprint** → conecta tu repositorio `jueguitoxd` → **Apply**.
   Render lee `render.yaml` y construye el servidor solo (5–10 min la primera vez).
3. Te dará una dirección tipo `https://solo-un-roguelike-normal.onrender.com`. **Esa es tu web.**
4. Pásala a tus amigos: la abren, **Multijugador → Online → Crear sala** (o escriben el código para unirse).
5. En Android (Chrome): menú ⋮ → **Instalar aplicación** → queda como una app más.

Notas del plan gratuito: el servidor se “duerme” tras ~15 min sin uso; la primera visita tarda ~1 minuto
en despertar. Para evitarlo, Render ofrece un plan de pago bajo.
La voz por radio (“RADIO VOZ”) es opcional y necesita una clave `GEMINI_API_KEY` en *Environment*; sin ella el
resto del juego funciona igual.

### (Opcional) Copia estática en GitHub Pages
Settings → Pages → *Source*: **GitHub Actions**. Luego Actions → “Publicar web (GitHub Pages)” → **Run workflow**.
Esa copia permite jugar en solitario y unirse a un servidor: en **Multijugador** escribe la dirección de tu Render
en “Dirección del servidor”.

---

## PARTE 4 · Lista de comprobación antes de anunciar el juego

- [ ] Actions → **CI** en verde.
- [ ] Probaste una partida **en solitario** en tu PC y en un móvil.
- [ ] Probaste una sala con **2 dispositivos** (PC + Android) en LAN u online.
- [ ] Si usas el `.exe`: lo abriste en otro PC con Windows y apareció el aviso del Firewall.
- [ ] Si usas Render: abriste la dirección desde datos móviles (no solo Wi‑Fi).

## Si algo falla

| Síntoma | Qué hacer |
| --- | --- |
| “Este sitio no incluye el servidor multijugador” | Estás en Pages o en un archivo local: escribe la dirección de tu servidor en el recuadro. |
| No se conecta por LAN | Firewall de Windows (Redes privadas) y que todos estén en la **misma** Wi‑Fi. Algunas Wi‑Fi de invitados aíslan los dispositivos. |
| “Tu juego es de otra versión que el servidor” | Recarga con `Ctrl + F5` (o cierra y abre la app instalada). |
| La sala dice “límite de 6 jugadores” | Correcto: el máximo es 6 por sala. |
| El anfitrión se desconectó | La partida termina para todos (limitación de la v1.0); creen otra sala. |
