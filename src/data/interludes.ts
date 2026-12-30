/**
 * The three places between acts (`docs/design/DIRECCION.md`, "Más historia, sin partir la que hay"). They are drawn by
 * hand in cells instead of in LDtk, and `core/worldRegion/interludeRegions.ts` turns them into ordinary regions, so
 * everything that works in an act works here. Stamps are those of `regionLayouts.ts`.
 */
import type { BiomeId } from '../core/types';
import type { InteractableNodeKind } from '../core/worldRegion/worldRegionTypes';
import type { EncounterCompositionId } from '../systems/encounterDirector';

export type InterludeRegionId = 'interlude_diques' | 'interlude_cal' | 'interlude_pozo';
/** `side:first cell of the opening>room it leads to`. */
export type InterludeDoor = `${'n' | 'e' | 's' | 'w'}:${number}>${string}`;

export interface InterludeRoomDef {
  readonly id: string;
  readonly name: string;
  readonly size: readonly [cols: number, rows: number];
  readonly map: readonly [x: number, y: number];
  readonly stamps: string;
  /** Floor under water, as `x,y,w,h` in cells. */
  readonly water?: string;
  readonly doors: readonly InterludeDoor[];
  /** Cell where the outing begins, in the first room. */
  readonly entry?: readonly [number, number];
  readonly nodes?: readonly (readonly [id: string, kind: InteractableNodeKind, col: number, row: number, label: string])[];
  readonly fights?: readonly (readonly [id: string, budget: number, ...squads: EncounterCompositionId[]])[];
  /** `col,row,radius` of each lamp. */
  readonly lamps: string;
}

export interface InterludeDef {
  readonly id: InterludeRegionId;
  readonly title: string;
  /** It is played on the way to this act, the first time. */
  readonly beforeActId: 'act_3_veil' | 'act_4_ashes' | 'act_5_throne';
  readonly biomeId: BiomeId;
  readonly biomeIndex: number;
  readonly ambient: string;
  readonly lamp: string;
  readonly rooms: readonly InterludeRoomDef[];
}

/** Columns where the channel of the gates is cut by a sluice. The opening is wherever the plan left it. */
export const SLUICE_COLS: readonly number[] = [13, 26, 39];

/** A wall across the channel with an opening of three cells. */
const cut = (col: number, open: number): string => `W${col},1,1,${open - 1} W${col},${open + 3},1,${14 - open}`;

export const CHANNEL_PLANS = {
  map: `W5,1,1,11 W9,6,1,11 ${cut(13, 8)} W17,6,1,11 W21,1,1,11 ${cut(26, 3)} W30,1,1,11 W34,6,1,11 ${cut(39, 11)} C44,6,1,3 C47,11,2,1`,
  contrario: `W5,6,1,11 W9,1,1,11 ${cut(13, 4)} W17,1,1,11 W21,6,1,11 ${cut(26, 12)} W30,6,1,11 W34,1,1,11 ${cut(39, 5)} C43,10,1,3 C46,4,2,1`,
  derrumbe: `W6,1,1,10 W10,7,1,10 ${cut(13, 11)} W16,1,2,6 W16,10,2,7 W22,4,1,9 ${cut(26, 7)} W30,1,1,6 W30,10,1,7 W35,4,1,9 ${cut(39, 3)} C44,12,2,1 C47,5,1,3`,
  islas: `W5,4,1,9 W9,1,1,6 W9,10,1,7 ${cut(13, 2)} W18,7,1,10 W22,1,1,10 ${cut(26, 11)} W31,4,1,9 W35,1,1,11 ${cut(39, 12)} C42,5,2,1 C46,8,1,3`,
} as const;

