/**
 * What each point of interest of the connected maps looks like. A place without its own entry takes the object of its
 * kind, so a new node is never a bare circle.
 */
import type { InteractableNodeKind } from '../core/worldRegion/worldRegionTypes';

export type RegionObjectId =
  | 'camp' | 'forge' | 'radio' | 'signpost' | 'supply' | 'trapped' | 'breaker' | 'door' | 'post' | 'rifles' | 'table'
  | 'table_lamp' | 'lamp_post' | 'console' | 'name_machine' | 'altar' | 'arch' | 'bell' | 'recorder' | 'stone' | 'valve'
  | 'standards';

const BY_KIND: Readonly<Record<InteractableNodeKind, RegionObjectId>> = {
  camp_forge: 'forge',
  shrine: 'altar',
  npc_hub: 'signpost',
  reactive_event: 'stone',
  expedition_portal: 'arch',
  region_portal: 'arch',
};

const BY_NODE: Readonly<Record<string, RegionObjectId>> = {
  // Act 1
  bastion_r1_return_amarra: 'radio',
  bastion_r1_camp_bench: 'camp',
  bastion_b1_lia_door: 'door',
  bastion_b1_supply_locker: 'supply',
  bastion_s1_story_post: 'radio',
  bastion_b2_battery_switch_1: 'breaker',
  bastion_b2_trapped_crate: 'trapped',
  bastion_b2_brun_storeroom: 'door',
  bastion_s2_ilsa_crate: 'supply',
  bastion_r2_camp_bench: 'camp',
  bastion_r2_return_amarra: 'radio',
  bastion_b3_battery_switch_2: 'breaker',
  bastion_b3_pendulo_cache: 'supply',
  bastion_s3_compuerta_console: 'console',
  bastion_b4_consola_montes: 'console',
  bastion_b4_return_amarra: 'radio',
  // Outskirts and Act 2
  outskirts_return_hub: 'radio',
  // Act 3
  vs2_v1_allied_npc: 'radio',
  // Act 4
  cenizas_r1_return_amarra: 'radio',
  cenizas_r1_third_post: 'post',
  cenizas_l1_echo_radio: 'radio',
  cenizas_l1_field_cache: 'supply',
  cenizas_l2_valve_bypass: 'valve',
  cenizas_l2_ash_shrine: 'valve',
  cenizas_l3_mariscal_leal: 'camp',
  cenizas_l3_km9_post: 'post',
  cenizas_r2_camp_forge: 'camp',
  cenizas_r2_return_amarra: 'radio',
  cenizas_l4_los_nueve: 'rifles',
  cenizas_l4_memories_cache: 'supply',
  cenizas_l5_tribunal_machine: 'name_machine',
  cenizas_l6_deposito_trench: 'standards',
  cenizas_l6_ada_beacon: 'lamp_post',
  // Act 5
  trono_r1_return_amarra: 'radio',
  diques_r1_return_amarra: 'radio',
  diques_r1_camp: 'camp',
  cal_r1_return_amarra: 'radio',
  cal_r1_camp: 'camp',
  pozo_r1_return_amarra: 'radio',
  pozo_r1_camp: 'camp',
  trono_r1_antesala_table: 'table',
  trono_l1_convergence_shrine: 'lamp_post',
  trono_l2_three_armies: 'standards',
  trono_l3_bastion_bell: 'bell',
  trono_l3_voss_tape: 'recorder',
  trono_l4_marga_door: 'door',
  trono_l4_warm_lamp: 'table_lamp',
  trono_l5_la_mesa_head: 'table',
};

export function resolveRegionObject(nodeId: string, kind: InteractableNodeKind): RegionObjectId {
  return BY_NODE[nodeId] ?? BY_KIND[kind];
}
