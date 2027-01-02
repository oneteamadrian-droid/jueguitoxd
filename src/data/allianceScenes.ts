/**
 * The two steps of the alliance with the Tide that are played between the truce of Act 1 and the Deposito
 * (`docs/archive/ENTREGA_DEPOSITO.md`): the queue of the furnace in Act 2 and the debt in Act 3. Words and numbers; the
 * rules run in `systems/furnaceQueue.ts` and `systems/sahriDebt.ts`.
 */
import type { StoryFactId } from '../core/types';
import type { LineKind } from './lineSoldiers';

// ---------------------------------------------------------------- the queue

/** What the truce of Act 1 left in the queue. `nobody` is a run that never had one. */
export type QueueVariant = 'teru' | 'watched' | 'broken' | 'nobody';

export const QUEUE_FACTS = { kept: 'act2.queue.kept', broken: 'act2.queue.broken' } as const satisfies Record<string, StoryFactId>;

export const QUEUE_ROOM = 'outpost_gate';

export const QUEUE_RULES = {
  /** Column of the mouth of the furnace, and the first place under it, in cells. */
  mouthCol: 20.5,
  firstRow: 2.7,
  gapPx: 62,
  /** How many are ahead of you, and how many push at once. */
  ahead: 8,
  atOnce: 3,
  turnSec: 5.5,
  /** You are in your place while you are this near to it. */
  placePx: 74,
  /** Away this long, somebody keeps it for you. */
  awaySec: 6,
  waterAtSec: 1.6,
  beatAtSec: 1.4,
  /** How much of its 4.11 s the body has beaten when they notice. */
  beatFromSec: 0.9,
  pushSec: 2.4,
  /** After a shot they look at you this long before the next one counts. */
  warnSec: 1.4,
  /** After the last one standing falls, this long passes before a round counts against you. */
  graceSec: 1,
  /** Who leaves their dead to pick up the weapon. */
  turnOnYou: 4,
  /** And how many of the dead they leave get up. */
  leftBeating: 2,
} as const;

/** From the mouth to the last one before you. Whoever the truce brought goes right before your place. */
export const QUEUE_ORDER: readonly LineKind[] = ['orillero', 'pacto', 'pacto', 'acompasador', 'pacto', 'orillero', 'pacto', 'orillero'];
export const QUEUE_LAST: Readonly<Record<QueueVariant, LineKind>> = { teru: 'ithe', watched: 'yhara', broken: 'mudo', nobody: 'orillero' };
/** Whoever comes in behind you while you wait. */
export const QUEUE_LATE: readonly LineKind[] = ['orillero', 'pacto'];

