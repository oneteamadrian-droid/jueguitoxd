# Compañeros y lluvia

Contrato de la entrega y lo que cambió al construirla. Nadir, Anhel y Goran Leal pelean contigo en los Actos 2 a 4, y la lluvia de Salinar quema. Sus muertes y sus ecos son otra entrega.

## Qué sentirá quien juega

- «No estoy solo»: desde que Nadir se une en el Acto 2, alguien dispara desde tu espalda.
- «Se acuerda»: dónde se pone depende de lo que hiciste con Lía en el Acto 1. Nadie lo explica.
- «Ahora le veo la cara»: con el farol de Anhel, los cuerpos que laten se ven de lejos, con el tiempo que les queda y, si has dejado descansar a alguien, con su nombre.
- «La lluvia quema»: en el Acto 4 cruzar al raso cuesta vida, y se busca techo como se busca cobertura.
- «Valió la pena perdonarlo»: el filtro de Leal deja pasar la mitad, y lo cobra.

La regla de la entrega: la confianza no tiene barra. Un compañero no ablanda a ningún enemigo y no trae curas.

## Quién va contigo

| Acto | En el campo |
|---|---|
| 1 | Ilsa o Teo, y Reyes, sin cambios |
| 2 | Nadir, desde que se une en el patio. No baja al Descenso: «Alguien tiene que no moverse de aquí» |
| 3 | Nadir y Anhel, desde que se une con el farol |
| 4 | Dos de los tres. El tercero espera en el refugio al que entres, y Tres elige quién viene |
| 5 e interludios | Nadie |

## Qué hace y qué cuesta cada uno

| | Hace | Cuesta |
|---|---|---|
| Nadir | Busca un sitio a cubierto y dispara. Con `act1.lia.finished` se pone lejos. Falla uno de cada nueve, siempre el mismo para la misma semilla | Cada tiro sale de tu reserva (3 ligeras o 1 pesada), nunca del último cargador; maná si no llevas balas |
| Anhel | Detrás de ti con el farol, una segunda luz que se mueve. Se apaga tras `act4.watch.relieved` | No se defiende, y el Ruido va antes hacia la luz |
| Leal | Dispara poco y acierta uno de tres. Cerca de él la lluvia hace la mitad | Un botiquín en cada refugio. Sin pagar, se queda en él |
| Todos | | De rodillas, cubrirlos te expone; si no, se van hasta la siguiente salida y vuelven con venda |

## La lluvia

- Cae en las seis salas de paso y en la sala de ruta `ruta4_linea`; los dos refugios están cubiertos. Dónde hay techo está en `src/data/corrosiveRain.ts`.
- Es el veneno de siempre, más lento que el charco de ácido: un corazón cada 2,6 s al raso. Bajo techo se corta. Su mordisco no da invulnerabilidad contra el golpe siguiente.
- Quema también a los soldados vivos, que buscan techo, y no los baja del 60 %. El Ruido, los Levantados y los jefes no la sienten. A un compañero lo cansa, pero sola nunca lo pone de rodillas.
- El tramo al raso más largo entre dos techos, en cualquier plano de cualquier ruta, no pasa de 1,6 s a paso normal. Lo vigila `corrosiveRain.test.ts`.

## Qué cambió respecto al contrato inicial

- **Estado propio** (`runtime.companions`) en vez de ampliar `runtime.squadAlly`: el Acto 1 no se toca y las heridas (`squadAllyWounds.ts`) recorren a todos.
- **Techos en datos, no en el mapa LDtk:** son los mismos en las cuatro formas de cada sala, porque la guerra mueve los muros y no los cobertizos.
- **Nadir deja el puesto también si la tienen encima, le marcan el suelo o pasa 1,5 s sin ver a nadie.** Con la regla escrita duraba diez segundos y disparaba dos veces.
- **Anhel lee los nombres de su lista** (`ANHEL_LIST`): ningún cuerpo del juego llevaba nombre propio y la regla no se habría visto nunca.
- **Leal no cobra solo:** se para al entrar en el refugio y eres tú quien lo llama y paga.
- **Protocolo `1.13`:** no hay mensajes nuevos, pero un invitado con la versión anterior recibiría daño de una lluvia que no ve.

## Medidas

Las mismas salas de los Actos 2 a 4, con la misma semilla y las mismas manos: 138 golpes recibidos a solas y 156 con compañía en 21 parejas de combates, y 10 victorias en las dos. El margen permitido es un 20 % (`companionsBalance.test.ts`).
