/**
 * How each fighting room of the connected maps ends (`docs/design/DIRECCION.md`, "Un acto no es un pasillo hacia un jefe").
 * Every act mixes at least four kinds, never the same one twice in a row, and one or two of the bosses that belong to its
 * rooms. Which ones comes from the seed of the outing (`src/systems/climaxPlan.ts`).
 */
import type { ArenaBossId } from './arenaBosses';
import type { CampaignRouteId } from '../core/types';
import type { BossArchetypeId } from './bosses';
import { POSITION_CLIMAX, ROUTE_ROOMS } from './routeRooms';

/**
 * `squad` is the ordinary fight of the room. In Act 1 it stands for whatever the front decides. `scene` is also an
 * ordinary fight, but the room already asks for a decision in front of somebody.
 */
export type RoomClimaxKind = 'squad' | 'scene' | 'boss' | 'siege' | 'flight' | 'stalk' | 'duel' | 'rescue' | 'quiet';

export type MidBossId =
  | Extract<BossArchetypeId, 'breach_foreman' | 'obsidian_pendulum' | 'ashen_tyrant' | 'necrotic_hive' | 'blight_matriarch' | 'voltaic_judge' | 'mithrix_colossus' | 'marga_soler'>
  | ArenaBossId;

export interface ClimaxRoom {
  readonly zoneId: string;
  readonly sectorId: string;
  readonly kinds: readonly RoomClimaxKind[];
  readonly boss?: MidBossId;
}

export interface ActClimaxDef {
  /** In walking order. */
  readonly rooms: readonly ClimaxRoom[];
  /** What the act already ends with. */
  readonly closing: readonly RoomClimaxKind[];
  readonly bosses: readonly [min: number, max: number];
  readonly minKinds: number;
}

const room = (zoneId: string, sectorId: string, kinds: readonly RoomClimaxKind[], boss?: MidBossId): ClimaxRoom =>
  ({ zoneId, sectorId, kinds, ...(boss ? { boss } : {}) });