export const QUEUE_LINES = {
  sight: {
    nobody: 'Una fila hasta la boca del horno. Los dos uniformes, mezclados. Nadie habla.',
    teru: 'Una fila hasta la boca del horno. Al final está Ithe, con alguien envuelto en su capa.',
    watched: 'Una fila hasta la boca del horno. Al final está Yhara Dal, con dos cuerpos.',
    broken: 'Una fila hasta la boca del horno. Los de enfrente llevan el arma en la mano. Nadie habla.',
  },
  join: 'Ponerte en la fila',
  joinWithMedkit: 'Dejar un botiquín junto a sus heridos y ponerte en la fila',
  noMedkit: 'no te queda botiquín',
  joined: 'Bajas el arma. Nadie te mira la cara. Te miran las manos.',
  water: {
    nobody: 'Quien va delante bebe, limpia la cantimplora con la manga y te la pasa. Es sahri.',
    teru: 'Ithe te pasa su cantimplora. No te mira.',
    watched: 'Yhara no ofrece nada. Se aparta medio paso para que quepas.',
    broken: 'Nadie ofrece agua. Quien va delante ha contado tus cargadores dos veces.',
  },
  beats: {
    nobody: 'El cuerpo que tienes delante ha empezado a latir.',
    teru: 'El cuerpo que tienes delante ha empezado a latir. Lleva tu uniforme.',
    watched: 'Uno de los dos cuerpos ha empezado a latir. Es Ithe.',
    broken: 'El cuerpo que tienes delante ha empezado a latir. Todos miran tu cuchillo.',
  },
  cut: {
    nobody: 'Quien lo cargaba te toca el hombro con dos dedos y sigue andando.',
    teru: 'Ithe lo ha visto todo. Ahora sí te mira.',
    watched: 'Yo no podía.',
    broken: 'Quien va delante guarda el arma. Los demás tardan un poco más.',
  },
  rose: 'Se pone en pie en mitad de la fila, buscando con las manos a quien lo traía.',
  fell: 'Lo vuelven a tumbar entre dos. Uno lleva tu uniforme y el otro no.',
  keptPlace: 'Alguien ha puesto un casco en tu sitio, para que no te lo quiten.',
  mouth: 'Te toca. Empujas con los demás. Arde igual de los dos lados.',
  farewell: {
    nobody: 'Nadie da las gracias. En la puerta te dejan pasar primero.',
    teru: 'Ithe se queda mirando el fuego. Cuando pasas, se aparta para dejarte sitio.',
    watched: 'Hoy no nos debemos nada. Mañana, cada cual a su orilla.',
    broken: 'Nadie da las gracias. Nadie vuelve a contar tus cargadores.',
  },
  warned: 'La fila entera se vuelve hacia ti. Nadie levanta el arma. Todavía.',
  broke: 'Sueltan a sus muertos para coger las armas.',
} as const;

// ---------------------------------------------------------------- the debt

export const DEBT_FACTS = { paid: 'act3.debt.paid', broken: 'act3.debt.broken' } as const satisfies Record<string, StoryFactId>;
/** It falls in the first of the two that you win. One way or the other, nobody gets to the spire without crossing one. */
export const DEBT_ROOMS: readonly string[] = ['capacitor_nave', 'static_promenade'];
/** It fell once in this outing, whatever came of it. */
export const DEBT_MARK = 'deuda:techo';

export const DEBT_RULES = {
  calmSec: 1.6,
  /** From the first crack until it falls. Running does not help: it falls where you are. */
  crackSec: 1.2,
  hurts: 1,
  patrol: ['acompasador', 'orillero', 'mudo'] as readonly LineKind[],
  /** They come in running by the nearest door that is at least this far. */
  patrolFromPx: 340,
  aroundPx: 66,
  arrivedPx: 40,
  digSec: 4,
  /** With the truce broken one of them does not put the weapon down. */
  digBrokenSec: 6.5,
  /** Under it on your own, with nobody left who wants to help. */
  aloneSec: 3,
  /** What somebody of your squad adds by pulling too. */
  helpMult: 1.4,
  helpPx: 96,
  handBackSec: 1.8,
  noiseAtSec: 2.6,
  /** Who gets up with the noise. */
  risen: 6,
  droppedLifeSec: 90,
} as const;

export const DEBT_LINES = {
  crack: 'El techo cruje encima de ti.',
  pinned: 'No puedes mover las piernas. El arma sigue en tu mano.',
  coming: 'Tres sombras. Respiran a la vez. Vienen con el arma en alto.',
  comingBroken: 'Tres sombras. Respiran a la vez. Una ya te conoce y te apunta a la cabeza.',
  dig: 'Dejan los fusiles en el suelo y meten las manos debajo de la losa.',
  digBroken: 'Dos meten las manos debajo de la losa. La tercera no baja el arma.',
  handBack: 'Te coge el arma, le saca las balas y te la devuelve. Pesa la mitad.',
  handBackVoice: 'Para que nos dé tiempo a llegar a la puerta.',
  noise: 'El derrumbe se ha oído en todo el piso.',
  broke: 'Traían una palanca. La sueltan para disparar.',
  paid: 'Ahora estamos en paz. Cada cual a su orilla.',
  nobodyLeft: 'No queda nadie a quien devolverle nada.',
} as const;
