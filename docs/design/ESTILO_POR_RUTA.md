# Estilo por ruta (12b): diseño en pausa

Parado el 30 de diciembre de 2026, antes de programar: entra con la entrega de salas. Nada de esto está construido ni probado; sale de leer el código en `ce8a3d1`.

## Idea central

La ruta viaja dentro de la semilla de salas: `SEMILLA@la_orilla`, y tras morir `SEMILLA@la_orilla~1`. `layoutSeed` ya va en el guardado y en la foto del cooperativo, y ya es la clave de las cachés de dibujo. Así anfitrión, invitado y partida cargada dan lo mismo sin un campo nuevo.

- Se añade en `enterWorldRegionInController` (`controllerWorldRegion.ts`), solo si se estrena región: actos 2 a 5 e interludios. El Acto 1 y las afueras, sin ruta.
- La ruta sale de `getActiveCampaignRoute(memoria) ?? 'la_linea'`, igual que en las aperturas de los actos.
- Una partida guardada sin ruta en la semilla conserva sus salas.

## Qué cambia

| Parte | Cómo |
| --- | --- |
| Forma | `pickRegionLayoutIndex`: elección de la semilla sin ruta, más un desplazamiento por ruta. Misma semilla, otra ruta, otro plano en cada sala |
| Material | `regionRooms.ts` y `roomLook.ts`: cada sala y ruta con su lugar metido dentro, también en la forma 0, que hoy no tiene |
| La línea | Más `vanguard` y `bastion`; más peso a asedio y duelo |
| La orilla | Más `port` y `civil`; más peso a rescate y huida |
| El umbral | Más `ancient`; más peso a acecho y silencio; suben `aheadShare` y `riftShare`. Los refugios siguen limpios |

## Trampas

- `rollOutingSeed` y `everyRoomDiffers` comparan semillas: `lastSeedByRegion` debe guardarla sin ruta, o se rompe la promesa de no repetir salas.
- `planActClimaxes` corta por `~`, así que la ruta cambiaría también los jefes. DIRECCION lo pide («la ruta y la semilla eligen»).
- Un invitado antiguo calcularía otro suelo: subir el protocolo (`netProtocol.ts` y `serverMultiplayer.ts`, hoy `1.6`).
- La semilla se puede escribir a mano: comprobar qué pasa si contiene `@` o `~`.
- `regionRooms.test.ts` vigila madera y ladrillo sin motivo: vale también para lo que traiga cada ruta.
- El Patio de munición no se toca.

## Pruebas que faltan

Misma semilla y dos rutas dan salas distintas en los actos 2 a 5; invitado con otra ruta en su memoria pisa el suelo del anfitrión; una partida anterior carga igual. Capturas de antes y después, también con movimiento reducido.
