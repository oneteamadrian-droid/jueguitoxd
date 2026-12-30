/**
 * The room that only exists for whoever chose a route (`docs/design/ENTREGA_3_SALAS.md`): one per route in Acts 2 to 5,
 * between two rooms of the act that already touch each other, so nobody needs it and nobody loses anything by missing it.
 * La línea holds a position, La orilla goes into somebody's home, El umbral listens. Stamps are those of `regionLayouts.ts`.
 */
import type { CampaignRouteId } from '../core/types';
import type { RoomClimaxKind } from './roomClimax';
import type { InterludeRoomDef } from './interludes';

type RoomSide = 'n' | 'e' | 's' | 'w';

export interface RouteRoomDef extends InterludeRoomDef {
  readonly route: CampaignRouteId;
  readonly regionId: string;
  /** Where each of the two rooms opens a door to this one: `side:first cell`. No plan of theirs walls it in. */
  readonly from: readonly (readonly [sectorId: string, at: `${RoomSide}:${number}`])[];
}

const room = (route: CampaignRouteId, regionId: string, def: Omit<RouteRoomDef, 'route' | 'regionId'>): RouteRoomDef => ({ route, regionId, ...def });

export const ROUTE_ROOMS: readonly RouteRoomDef[] = [
  // ---------------------------------------------------------------- Act 2
  room('la_linea', 'crucible_region_1', {
    id: 'ruta2_linea', name: 'El Reflector de la Cuatro', size: [24, 16], map: [0, 0],
    stamps: 'W10,1,4,2 C5,5,3,1 C16,5,3,1 C10,8,4,1 C4,11,2,1 C18,11,2,1 O8,12,2,2 O14,12,2,2',
    doors: ['w:7>foundry_watch', 's:20>slag_crossroads'], from: [['foundry_watch', 'e:11'], ['slag_crossroads', 'n:3']],
    fights: [['ruta2_linea_posicion', 12, 'turno_de_colada', 'yunque_y_martillo']], lamps: '3,3,190 20,3,190 12,12,200',
  }),
  room('la_orilla', 'crucible_region_1', {
    id: 'ruta2_orilla', name: 'La Casa del Colador', size: [18, 12], map: [3, 2],
    stamps: 'W8,1,1,4 W8,8,1,3 C11,3,2,1 C3,2,2,1 C13,8,2,1',
    doors: ['w:5>sunken_aqueduct', 'n:14>slag_crossroads'], from: [['sunken_aqueduct', 'e:14'], ['slag_crossroads', 's:20']], lamps: '5,3,220 12,5,250',
  }),
  room('el_umbral', 'crucible_region_1', {
    id: 'ruta2_umbral', name: 'El Banco para Dos', size: [20, 14], map: [0, 2],
    stamps: 'W5,4,2,2 W13,4,2,2 W5,9,2,2 W13,9,2,2 O9,2,2,1 O9,11,2,1',
    doors: ['n:3>ruined_courtyard', 's:15>sunken_aqueduct'], from: [['ruined_courtyard', 's:10'], ['sunken_aqueduct', 'n:4']], lamps: '3,11,150 16,3,150',
  }),
  // ---------------------------------------------------------------- Act 3
  room('la_linea', 'voltaic_sanctum_2', {
    id: 'ruta3_linea', name: 'El Puesto que No Relevaron', size: [24, 16], map: [0, 2],
    stamps: 'W7,6,1,4 W16,6,1,4 C10,5,4,1 C10,10,4,1 C3,8,2,1 C19,8,2,1 O2,12,3,2 O19,2,3,2',
    doors: ['n:4>capacitor_nave', 's:17>phase_cloister'], from: [['capacitor_nave', 's:20'], ['phase_cloister', 'n:20']],
    fights: [['ruta3_linea_posicion', 14, 'los_mal_recordados', 'emboscada_de_eco']], lamps: '12,2,200 3,5,180 20,11,190',
  }),
  room('la_orilla', 'voltaic_sanctum_2', {
    id: 'ruta3_orilla', name: 'La Barca Boca Abajo', size: [18, 12], map: [1.5, 3],
    stamps: 'W1,1,3,2 W14,1,3,2 W1,9,3,2 C7,3,3,1 C12,6,1,2',
    doors: ['w:5>phase_cloister', 's:12>clockwork_vault_entry'], from: [['phase_cloister', 'e:14'], ['clockwork_vault_entry', 'n:17']], lamps: '6,6,230 13,4,200',
  }),
  room('el_umbral', 'voltaic_sanctum_2', {
    id: 'ruta3_umbral', name: 'La Sala de los Relojes Parados', size: [20, 14], map: [0, 0],
    stamps: 'W9,1,2,4 W9,9,2,4 W4,6,1,2 W15,6,1,2 O4,2,2,1 O14,11,2,1',
    doors: ['w:3>relay_overlook', 'e:9>resonator_causeway'], from: [['relay_overlook', 'e:4'], ['resonator_causeway', 'w:11']], lamps: '3,11,150 16,3,150',
  }),
  // ---------------------------------------------------------------- Act 4
  room('la_linea', 'cenizasAct4', {
    id: 'ruta4_linea', name: 'La Cota Sesenta y Cuatro', size: [24, 16], map: [3, 2],
    stamps: 'C6,4,1,3 C17,4,1,3 C6,9,1,3 C17,9,1,3 C10,7,1,2 C13,7,1,2 O9,12,6,2 W11,1,2,2',
    doors: ['w:7>cenizas_l2_refineria_plagada', 'n:19>cenizas_l3_bastion_ceniza'], from: [['cenizas_l2_refineria_plagada', 'e:6'], ['cenizas_l3_bastion_ceniza', 's:17']],
    fights: [['ruta4_linea_posicion', 16, 'los_del_grano', 'jaula_angular']], lamps: '3,3,190 21,12,190 12,5,200',
  }),
  room('la_orilla', 'cenizasAct4', {
    id: 'ruta4_orilla', name: 'La Cocina de los Teide', size: [18, 12], map: [1.5, 3],
    stamps: 'W8,1,1,5 C3,2,2,1 C11,4,3,1 C10,8,1,1',
    doors: ['s:3>cenizas_l1_trinchera_caidos', 's:13>cenizas_l2_refineria_plagada'], from: [['cenizas_l1_trinchera_caidos', 'n:20'], ['cenizas_l2_refineria_plagada', 'n:4']], lamps: '5,4,220 12,2,240',
  }),
  room('el_umbral', 'cenizasAct4', {
    id: 'ruta4_umbral', name: 'Donde Respiran a la Vez', size: [20, 14], map: [5, 1],
    stamps: 'W4,3,1,3 W8,3,1,3 W12,3,1,3 W6,8,1,3 W10,8,1,3 W14,8,1,3 O2,11,3,1',
    doors: ['w:6>cenizas_l4_crater_eclipse', 'n:15>cenizas_l5_tribunal'], from: [['cenizas_l4_crater_eclipse', 'e:5'], ['cenizas_l5_tribunal', 's:21']], lamps: '2,2,150 17,11,150',
  }),
  // ---------------------------------------------------------------- Act 5
  room('la_linea', 'tronoAct5', {
    id: 'ruta5_linea', name: 'La Última Trinchera', size: [24, 16], map: [1.5, 2],
    stamps: 'W1,6,5,1 W18,6,5,1 C8,6,3,1 C13,6,3,1 C6,9,2,1 C16,9,2,1 O10,2,4,2 C11,11,2,1',
    doors: ['s:3>trono_l1_puente_convergencia', 's:19>trono_l2_salon_juramentos'], from: [['trono_l1_puente_convergencia', 'n:20'], ['trono_l2_salon_juramentos', 'n:4']],
    fights: [['ruta5_linea_posicion', 18, 'los_mal_recordados', 'yunque_y_martillo']], lamps: '3,3,190 20,3,190 12,9,200',
  }),
  room('la_orilla', 'tronoAct5', {
    id: 'ruta5_orilla', name: 'El Cuarto de la Costurera', size: [18, 12], map: [1, 0],
    stamps: 'W9,6,1,5 C3,3,2,1 C12,3,3,1 C4,9,2,1',
    doors: ['e:3>trono_l2_salon_juramentos', 'n:7>trono_l3_atrio_vacio'], from: [['trono_l2_salon_juramentos', 'w:3'], ['trono_l3_atrio_vacio', 's:4']], lamps: '5,6,230 13,8,220',
  }),
  room('el_umbral', 'tronoAct5', {
    id: 'ruta5_umbral', name: 'La Habitación de Nadie', size: [20, 14], map: [3, 1],
    stamps: 'W8,4,4,1 W8,9,4,1 W4,6,1,2 W15,6,1,2 O9,11,2,1 O2,6,1,2 O17,6,1,2',
    doors: ['n:3>trono_l3_atrio_vacio', 'n:14>trono_l4_umbral_marga'], from: [['trono_l3_atrio_vacio', 's:4'], ['trono_l4_umbral_marga', 's:6']], lamps: '3,11,150 16,11,150',
  }),
];

const BY_ID: ReadonlyMap<string, RouteRoomDef> = new Map(ROUTE_ROOMS.map((r) => [r.id, r]));
export const getRouteRoom = (sectorId: string | null | undefined): RouteRoomDef | null => (sectorId ? BY_ID.get(sectorId) ?? null : null);

/** The four positions of La línea are held against people who come in by both doors, always the same way. */
export const POSITION_CLIMAX: { readonly kind: RoomClimaxKind; readonly waves: readonly number[]; readonly line: string } =
  { kind: 'siege', waves: [4, 5, 5], line: 'La posición es vuestra. Que no pase nadie.' };
