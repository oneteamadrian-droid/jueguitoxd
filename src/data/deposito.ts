/**
 * The battle of the Deposito (`docs/archive/ENTREGA_DEPOSITO.md`): where the line stands, who comes and when, and what is
 * said. Words and numbers; the rules run in `systems/depositoBattle.ts`. Cells of `cenizas_l6_deposito` (28 by 20).
 */
import type { EnemyArchetype } from '../core/types';
import type { LineKind } from './lineSoldiers';

export const DEPOSITO_ROOM = 'cenizas_l6_deposito';
export const DEPOSITO_ZONE = 'cz_l6_deposito_front';
/** You kept your weapon: nobody of hers is here when you come back. */
export const DEPOSITO_LEFT_MARK = 'deposito:sin_marea';

/** The wall in the middle leaves three ways through: each of them is held by somebody, or by nobody. */
export const DEPOSITO_FLANKS = ['north', 'centre', 'south'] as const;
export type DepositoFlank = (typeof DEPOSITO_FLANKS)[number];

export type DepositoCell = readonly [col: number, row: number];
export interface DepositoPost { readonly kind: LineKind; readonly at: DepositoCell }

const post = (kind: LineKind, col: number, row: number): DepositoPost => ({ kind, at: [col, row] });

export const DEPOSITO_POSTS = {
  /** Kael, and the soldiers of the Pact: as many of them as what is left of the line. */
  kael: post('kael', 9.5, 8.4),
  pact: [post('pacto', 9.5, 11.6), post('pacto', 8.5, 10.1), post('pacto', 11.4, 8.6), post('pacto', 11.4, 11.4)],
  ilsa: post('ilsa', 10.9, 9.9),
  teo: post('teo', 7.4, 9.1),
  /** He cannot stand: he counts from behind, on a box. */
  brun: post('brun', 5.6, 8.6),
  vigil: [post('veyra', 11.3, 5.3), post('vigilia', 9.4, 3.4), post('vigilia', 11.4, 2.6)],
  yhara: post('yhara', 10.5, 16.4),
  ithe: post('ithe', 9.3, 15.5),
  tide: [post('acompasador', 9.4, 17.4), post('orillero', 11.4, 15.5), post('orillero', 11.4, 17.6), post('mudo', 8.3, 16.5)],
  /** Eight of the nine: the other one is who gives the orders. */
  nine: {
    north: [[10.4, 2.2], [9.5, 5.4], [11.4, 4.2]],
    centre: [[12.5, 9.5], [12.5, 10.6]],
    south: [[12.5, 16.5], [12.5, 17.7], [10.4, 15.1]],
  },
  /** Where the Tide goes when it hears an order that nobody gave. */
  misread: [[8.4, 6.4], [9.5, 6.6], [7.5, 7.6], [8.5, 7.5], [6.5, 6.6], [7.4, 5.6]],
} as const satisfies Record<string, DepositoPost | readonly DepositoPost[] | readonly DepositoCell[] | Record<DepositoFlank, readonly DepositoCell[]>>;

/** Where each group comes in, always from the far side. */
export const DEPOSITO_ENTRIES: Readonly<Record<DepositoFlank, readonly DepositoCell[]>> = {
  north: [[22.5, 2.5], [24.5, 3.5], [19.5, 1.6], [25.5, 1.6]],
  centre: [[21.5, 9.5], [21.5, 11.5], [25.5, 7.5], [18.5, 10.5]],
  south: [[21.5, 17.5], [24.5, 16.5], [19.5, 15.5], [25.5, 18.3]],
};
/** Dead of three armies between your own feet. */
export const DEPOSITO_DEAD: readonly DepositoCell[] = [[8.5, 6.6], [7.5, 12.6], [10.5, 13.5]];
/** The tower behind the line. Whoever goes up sees the whole room, and the whole room sees them. */
export const DEPOSITO_TOWER: DepositoCell = [5.5, 4.6];

/** Who comes. The Vigil fights without ranks: nobody among them breaks when the one who leads falls. */
export const DEPOSITO_WHO = {
  tide: ['aegis_lancer', 'feinter', 'cinder_mortar', 'lancer', 'sniper', 'zigzag'],
  vigil: ['sniper', 'bulwark', 'lancer', 'harrier'],
} as const satisfies Record<string, readonly EnemyArchetype[]>;

export interface DepositoAssault {
  readonly groups: Readonly<Record<DepositoFlank, number>>;
  /** What Kael says when it starts. */
  readonly order: string;
}

export const DEPOSITO_ASSAULTS: readonly DepositoAssault[] = [
  { groups: { north: 1, centre: 4, south: 1 }, order: 'Centro. Que se acerquen.' },
  { groups: { north: 5, centre: 1, south: 0 }, order: 'Norte. Ahora el norte.' },
  { groups: { north: 0, centre: 2, south: 5 }, order: 'Sur. Y miren al suelo.' },
  { groups: { north: 3, centre: 3, south: 3 }, order: 'Todos. Vienen todos.' },
];

