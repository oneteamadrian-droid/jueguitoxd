/**
 * El Descenso (`docs/design/ENTREGA_DESCENSO.md`): the loading shaft of the furnace of Act 2, five rooms that only go
 * down. Every number and every line of it is here. Stamps are those of `regionLayouts.ts`.
 */
import type { CampaignRouteId, EnemyArchetype } from '../core/types';
import type { InterludeRoomDef } from './interludes';
import type { EncounterCompositionId } from '../systems/encounterDirector';

export const DESCENT_REGION_ID = 'crucible_region_1';
/** The room with the hatch and the one the shaft comes out to. */
export const DESCENT_FROM = 'flooded_catacomb_entry';
export const DESCENT_TO = 'crucible_sanctum';
/** Lock keys. They open with a mark of the outing, never with a permanent shortcut. */
export const DESCENT_HATCH_KEY = 'descenso';
export const FIRE_DOOR_KEY = 'act2_fuego';

export const DESCENT_ROOM_IDS = ['descenso_p1', 'descenso_p2', 'descenso_p3', 'descenso_p4', 'descenso_fogon'] as const;
export type DescentRoomId = (typeof DESCENT_ROOM_IDS)[number];
/** 1 to 4, and 5 for the room at the bottom. */
export type DescentFloor = 1 | 2 | 3 | 4 | 5;

export type DescentCell = readonly [col: number, row: number];

export interface DescentRoomDef extends InterludeRoomDef {
  readonly id: DescentRoomId;
  readonly entry: DescentCell;
  /** Three floor plans: each route walks another one. The bottom has only its own. */
  readonly plans: readonly string[];
}

export const DESCENT_ROOMS: readonly DescentRoomDef[] = [
  {
    id: 'descenso_p1', name: 'El Cargadero', size: [24, 16], map: [2, 3], entry: [3, 3], doors: ['s:17>descenso_p2'], stamps: '',
    plans: [
      'W8,1,1,5 W8,9,1,3 W15,6,1,5 C4,8,2,1 C11,4,2,1 C11,11,2,1 C18,8,2,1 C20,4,1,2',
      'C5,6,4,1 C5,10,4,1 C12,6,4,1 C12,10,3,1 W19,4,1,4 W10,1,1,3 W10,13,1,2 C21,11,1,1',
      'W5,6,5,1 W14,8,6,1 O11,3,3,2 C4,10,2,1 C12,7,1,2 C17,4,2,1 C8,12,2,1',
    ],
    fights: [['descenso_p1_turno', 15, 'turno_de_colada', 'yunque_y_martillo']], lamps: '3,3,200 12,8,190 19,12,210',
  },
  {
    id: 'descenso_p2', name: 'Las Carboneras', size: [28, 16], map: [3, 3], entry: [14, 3], doors: ['s:13>descenso_p3'], stamps: '',
    plans: [
      'W6,3,1,4 W6,10,1,3 W21,3,1,4 W21,10,1,3 C10,7,2,1 C16,7,2,1 C11,11,1,2 C17,11,1,2 W9,1,1,2 W18,1,1,2',
      'W5,5,3,1 W5,11,3,1 W20,5,3,1 W20,11,3,1 W13,6,2,3 C10,10,2,1 C17,10,2,1 C9,4,1,2 C18,4,1,2',
      'O9,6,3,3 O16,6,3,3 W5,4,1,3 W22,9,1,3 C5,10,2,1 C21,6,2,1 C13,8,2,1',
    ],
    lamps: '14,3,150 24,13,90',
  },
  {
    id: 'descenso_p3', name: 'La Báscula', size: [24, 18], map: [4, 3], entry: [11, 3], doors: ['s:11>descenso_p4'], stamps: '',
    plans: [
      'W7,6,2,2 W15,6,2,2 C10,9,1,1 C13,9,1,1 C5,12,2,1 C17,12,2,1',
      'W11,6,2,3 C6,6,1,2 C17,6,1,2 C7,11,2,1 C15,11,2,1',
      'O6,7,3,2 O15,7,3,2 C11,7,2,1 C8,12,1,2 C18,12,1,1 C5,11,2,1',
    ],
    lamps: '11,3,150 12,14,190',
  },
  {
    id: 'descenso_p4', name: 'La Cola', size: [44, 12], map: [4, 2], entry: [3, 6], doors: ['e:5>descenso_fogon'], stamps: '',
    plans: [
      'W14,5,1,6 W28,1,1,6 C20,9,2,1 C34,3,2,1 W21,1,1,2',
      'W14,1,1,6 W28,5,1,6 C20,2,2,1 C34,8,2,1 W21,9,1,2',
      'W11,1,1,5 W22,6,1,5 W33,1,1,5 C16,9,2,1 C27,2,2,1',
    ],
    // Only the light of the fire, under the last door.
    lamps: '',
  },
  {
    id: 'descenso_fogon', name: 'El Fogón', size: [14, 9], map: [4, 1], entry: [2, 5], doors: ['e:4>crucible_sanctum'], stamps: '',
    plans: ['C10,6,2,1'], lamps: '',
  },
];