export const ACT_CLIMAXES: Readonly<Record<string, ActClimaxDef>> = {
  // The front of Act 1 already brings the truce, the dark room, the duel and the tide. Here only its lost boss changes.
  bastionAct1: {
    rooms: [
      room('bz_b3_pistones', 'bastion_b3_galeria_pistones', ['squad', 'boss'], 'obsidian_pendulum'),
      room('bz_s3_compuerta', 'bastion_s3_pasarela_compuerta', ['siege', 'boss'], 'breach_foreman'),
    ],
    closing: ['quiet', 'boss'],
    bosses: [1, 1],
    minKinds: 0,
  },
  crucible_region_1: {
    rooms: [
      room('cr1_s2_west_plaza', 'ruined_courtyard', ['squad']),
      room('cr1_s2_east_ruins', 'ruined_courtyard', ['siege', 'rescue']),
      room('cr1_s3_aqueduct_ambush', 'sunken_aqueduct', ['flight', 'stalk', 'squad']),
      room('cr1_s4_foundry_guard', 'foundry_watch', ['boss', 'siege', 'duel'], 'crucible_architect'),
      room('cr1_s5_miniboss', 'slag_crossroads', ['boss', 'squad'], 'ashen_tyrant'),
      room('cr1_s6_catacomb_guard', 'flooded_catacomb_entry', ['stalk', 'rescue', 'quiet']),
      room('cr1_s7_bridge_ambush', 'obsidian_bridge', ['flight', 'siege', 'duel']),
    ],
    closing: ['boss'],
    bosses: [1, 1],
    minKinds: 5,
  },
  voltaic_sanctum_2: {
    rooms: [
      room('vs2_v2_west_conduit', 'capacitor_nave', ['squad']),
      room('vs2_v2_east_basin', 'capacitor_nave', ['siege', 'rescue']),
      room('vs2_v3_cloister_guard', 'phase_cloister', ['boss', 'stalk', 'quiet'], 'necrotic_hive'),
      room('vs2_v6_vault_wardens', 'clockwork_vault_entry', ['boss', 'quiet', 'stalk'], 'rift_weaver'),
      room('vs2_v4_relay_ambush', 'relay_overlook', ['duel', 'siege', 'flight']),
      room('vs2_v5_arc_sentinel_miniboss', 'static_promenade', ['boss', 'squad'], 'aether_sovereign'),
      room('vs2_v7_causeway_squad', 'resonator_causeway', ['flight', 'duel', 'rescue']),
    ],
    closing: ['boss'],
    bosses: [1, 2],
    minKinds: 5,
  },
  cenizasAct4: {
    rooms: [
      room('cz_l1_trinchera', 'cenizas_l1_trinchera_caidos', ['flight', 'rescue']),
      room('cz_l2_refineria_coro', 'cenizas_l2_refineria_plagada', ['boss', 'squad'], 'blight_matriarch'),
      room('cz_l3_bastion_patrol', 'cenizas_l3_bastion_ceniza', ['stalk', 'duel', 'quiet']),
      room('cz_l4_crater_line', 'cenizas_l4_crater_eclipse', ['flight', 'rescue', 'stalk']),
      room('cz_l5_tribunal_guard', 'cenizas_l5_tribunal', ['boss', 'duel', 'rescue'], 'voltaic_judge'),
      room('cz_l6_deposito_front', 'cenizas_l6_deposito', ['siege']),
    ],
    closing: ['boss'],
    bosses: [1, 2],
    minKinds: 5,
  },
  tronoAct5: {
    rooms: [
      room('tr_l1_puente_guardia', 'trono_l1_puente_convergencia', ['flight', 'stalk']),
      // Ishune is inside: getting her out before the shooting ends is already the scene of this room.
      room('tr_l2_salon_armies', 'trono_l2_salon_juramentos', ['scene']),
      room('tr_l3_campanero_hueco', 'trono_l3_atrio_vacio', ['boss', 'siege'], 'mithrix_colossus'),
      room('tr_l4_marga_soler', 'trono_l4_umbral_marga', ['boss', 'quiet'], 'marga_soler'),
    ],
    // The occupied chairs talk before Voss stands up.
    closing: ['scene', 'boss'],
    bosses: [1, 1],
    minKinds: 4,
  },
};

/** Fights between acts. They are always the same ones: the night of a vote cannot fall on a duel. */
export interface FixedClimax extends ClimaxRoom {
  readonly kind: RoomClimaxKind;
  readonly waves?: readonly number[];
  readonly line?: string;
}

const fixed = (zoneId: string, sectorId: string, kind: RoomClimaxKind, more: Pick<FixedClimax, 'waves' | 'line'> = {}): [string, FixedClimax] =>
  [zoneId, { zoneId, sectorId, kinds: [kind], kind, ...more }];

export const FIXED_CLIMAXES: ReadonlyMap<string, FixedClimax> = new Map([
  fixed('diq_l2_lavanderia', 'diques_l2_lavanderia', 'stalk'),
  fixed('cal_l1_calle', 'cal_l1_calle_mayor', 'flight'),
  fixed('cal_l4_noche_1', 'cal_l4_plaza', 'siege', { waves: [4, 4], line: 'Primera noche. Vienen por las cuatro calles.' }),
  fixed('cal_l4_noche_2', 'cal_l4_plaza', 'siege', { waves: [4, 5, 4], line: 'Segunda noche. Los que entran llevan el brazalete de Puerto Cal.' }),
  fixed('cal_l4_noche_3', 'cal_l4_plaza', 'siege', { waves: [5, 5, 6], line: 'Tercera noche.' }),
  ...ROUTE_ROOMS.flatMap((r) => (r.fights ?? []).map(([zoneId]) => fixed(zoneId, r.id, POSITION_CLIMAX.kind, POSITION_CLIMAX))),
]);