export const DEPOSITO_RULES = {
  /** Before the first shot: Kael puts people in their places. */
  prologueSec: 6,
  prologueMaxSec: 20,
  /** Yhara waits this long for your weapon. Silence is an answer. */
  askSec: 14,
  /** The next assault comes after this long, or when this few are left standing. */
  assaultEverySec: 21,
  fewLeft: 2,
  /** And never before this. */
  breathSec: 3,
  maxAlive: 16,
  /** Nobody in the line stands closer than this to the next. */
  elbowPx: 34,
  /** Nobody comes in closer than this to a player. */
  clearancePx: 380,
  /** A single breath: they all fire at once, and then nobody does. */
  volleyEverySec: 3.6,
  volleyAimSec: 0.8,
  volleyHitsOneOf: 2,
  /** The nine get up alone, before anybody could hold them up. */
  nineUpSec: 6.5,
  /** Brun counts out loud, and the Pact fires a little sooner. */
  brunCadence: 0.82,
  /** Under the rain with nobody's filters, whoever holds the line tires. */
  rainEverySec: 9,
  /** The ones who would have been at your side. */
  hostileExtra: 2,
  portavoces: 3,
  /** How far the centre walks out behind a voice. */
  luredCols: 5,
  lastWords: 3,
} as const;

export const DEPOSITO_LINES = {
  sight: {
    ithe: 'La trinchera del sur respira a la vez. Ithe repite cada orden en voz baja.',
    breath: 'La trinchera del sur respira a la vez. Nadie les ha explicado nada.',
    misread: 'Yhara está en el sur con los suyos. Nadie traduce. Se entienden con la mano.',
    strained: 'En el sur hay pocos sahri, y cada cual respira por su cuenta.',
    hostile: 'En el sur hay una trinchera sahri. Mira hacia aquí.',
    alone: 'En el sur no hay nadie. La tierra está abierta para quien no vino.',
  },
  north: {
    veyra: 'Veyra ocupa el norte con su guardia. Saluda a Kael. Kael tarda en contestar.',
    nobody: 'Por el norte baja la Vigilia de Sal. No viene a ayudar.',
  },
  nine: 'Ocho uniformes viejos se reparten entre los huecos. Kael da las órdenes sin mirarte.',
  gap: 'Kael deja un puesto vacío y no dice de quién era.',
  kael: 'Norte, centro y sur. Quien caiga, se levanta. Quien pueda, levanta.',
  ask: 'Tu arma. Hasta que acabe. Tú ya sabes por qué.',
  give: 'Entregarle el arma que llevas en la mano',
  keep: 'Quedarte el arma',
  given: 'Yhara se cuelga tu arma a la espalda y vuelve a su sitio.',
  kept: 'Yhara no lo pide dos veces. Se lleva a los suyos.',
  noWeapon: 'La tiene Yhara.',
  broken: {
    north: 'Han pasado por el norte.',
    centre: 'Han pasado por el centro.',
    south: 'Han pasado por el sur.',
  },
  misread: 'Kael levanta la mano. En el sur lo entienden al revés y salen de la trinchera.',
  back: 'Yhara les hace volver. Por el camino nadie cuenta cuántos faltan.',
  falseVoice: '¡Adelante! ¡Todos fuera, ahora!',
  falseVoiceSeen: 'Es la voz de Kael. Kael está a tu lado con la boca cerrada.',
  silenced: 'La voz se corta. En el centro, los que quedan vuelven a su sitio.',
  towerAsk: 'Pedirle a Nadir que suba',
  /** Nadir, on her way up and once she is there. */
  tower: 'Dije que no volvía a subir a una torre.',
  towerView: 'Desde arriba los veo a todos. Y ellos a mí.',
  returned: 'Yhara te devuelve el arma. La ha limpiado.',
  /** Who is left says one thing. Three at most, in this order. */
  last: {
    nobody: 'No queda nadie en la línea a quien preguntarle nada.',
    yhara: 'He contado a los míos dos veces. Cuenta tú a los tuyos.',
    veyra: 'El alto el fuego aguanta hasta que salga el sol. Después no prometo nada.',
    kael: 'El resto es tuyo. Ella no va a hablar conmigo.',
    teo: 'Sigo aquí. Dilo en voz alta, que yo no me lo creo.',
    ilsa: 'Me quedan dos vendas. Que nadie se haga el valiente.',
    brun: 'Uno por uno, los he contado. No me pidas el número.',
  },
} as const;

// ---------------------------------------------------------------- the false voice, paid in advance

export const FALSE_VOICE_ROOM = 'cenizas_l4_crater_eclipse';
export const FALSE_VOICE_ZONE = 'cz_l4_crater_line';
export const FALSE_VOICE_MARK = 'voz_falsa:crater';
export const FALSE_VOICE = {
  calmSec: 1.4,
  /** Where the voice comes from, and where the soldier who walks ahead of you sets off. */
  bend: [20.5, 5.5] as DepositoCell,
  from: [13.5, 5] as DepositoCell,
  arriveSec: 7,
  call: 'Aquí, detrás del recodo. Estoy herido. Rápido.',
  goes: 'El soldado que iba delante de ti reconoce la voz de Kael y echa a correr.',
  sprung: 'No hay ningún Kael detrás del recodo.',
  over: 'Recoges su placa. En la línea de Kael va a faltar un puesto.',
} as const;