/** Both brakes of the second floor, one at each end, and what is used on the third. */
export const DESCENT_BRAKES: readonly DescentCell[] = [[3, 8], [24, 8]];
export const DESCENT_BELL: DescentCell = [14, 14];
/** Mouths the bodies fall from. */
export const DESCENT_CHUTES: readonly DescentCell[] = [[4, 3], [19, 3], [3, 9], [20, 9]];

/** Who waits for the furnace, in each plan of the fourth floor, from the back of the line to the front. One place is empty: it is the only way across without brushing anybody. */
export const DESCENT_QUEUES: readonly (readonly DescentCell[])[] = [
  [[6, 4], [9.4, 4], [12.8, 4.2], [16.2, 4.4], [19.2, 5.4], [22.2, 6.4], [25.2, 7.4], [31.9, 8.2], [35.2, 7], [37.6, 5.6], [11, 9.6], [11, 6.4], [35, 9.6], [35, 1.6], [27.5, 9.6], [5, 9.6], [5, 6.4], [21.5, 9.6], [30.5, 3.2]],
  [[6, 7.2], [9.4, 7.2], [12.8, 7], [16.2, 6.8], [19.2, 5.8], [22.2, 4.8], [25.2, 3.8], [31.9, 3], [35.2, 4.2], [37.6, 5.6], [18.5, 1.6], [11, 4.8], [11, 1.6], [35, 9.6], [35, 1.6], [27.5, 1.6], [5, 4.8], [5, 1.6], [30.5, 9.6]],
  [[6, 6.4], [9, 7.2], [12, 7.6], [15.2, 6.6], [18, 5], [24.2, 3.4], [27.2, 4.8], [30, 6.6], [33.2, 7.8], [36.6, 6.8], [18.5, 1.6], [35, 3.2], [27.5, 8], [20, 9.6], [12.5, 4.8], [12.5, 1.6], [5, 3.2], [21.5, 1.6], [30.5, 3.2]],
];
/** How many of them are the line itself. The rest wait by the walls, looking at the fire. */
export const DESCENT_LINE_LENGTH = 10;

export const DESCENT_RULES = {
  /** The one rule of the shaft: nobody of theirs on their feet this close to the door, for this long. The last one is stone. */
  doorClearPx: 230,
  doorClearSec: { 1: 0, 2: 1.2, 3: 1.6, 4: 8, 5: 0 } as Readonly<Record<DescentFloor, number>>,
  doorReachPx: 150,
  brakeHoldSec: 3,
  /** Second floor: who is already there and who comes with each brake. One more for each extra player. */
  coalFirst: 4,
  coalPerBrake: 5,
  coalSquads: ['turno_de_colada', 'muro_de_escudos'] as readonly EncounterCompositionId[],
  /** Seconds on the second floor before the line is cut. */
  lineCutSec: 5.5,
  /** Third floor. The chute never sends more than `scalePool`, so nobody is trapped for good. */
  cageSec: 50,
  scaleStanding: 7,
  scaleBeating: 6,
  scaleEverySec: 2.2,
  scaleMaxHere: 19,
  scalePool: 56,
  scalePoolPerPlayer: 16,
  /** They do not drag their feet here. Over the speed of any other Levantado. */
  scaleSpeedMult: 1.34,
  scaleCrowd: ['zigzag', 'feinter', 'lancer', 'harrier', 'zigzag', 'censor'] as readonly EnemyArchetype[],
  /** How much faster than the 4.11 s of everywhere else a body gets up, by floor. */
  riseRate: { 1: 1, 2: 1, 3: 1.85, 4: 1.85, 5: 1 } as Readonly<Record<DescentFloor, number>>,
  maxBeating: 12,
  /** What the fallen still carry, by floor. */
  ammoMult: { 1: 1, 2: 0.5, 3: 0, 4: 0, 5: 0 } as Readonly<Record<DescentFloor, number>>,
  /** Those who wait behind the line of the fourth floor, on the stairs. They only come if somebody knocks. */
  stairsPool: 26,
  stairsPoolPerPlayer: 8,
  stairsEverySec: 1.8,
  stairsMaxHere: 20,
  queueCrowd: ['feinter', 'zigzag', 'lancer', 'harrier'] as readonly EnemyArchetype[],
  /** Fourth floor: how far the breath of a player is heard, calm and out of breath. */
  breath: {
    calmPx: 88, pantPx: 330, risePerSec: 0.24, fallPerSec: 0.16, perDash: 0.24, perSwing: 0.05,
    tiredFrom: 0.4, tiredSlow: 0.3, tiredDash: 1.2,
    /** They turn their head this long before they come. */
    noticeSec: 0.55, forgetPerSec: 0.8, shotPx: 560, wokenSpeedMult: 1.75,
    /** After this long on his feet he knocks twice, and whoever is this close to where he stood gets up too, in twice the time. */
    knockSec: 0.6, chainPx: 470,
  },
  /** The room at the bottom. */
  seatCol: 1.62,
  seatFirstRow: 4.3,
  seatGapRows: 0.92,
  standIntentSec: 0.35,
  standUpSec: 0.9,
  companionArrivesSec: 2.6,
  companionSitsSec: 4.4,
  firstLineSec: 6,
  secondLineSec: 10.4,
} as const;

