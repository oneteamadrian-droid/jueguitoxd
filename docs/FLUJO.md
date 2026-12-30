# Flujo de trabajo: entregas que se fusionan solas

El dueño lo pidió el 30 de diciembre de 2026: calidad, plan y automatización, sin que tenga que intervenir, con fusión automática. Sustituye al relevo de PowerShell, que queda retirado.

## Por qué no se repite el relevo

El relevo fusionaba con el CI en verde y nada más. Nadie miraba la pantalla, cada orden era un trozo suelto y nadie respondía del conjunto. Aquí Claude dirige cada entrega de principio a fin y **el CI en verde es necesario, pero no basta**.

## Una entrega

1. **Plan.** Claude escribe qué notará el jugador, con qué se compara (sala, figura o referencia concreta), qué se borra y qué no se puede perder. La entrega abarca todo el juego al que afecta, no una sola sala.
2. **Primer ejemplo.** Claude construye el primero de cada cosa y fija el listón.
3. **Reparto.** agy (Gemini Neon, esfuerzo alto) extiende lo que ya tiene ejemplo, según [ORDENES](ORDENES.md). Trabaja en un clon aparte y nunca sube ni fusiona.
4. **Revisión.** Claude lee todo el diff de agy, corrige y lo une en la rama de la entrega.
5. **Puertas.** Se cumplen las de abajo y Claude fusiona el PR. «Sola» quiere decir sin el dueño: a propósito no hay un robot en GitHub que fusione al ver el CI en verde, porque ese no puede leer el diff ni mirar las capturas. Antes se atienden los comentarios que haya en el PR.
6. **Aviso.** Una nota corta al dueño: qué cambió, qué mirar al jugar y qué quedó sin comprobar. No espera respuesta.
7. **Siguiente.** Se pasa a la próxima entrega de [ROADMAP](ROADMAP.md). Lo que el dueño encuentre jugando va antes.

Como máximo dos entregas a la vez, y nunca sobre los mismos archivos. Cada tres, una de consolidación.

## Puertas para fusionar

Todas, sobre el último commit de la rama:

1. **Al día:** la rama incluye el `main` actual. Si `main` se movió, se actualiza y el CI corre otra vez.
2. **CI en verde** en ese commit exacto: tipos, guardas, suite completa, build y arranque del servidor.
3. **Diff revisado entero** contra el plan de la entrega y las «Puertas de calidad» de la [skill](../.agents/skills/atem-echoes/SKILL.md). Es una lectura aparte, después de terminar. También se revisa así lo que programó Claude. Ningún hallazgo serio queda abierto.
4. **Visto, si cambia algo visible:** capturas de antes y después en varios actos, también con movimiento reducido. Mejora lo anterior y no pierde nada de [PLACES](art/PLACES.md). Si hay duda, no mejora.
5. **Partidas y cooperativo:** si cambia un guardado o el protocolo, una prueba carga una partida anterior y otra cubre al invitado.
6. **Rendimiento:** si toca el dibujo o la simulación de cada frame, se mide antes y después y no empeora de forma apreciable.
7. **Nota honrada en el PR:** qué no se comprobó. No se espera al playtest del dueño para fusionar.

Se fusiona con commit de fusión, sin aplastar, para poder deshacer la entrega entera de una vez.

## Lo que no se fusiona solo

El PR queda abierto y se hace una sola pregunta, con recomendación, mientras sigue otro trabajo:

- Borra o rompe partidas guardadas.
- Contradice [DECISIONES](design/DECISIONES.md).
- Cuesta dinero, toca claves, cuentas, despliegue o `.github/`.
- Cambia las puertas de este documento.

## Si algo falla

| Qué falla | Qué se hace |
| --- | --- |
| La entrega de agy no cumple | Una corrección concreta a agy. Si vuelve a fallar, la termina Claude |
| CI en rojo | Se busca la causa y se arregla en la rama. Nunca se salta, borra ni afloja una prueba para que pase |
| No pasa la revisión o las capturas | No se fusiona. Se rehace esa parte |
| Tres intentos por la misma causa | Se para esa entrega, se cuenta al dueño en dos líneas y se sigue con otra que no dependa de ella |
| `main` queda en rojo tras fusionar | Lo primero: revertir la entrega con un PR y arreglarla en su rama |
| Al dueño no le gusta algo jugando | Va primero. Se corrige o se revierte, y la causa se añade a estas puertas |
| Se acaba la cuota de agy | Sigue Claude. No se cambia a un modelo menor |
| Se corta el trabajo a medias | La rama subida y «Retomar aquí» de [PROGRESS](PROGRESS.md) bastan para continuar |
