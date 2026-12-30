/** What is read, left and decided in the rooms of each route (`src/data/routeRooms.ts`). */

export const POSITION_HELD = ['La posición aguantó. Abrid las cajas: no va a venir nadie más.'] as const;

export interface HomeScene {
  readonly sectorId: string;
  readonly arrival: readonly string[];
  readonly note: { readonly label: string; readonly lines: readonly string[] };
  readonly leave: { readonly label: string; readonly lines: readonly string[]; /** Door of the act that somebody opens from inside. */ readonly opens: string };
  readonly take: { readonly label: string; readonly lines: readonly string[] };
}

/** Somebody lives there and is not in. Nobody shoots. */
export const HOME_SCENES: readonly HomeScene[] = [
  {
    sectorId: 'ruta2_orilla',
    arrival: ['La mesa está puesta. La leña, cortada. Nadie contesta.'],
    note: { label: 'Una nota en la mesa', lines: ['«Estoy en el turno de noche. La llave, donde siempre.»', '«Si vienes herido, siéntate. Luego me lo cuentas.»'] },
    leave: { label: 'Dejar una cura junto al plato', opens: 'west_shortcut', lines: ['La dejas donde la verá al sentarse.', 'Al otro lado del patio, alguien descorre un cerrojo.'] },
    take: { label: 'Llevarse las de la casa', lines: ['La caja tenía escrito: «para cuando vuelva».'] },
  },
  {
    sectorId: 'ruta3_orilla',
    arrival: ['Una barca boca abajo hace de techo. Debajo hay una cama hecha.'],
    note: { label: 'Un cartel de redes', lines: ['«Se venden redes. También se arreglan.»', '«Pregunte por el que no habla. Golpee dos veces.»'] },
    leave: { label: 'Colgar una cura del remo', opens: 'conduit_bypass', lines: ['La cuelgas donde se ve desde la cama.', 'Dos golpes en el casco, desde fuera. Un paso se abre.'] },
    take: { label: 'Llevarse las de la bota', lines: ['Estaban dentro de una bota de niño, bien envueltas.'] },
  },
  {
    sectorId: 'ruta4_orilla',
    arrival: ['Cuatro delantales en la pared. El más pequeño dice: «Rosario».'],
    note: { label: 'Un papel en la alacena', lines: ['«Rosario lleva el compás y los demás friegan.»', '«Así no se rompe nada.»'] },
    leave: { label: 'Dejar una cura en la alacena', opens: 'shortcut_r2_tribunal', lines: ['La pones detrás de los platos, con las demás.', 'Lejos, una puerta que estaba atrancada deja de estarlo.'] },
    take: { label: 'Vaciar la alacena', lines: ['Había una por cada delantal. Faltaba la de Rosario.'] },
  },
  {
    sectorId: 'ruta5_orilla',
    arrival: ['Uniformes de los dos ejércitos en la misma percha.'],
    note: { label: 'Un cartel sobre la máquina', lines: ['«Se cose para los dos lados.»', '«El hilo es el mismo. El precio también.»'] },
    leave: { label: 'Dejar una cura en un bolsillo', opens: 'shortcut_r1_atrio', lines: ['La guerrera está a medio arreglar. La encontrará quien la recoja.', 'Alguien quita la tranca del atrio.'] },
    take: { label: 'Llevarse las del costurero', lines: ['Estaban debajo de los botones, contadas.'] },
  },
];

export interface ListeningScene {
  readonly sectorId: string;
  readonly voice: readonly string[];
  /** What is in the room and does not lie. */
  readonly clue: { readonly label: string; readonly lines: readonly string[] };
  readonly memories: readonly [string, string, string];
  readonly own: 0 | 1 | 2;
  readonly right: readonly string[];
}

export const LISTENING_WRONG = ['«No. Eso era de otro.»', 'La voz se va. Lo que respiraba al fondo, no.'] as const;

/** A voice with a Name and three memories. Only one is hers, and the room says which. */
export const LISTENING_SCENES: readonly ListeningScene[] = [
  {
    sectorId: 'ruta2_umbral',
    voice: ['«Me llamo Amadeo Sanz. Hubo alguien a mi lado.»', '«Me quedan tres recuerdos. Solo uno es mío.»'],
    clue: { label: 'Un banco para dos', lines: ['En el lado gastado hay un dedal de hombre.', 'En el otro, un libro abierto por la mitad.'] },
    memories: ['Cosías mientras ella leía', 'Leías mientras ella cosía', 'Nunca os sentasteis juntos'], own: 0,
    right: ['«Cosía yo. Ella hacía las voces.»', 'Amadeo Sanz descansa. En las salas de al lado, también callan.'],
  },
  {
    sectorId: 'ruta3_umbral',
    voice: ['«Me llamo Ofelia Prado. Entraba siempre a la misma hora.»', '«Me quedan tres recuerdos. Solo uno es mío.»'],
    clue: { label: 'Un reloj parado', lines: ['Está parado a las seis menos diez.', 'A lápiz, en la esfera: «El turno es a las seis».'] },
    memories: ['Llegabas a las seis en punto', 'Llegabas diez minutos antes', 'Un día no llegaste'], own: 1,
    right: ['«Diez minutos. Para dar cuerda a los de los demás.»', 'Ofelia Prado descansa. En las salas de al lado, también callan.'],
  },
  {
    sectorId: 'ruta4_umbral',
    voice: ['«Me llamo Lucas Adrada. Me faltaba el aire.»', '«Me quedan tres recuerdos. Solo uno es mío.»'],
    clue: { label: 'Cuarenta ganchos para máscaras', lines: ['Treinta y nueve tienen máscara y nombre.', 'En el que está vacío: «La mía la lleva Nuria».'] },
    memories: ['Te quitaron la máscara', 'Perdiste la máscara', 'Diste la máscara'], own: 2,
    right: ['«Le quedaba grande. Se reía dentro.»', 'Lucas Adrada descansa. En las salas de al lado, también callan.'],
  },
  {
    sectorId: 'ruta5_umbral',
    voice: ['«Me llamo Jacinta Olmo. Yo no salía de esta habitación.»', '«Me quedan tres recuerdos. Solo uno es mío.»'],
    clue: { label: 'Una silla frente a la puerta', lines: ['La cama está hecha. Nadie durmió nunca en ella.', 'Hay dos platos. Uno sigue tapado.'] },
    memories: ['Cuidabas a alguien enfermo', 'Esperabas a alguien', 'Te escondías de alguien'], own: 1,
    right: ['«Se le enfriaba la cena. Yo la volvía a calentar.»', 'Jacinta Olmo descansa. En las salas de al lado, también callan.'],
  },
];