export const INTERLUDES: readonly InterludeDef[] = [
  {
    id: 'interlude_diques', title: 'Los Diques', beforeActId: 'act_3_veil', biomeId: 'ice', biomeIndex: 2, ambient: '#8f9c97', lamp: '#e0b070',
    rooms: [
      {
        id: 'diques_r1_caseta', name: 'La Caseta del Compuertero', size: [20, 14], map: [0, 1],
        stamps: 'W7,1,1,4 C4,9,2,1 C12,10,3,1', doors: ['e:6>diques_l1_monumento'], entry: [4, 7],
        nodes: [['diques_r1_return_amarra', 'npc_hub', 3, 3, 'Regreso a Amarra'], ['diques_r1_camp', 'camp_forge', 11, 6, 'Estufa · La caseta']],
        lamps: '3,3,200 11,6,280 17,6,180',
      },
      {
        id: 'diques_l1_monumento', name: 'El Monumento', size: [26, 16], map: [1, 1],
        stamps: 'O2,12,6,3 O18,12,6,3 C8,8,1,2 C17,8,1,2', water: '2,10,22,2',
        doors: ['w:7>diques_r1_caseta', 'e:7>diques_l2_lavanderia', 's:12>diques_l3_casco'],
        lamps: '4,7,200 9,5,300 21,7,190',
      },
      {
        id: 'diques_l2_lavanderia', name: 'La Lavandería', size: [24, 16], map: [2, 1],
        stamps: 'C6,4,2,2 C11,4,2,2 C16,4,2,2 C6,10,2,2 C11,10,2,2 C16,10,2,2', water: '4,2,16,12',
        doors: ['w:7>diques_l1_monumento'],
        fights: [['diq_l2_lavanderia', 12, 'emboscada_de_eco', 'los_mal_recordados']],
        lamps: '4,7,190 12,3,220 19,12,200',
      },
      {
        id: 'diques_l3_casco', name: 'El Casco Partido', size: [28, 18], map: [1, 2],
        stamps: 'W6,6,1,6 W21,6,1,6 O11,10,5,3 B13,10,1,3 C9,5,2,1 C17,5,2,1 C9,14,2,1 C17,14,2,1', water: '8,8,12,8',
        doors: ['n:13>diques_l1_monumento', 'e:8>diques_l4_compuertas'],
        fights: [['diq_l3_casco', 14, 'retirada_repetida', 'yunque_y_martillo', 'presion_de_recursos']],
        lamps: '4,4,200 14,7,260 24,9,190 7,15,180',
      },
      {
        id: 'diques_l4_compuertas', name: 'Las Compuertas', size: [52, 18], map: [2, 2],
        stamps: CHANNEL_PLANS.map, doors: ['w:8>diques_l3_casco'],
        lamps: '3,8,180 11,3,210 19,14,200 28,4,210 37,14,200 44,3,240 49,9,220',
      },
    ],
  },
  {
    id: 'interlude_cal', title: 'Puerto Cal', beforeActId: 'act_4_ashes', biomeId: 'toxic', biomeIndex: 3, ambient: '#a39c8d', lamp: '#e8bd7c',
    rooms: [
      {
        id: 'cal_r1_apeadero', name: 'El Apeadero', size: [20, 14], map: [0, 1],
        stamps: 'W13,1,1,4 C5,10,3,1 C15,10,2,1', doors: ['e:7>cal_l1_calle_mayor'], entry: [4, 7],
        nodes: [['cal_r1_return_amarra', 'npc_hub', 3, 3, 'Regreso a Amarra'], ['cal_r1_camp', 'camp_forge', 10, 7, 'Estufa · El apeadero']],
        lamps: '3,3,200 10,7,280 17,7,180',
      },
      {
        id: 'cal_l1_calle_mayor', name: 'La Calle Mayor', size: [30, 16], map: [1, 1],
        stamps: 'W5,1,4,3 W13,1,4,3 W5,12,4,3 W21,12,4,3 C10,7,1,2 C15,9,3,1 C20,6,1,2',
        doors: ['w:7>cal_r1_apeadero', 'n:20>cal_l2_cafe', 'e:7>cal_l3_casas'],
        fights: [['cal_l1_calle', 14, 'reloj_de_prioridad', 'turno_de_colada', 'los_del_grano']],
        lamps: '4,7,190 11,5,220 21,4,230 25,9,190',
      },
      {
        id: 'cal_l2_cafe', name: 'El Café de los Músicos', size: [22, 14], map: [1, 0],
        stamps: 'C4,4,2,1 C9,4,2,1 C16,4,2,1 C4,9,2,1 C16,9,2,1', doors: ['s:10>cal_l1_calle_mayor'],
        lamps: '5,3,210 15,7,240',
      },
      {
        id: 'cal_l3_casas', name: 'Las Casas sin Puertas', size: [26, 18], map: [2, 1],
        stamps: 'W9,1,1,6 W9,11,1,6 W17,1,1,5 W17,10,1,7 W1,8,5,1 W21,6,4,1 C12,7,2,1 C12,12,2,1',
        doors: ['w:9>cal_l1_calle_mayor', 'e:8>cal_l4_plaza'],
        lamps: '4,5,200 13,9,230 20,13,210',
      },
      {
        id: 'cal_l4_plaza', name: 'La Plaza de los Votos', size: [30, 22], map: [3, 1],
        stamps: 'W6,5,2,2 W22,5,2,2 W6,15,2,2 W22,15,2,2 C11,7,2,1 C17,7,2,1 C11,14,2,1 C17,14,2,1',
        doors: ['w:10>cal_l3_casas', 'n:14>cal_l3_casas', 's:14>cal_l3_casas', 'e:10>cal_l3_casas'],
        fights: [
          ['cal_l4_noche_1', 10, 'turno_de_colada', 'yunque_y_martillo'],
          ['cal_l4_noche_2', 12, 'los_del_grano', 'jaula_angular'],
          ['cal_l4_noche_3', 14, 'los_mal_recordados', 'los_del_grano'],
        ],
        lamps: '4,3,190 25,3,190 4,18,190 25,18,190',
      },
    ],
  },
  {
    id: 'interlude_pozo', title: 'Pozo Once', beforeActId: 'act_5_throne', biomeId: 'void', biomeIndex: 4, ambient: '#8c867c', lamp: '#dcab68',
    rooms: [
      {
        id: 'pozo_r1_bocamina', name: 'La Bocamina', size: [20, 14], map: [0, 0],
        stamps: 'W14,8,1,5 C5,3,3,1 C10,11,2,1', doors: ['e:5>pozo_l1_galeria'], entry: [4, 7],
        nodes: [['pozo_r1_return_amarra', 'npc_hub', 3, 11, 'Regreso a Amarra'], ['pozo_r1_camp', 'camp_forge', 10, 6, 'Brasero · El turno de noche']],
        lamps: '3,11,200 10,6,280 17,4,180',
      },
      {
        id: 'pozo_l1_galeria', name: 'La Galería del Turno', size: [32, 13], map: [1, 0],
        stamps: 'W7,1,2,4 W7,9,2,3 W15,1,1,6 W22,6,1,6 C11,4,2,1 C18,9,2,1 C26,4,1,2',
        doors: ['w:5>pozo_r1_bocamina', 'e:8>pozo_l2_osario'],
        lamps: '4,5,210 12,9,190 26,9,170',
      },
      {
        id: 'pozo_l2_osario', name: 'El Osario', size: [28, 18], map: [2, 0],
        stamps: 'W5,4,2,3 W12,5,3,2 W20,4,2,3 W6,12,3,2 W14,11,2,3 W21,12,2,2 O10,14,2,2',
        doors: ['w:8>pozo_l1_galeria', 's:17>pozo_l3_cuerdas'],
        lamps: '4,9,170 24,3,150',
      },
      {
        id: 'pozo_l3_cuerdas', name: 'Donde la Arrancaron', size: [22, 20], map: [2, 1],
        stamps: 'O7,6,8,7 B10,6,1,7 W3,3,2,2 W17,3,2,2 W3,15,2,2 W17,14,2,2',
        doors: ['n:10>pozo_l2_osario', 'e:15>pozo_l4_maquina'],
        lamps: '4,9,160 18,9,150',
      },
      {
        id: 'pozo_l4_maquina', name: 'La Máquina que Escucha', size: [28, 18], map: [3, 1],
        stamps: 'O5,2,3,4 O20,2,3,4 O5,13,3,3 O20,13,3,3 C9,11,1,2 C18,11,1,2',
        doors: ['w:9>pozo_l3_cuerdas'],
        lamps: '4,8,170 9,7,230 24,9,170',
      },
    ],
  },
];

/** Refuges and rooms where nothing is allowed to look alive yet. */
export const INTERLUDE_REFUGES: readonly string[] = INTERLUDES.map((d) => d.rooms[0].id);