export interface DescentLine { readonly speaker: string; readonly text: string }

/** Said on the first floor by whoever went down this road with you. */
export const DESCENT_ROUTE_VOICES: Readonly<Record<CampaignRouteId, DescentLine>> = {
  la_linea: { speaker: 'kael', text: 'Abajo hacían cola para quemar a los suyos. Nadie les dijo que ya podían irse.' },
  la_orilla: { speaker: 'yhara', text: 'Ahí abajo hay gente mía esperando su turno. No la despiertes.' },
  el_umbral: { speaker: 'mara', text: 'Los de abajo no respiran. Tú sí, y te van a oír.' },
};

export const DESCENT_LINES = {
  /** With Teo at the other end, or Mara if he fell. */
  teo: ['Son cuatro pisos. Te los voy contando desde aquí.', 'Segundo. Ahí tienes los frenos de la jaula, uno en cada pun...'],
  mara: ['Son cuatro pisos, Tres. Yo los cuento y tú bajas.', 'Segundo. Los frenos están uno en cada pun...'],
  ilsaGoesDown: 'Yo bajo por la escalera de los fogoneros. Nos vemos en el fondo.',
  cut: 'El cable no llega más abajo.',
  coal: 'La carbonera está a oscuras. La jaula, quieta.',
  brakes: ['Un freno suelto. Se ha oído en todo el piso.', 'El otro cede. La puerta ya no la sujeta nadie. Nadie de los tuyos.'],
  scale: 'La tolva sigue abierta. Por ahí caen los que arriba dan por quemados.',
  cageCalled: 'La jaula sube. Despacio.',
  cageHere: 'Ya está aquí.',
  /** Korvus, the first time somebody finds the door of Olmedo shut. */
  fireDoor: [
    'Esa puerta tira del mismo calor que el horno. Mientras arda como arde, no abre.',
    'A la boca del horno se baja por el pozo de carga. Desde la Galería Nueve.',
  ],
  /** What the door says while it does not open. */
  door: { brakes: 'Sujeta por los frenos', bell: 'No hay jaula', cage: 'La jaula sube', crowded: 'Hay alguien en la puerta', stone: 'La piedra cede' },
  silence: 'No digas nada.',
  joke: 'Era un chiste.',
} as const;

/** Everything of the shaft that is heard. Guests hear it too. */
export const DESCENT_CUES = ['brake', 'cage_called', 'cage_here', 'body', 'heard', 'knock', 'line_cut', 'door'] as const;
export type DescentCueKind = (typeof DESCENT_CUES)[number];
export const isDescentCue = (kind: string | undefined): kind is DescentCueKind => DESCENT_CUES.some((k) => k === kind);

export const DESCENT_MARKS = {
  brakes: ['descenso:freno_1', 'descenso:freno_2'],
  bottom: 'descenso:fondo',
  told: 'descenso:puerta_dicha',
} as const;

const FLOOR_OF: ReadonlyMap<string, DescentFloor> = new Map(DESCENT_ROOM_IDS.map((id, i) => [id, (i + 1) as DescentFloor]));
export const getDescentFloor = (sectorId: string | null | undefined): DescentFloor | null => (sectorId ? FLOOR_OF.get(sectorId) ?? null : null);
export const isDescentRoom = (sectorId: string | null | undefined): sectorId is DescentRoomId => getDescentFloor(sectorId) !== null;
