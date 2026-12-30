# Dibujo del mundo en la gráfica

**Decisión (28 dic 2026): adelante.** El mundo deja de pintarse en un canvas que se sube entero en cada fotograma y pasa a sprites de PixiJS. Va antes que la entrega 3, porque los restos y el impacto se harían dos veces.

## La medida

Sala 4 de la semilla `404`, calidad alta, Radeon 780M en Windows (Opera, Direct3D 11), ventana de 1422×712 a 1,3125x, unos 1866×934 píxeles reales. Milisegundos por fotograma, mediana, hasta que la gráfica termina. El presupuesto para 60 FPS es 16,6.

| Qué se dibuja | Normal (10 enemigos) | p95 | Cargado (35 enemigos) | p95 | MB subidos por fotograma |
|---|---|---|---|---|---|
| A. Juego de hoy, completo | 15,7 | 16,8 | **21,7** | 22,8 | 8,57 |
| B. Sala, personajes, disparos y partículas, como hoy | 10,0 | 10,9 | 14,8 | 16,0 | 8,57 |
| C. Lo mismo que B, con sprites | 5,4 | 7,0 | **7,7** | 8,4 | 0,00 |
| D. Como C, sin luces ni efectos | 2,8 | 3,6 | 3,8 | 4,3 | 0,00 |

- **Ahorro de C sobre B:** 4,6 ms en el combate normal y 7,3 ms en el cargado. Son medianas de los ahorros emparejados de cada vuelta, no la resta de las medianas de la tabla; en el cargado, los percentiles 10 y 90 son 6,9 y 7,6. Coincide el 100 % de las 12 vueltas. La regla, fijada antes de medir, pedía 3 ms en el cargado.
- **Luces y efectos (C − D):** 3,9 ms en el cargado. Caben en el presupuesto y no son el problema principal.
- **Lo que la prueba no dibuja (A − B):** 6,9 ms en el cargado. Hay que pasarlo también para quitar la subida del canvas. Si costara lo mismo que hoy, el total quedaría en unos 14,6 ms (C más A − B); es una estimación, no una medida.

Hubo una primera medida que se descartó: con bloques largos, la gráfica cambiaba de velocidad y el combate normal salía más lento que el cargado.

**Límites.** No cubre móvil, otras gráficas, el Hub, jefes ni cooperativo. No había telegrafías activas. En B y C el decorado animado estaba quieto. Cada fotograma espera a la gráfica, así que sirve para comparar caminos, no para predecir los FPS exactos.

**Repetirla:** `npm run dev` y `http://localhost:3000/?medir=sala`. El prototipo está en `src/debug/gpuSpike/` y se borra en el último PR.

## Qué cambia

| Pieza | Qué pasa con ella |
|---|---|
| `HybridRenderer.ts` | Deja de tener un `CanvasRenderer` dentro y de subir su canvas |
| `hybridChannels.ts`, `combatMaskPass.ts`, `emissiveBufferPass.ts` y el pintado por fotograma de `roomNormalMapBake.ts` | Se sustituyen por texturas que dibuja la propia gráfica. Los horneados por sala se quedan |
| `layers/canvasWorldPass.ts` y las capas que llama (unas 60 funciones) | Se quedan. Pintan sobre `GpuPen`, que convierte sus trazos en triángulos; así no hay dos versiones de cada dibujo |
| Atlas de actores, figuras, horneado de salas, luces, brillo, abismo y ondas | Se conservan |
| `CanvasRenderer.ts` | Queda como salida de emergencia sin WebGL, sin novedades desde ahora |
| Simulación, guardados, red y cooperativo | No se tocan |

## Cómo se hace: unos tres PR

1. **Combate completo.** Backend nuevo con `?renderer=gpu`: todo lo que se ve en una sala, jefes, telegrafías y textos incluidos, y los tres canales. El juego sigue abriendo el de hoy.
2. **Medida y ajuste.** Se añade el modo nuevo a `?medir=sala`, se mide en la gráfica del dueño y se recorta lo que sobre.
3. **Hub y regiones, y cambio.** Pasa a ser el predeterminado y se borra lo sustituido.

La idea inicial era reescribir a mano unas 60 funciones. Con `GpuPen` se conservan, y el primer PR cubre también lo que estaba previsto para el segundo.

El cambio se hace cuando el combate cargado completo baje de 16,6 ms en p95 en la gráfica del dueño, sin perder ninguna señal de peligro. Si no se logra, el juego se queda con el dibujo de hoy: hasta el tercer PR no se borra nada.

## Medida del juego real (29 dic 2026)

Opera, Radeon 780M, 1920×1080, calidad alta. Combate de la campaña en B3 (7 enemigos), primeros segundos:

| Modo de hoy | FPS | Fotograma p95 | Guion del dibujo, mediana / p95 |
|---|---|---|---|
| Antes | 49,6 | 33,3 ms | 17,9 / 23,9 ms |
| Después | 60 | 16,8 ms | 4,5 / 5,7 ms |

**Causa:** el grano de las figuras era un canvas de la gráfica y el horneado del atlas pinta en la CPU, así que cada figura nueva esperaba unos 15 ms a leerlo. Ahora las dos superficies están en la CPU (`figureGrain.ts`). Regla: lo que se dibuje en una superficie con `willReadFrequently` tiene que llevarlo también.

El brillo se difumina a la mitad de resolución que antes: 1 ms menos por fotograma.

**Sigue pendiente el cambio a `gpu`.** Coste completo, esperando a la gráfica: salas 4, 8 y 13, de 17,6–21,2 ms (`hybrid`) a 12–14,1 ms (`gpu`). En `?medir=sala` cargado (35 enemigos) baja de 22,6 a 19,8 ms, con p95 de 22,8: aún no cumple la regla de 16,6.