/** How each route tends to end its rooms: holding, getting somebody out, or being listened to. */
export const ROUTE_CLIMAX_LEAN: Readonly<Record<CampaignRouteId, readonly RoomClimaxKind[]>> = {
  la_linea: ['siege', 'duel'],
  la_orilla: ['rescue', 'flight'],
  el_umbral: ['stalk', 'quiet'],
};

/** They stand in the middle of an act, so they last less than the one that closes it. */
export const MID_BOSS_HP_SHARE = 0.72;

export interface MidBossStory {
  /** What undoes a voice, or the last reading of a machine. */
  readonly memory: string;
  /** Said once beside what is left in the room when the boss is not there this time. */
  readonly trace: string;
}

export const MID_BOSS_STORY: Readonly<Record<MidBossId, MidBossStory>> = {
  breach_foreman: { memory: 'Saturnino Oca. Soldaste por dentro y te quedaste fuera.', trace: 'La plancha está soldada desde este lado. La careta sigue colgada.' },
  obsidian_pendulum: { memory: 'Lectura: medida completa. No quedan pacientes.', trace: 'Dos bancos enfrentados. Entre los dos el suelo está gastado en arco.' },
  crucible_architect: { memory: 'Anselmo Ferro. No lo apagué, maestro. Ya puede sentarse.', trace: 'El taburete del maestro, delante del horno. Nunca se ha usado.' },
  ashen_tyrant: { memory: 'Lázaro Ibarra. La llave la tenías en la mano y no la encontrabas.', trace: 'Un manojo de llaves y una orden de producción. Once firmas.' },
  necrotic_hive: { memory: 'Clara Bruned. No te fuiste cuando acabó tu turno.', trace: 'El parte de noche de Clara Bruned. Entra a las nueve. No pone cuándo sale.' },
  rift_weaver: { memory: 'Dalé. Fuiste la primera en bajar y la que más miedo tenía.', trace: 'La cuerda baja por el hueco. La han cortado desde abajo.' },
  aether_sovereign: { memory: 'Naheru. Guardé tu sitio. No me grabé.', trace: 'Un banco para dos. Solo un lado está gastado.' },
  blight_matriarch: { memory: 'Rosario Teide. Alguien los estaba escribiendo.', trace: 'Cuarenta nombres en la pared. La letra cambia a mitad de la lista.' },
  voltaic_judge: { memory: 'Lectura: dos patrones, un cuerpo. Caso cerrado.', trace: 'La balanza tiene un solo plato. Hay una silla atornillada delante.' },
  mithrix_colossus: { memory: 'Baltasar Nogué. El relevo te oyó desde el kilómetro nueve.', trace: 'La campana del Bastión. Cayó de canto y no ha vuelto a sonar.' },
  marga_soler: { memory: 'Marga Soler. Nadie ha contestado por ti. La silla sigue vacía.', trace: '' },
};

export const CLIMAX_RULES = {
  /** People who come through the doors, and how often. */
  siege: { waves: [5, 5, 6, 6], everySec: 14, perExtraPlayer: 2, doorClearancePx: 300 },
  /** More than anybody can kill. They stop coming when the pool is empty, so staying is hard, never endless. */
  flight: { first: 3, pool: 34, group: 3, everySec: 2.6, graceSec: 2.4, maxAlive: 13, clearancePx: 260, speedMult: 1.34 },
  quiet: { holdSec: 8.5, knockAtSec: [2.6, 6.2] },
  /** What a person on the floor lasts while others shoot over them. */
  rescue: { bleedSec: 75, callAgainSec: 24 },
  tracePx: 118,
} as const;

/** What the room says when it starts. The narrator, so nobody needs to be alive to say it. */
export const CLIMAX_LINES = {
  siege: 'Golpean las dos puertas a la vez. Van a entrar.',
  flight: 'Son demasiados. La salida del otro lado está abierta.',
  rescue: 'Alguien pide ayuda en el suelo. No va a aguantar todo el combate.',
  quiet: ['No hay nadie. La puerta se cierra sola.', 'Algo cruza la sala por el otro lado del muro, a tu paso.'],
  margaPass: 'Pasa. Yo sujeto la puerta.',
} as const;
