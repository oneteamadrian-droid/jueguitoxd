/**
 * The one thing of each fighting room that turns the fight (`docs/design/ENTREGA_3_SALAS.md`). It belongs to the place,
 * works once per outing with [E], warns before it hurts and hurts whoever is there, you included. Where it stands comes
 * from the plan of the room (`src/systems/roomMachinePlan.ts`).
 */
export type RoomMachineKind = 'load' | 'searchlight' | 'sluice' | 'caller' | 'gas';

/** The munitions yard keeps its own wagon, and the last room of an act its boss. */
export const ROOM_MACHINES: Readonly<Record<string, RoomMachineKind>> = {
  bastion_b1_puerta_dique: 'sluice',
  bastion_s1_trinchera_norte: 'searchlight',
  bastion_s2_conducto_aceite: 'gas',
  bastion_b3_galeria_pistones: 'caller',
  bastion_s3_pasarela_compuerta: 'load',
  ruined_courtyard: 'load',
  sunken_aqueduct: 'sluice',
  foundry_watch: 'gas',
  slag_crossroads: 'load',
  flooded_catacomb_entry: 'caller',
  obsidian_bridge: 'searchlight',
  ruta2_linea: 'searchlight',
  capacitor_nave: 'searchlight',
  phase_cloister: 'caller',
  relay_overlook: 'gas',
  static_promenade: 'load',
  clockwork_vault_entry: 'caller',
  resonator_causeway: 'load',
  ruta3_linea: 'searchlight',
  cenizas_l1_trinchera_caidos: 'searchlight',
  cenizas_l2_refineria_plagada: 'gas',
  cenizas_l3_bastion_ceniza: 'load',
  cenizas_l4_crater_eclipse: 'caller',
  cenizas_l5_tribunal: 'load',
  cenizas_l6_deposito: 'sluice',
  ruta4_linea: 'searchlight',
  trono_l1_puente_convergencia: 'caller',
  trono_l2_salon_juramentos: 'load',
  trono_l3_atrio_vacio: 'gas',
  trono_l4_umbral_marga: 'load',
  ruta5_linea: 'searchlight',
  diques_l2_lavanderia: 'sluice',
  diques_l3_casco: 'load',
  cal_l1_calle_mayor: 'gas',
};

export const MACHINE_REACH_PX = 88;

export const MACHINE_RULES = {
  /** It creaks, its shadow grows, it lands; what is left of it is a wall. */
  load: { warnSec: 0.95, radiusPx: 104, damage: 170, bossDamage: 60, playerDamage: 2 },
  /** Whoever is inside the beam cannot aim. It swings slowly, so it has to be followed. */
  searchlight: { warnSec: 0.5, onSec: 15, lengthPx: 760, halfAngle: 0.27, swing: 0.62, swingSec: 5.2, slow: 0.34 },
  /** It crosses the room once. Behind a wall or a cover nobody is taken. */
  sluice: { warnSec: 1.1, speedPx: 620, bandPx: 150, pushPx: 400, damage: 22 },
  /** The dead stay with it to the end; the living only go to see what it is. */
  caller: { warnSec: 0.4, onSec: 9, livingSec: 3.6, keepPx: 74, walkMult: 1.12 },
  /** It fills a corner and waits for a shot. If nobody shoots, it goes. */
  gas: { warnSec: 1.5, onSec: 14, radiusPx: 178, damage: 190, playerDamage: 2, shotPx: 150 },
} as const;

export const MACHINE_LABELS: Readonly<Record<RoomMachineKind, { readonly use: string; readonly name: string }>> = {
  load: { use: 'Soltar la carga', name: 'Freno de la grúa' },
  searchlight: { use: 'Encender el reflector', name: 'Reflector' },
  sluice: { use: 'Abrir la compuerta', name: 'Compuerta' },
  caller: { use: 'Hacer sonar', name: 'Campana de turno' },
  gas: { use: 'Abrir la llave', name: 'Llave del gas' },
};
