/**
 * Cross-source Run Fantasy tag mappings for Relics, Classes, Branches, Doctrines, Equipment, and Runes.
 * Pure static data (zero DOM, zero simulation side effects).
 */
import type { RpgClassId, SpecBranchId } from './classes';
import type { DoctrineId } from './doctrines';
import type { EquipmentTag } from './equipment';
import type { RelicTag } from './relics';
import type { RuneId } from './runes';
import type { RunFantasyId } from './runFantasies';

/** Canonical mapping from RelicTag -> RunFantasyId so all 144 relics feed Run Fantasies cleanly. */
export const RELIC_TAG_TO_FANTASY: Readonly<Record<RelicTag, RunFantasyId>> = {
  fire: 'overheat_vent',
  explosive: 'ricochet_artillery',
  bounce: 'ricochet_artillery',
  split: 'ricochet_artillery',
  chain: 'mp_cycle',
  orbit: 'zone_deployable',
  dash: 'dash_assassin',
  poison: 'status_conduit',
  frost: 'status_conduit',
  crit: 'crit_execute',
  glass: 'crit_execute',
  vampiric: 'blood_vampiric',
};

/** Explicit overrides for core relics and expanded parry/guard relics so every fantasy has reliable relic coverage. */
export const RELIC_ID_FANTASY_OVERRIDES: Readonly<Partial<Record<string, readonly [RunFantasyId, RunFantasyId]>>> = {
  kinetic_ricochet: ['ricochet_artillery', 'parry_riposte'],
  fractured_prism: ['ricochet_artillery', 'crit_execute'],
  voltaic_coil: ['status_conduit', 'zone_deployable'],
  volatile_corpse: ['ricochet_artillery', 'overheat_vent'],
  necrotic_spores: ['status_conduit', 'zone_deployable'],
  brittle_frost: ['status_conduit', 'guard_counter'],
  napalm_trail: ['overheat_vent', 'zone_deployable'],
  spectral_step: ['dash_assassin', 'parry_riposte'],
  orbital_aegis: ['guard_counter', 'zone_deployable'],
  overcharged_parry: ['parry_riposte', 'guard_counter'],
  crimson_fang: ['blood_vampiric', 'crit_execute'],
  overload_battery: ['overheat_vent', 'mp_cycle'],
  glass_cannon: ['crit_execute', 'blood_vampiric'],
  midas_spark: ['mp_cycle', 'crit_execute'],
  room_echo: ['mp_cycle', 'parry_riposte'],
  piercing_core: ['crit_execute', 'ricochet_artillery'],
  // Expanded A & B parry_riposte / guard_counter coverage
  angled_mirror: ['parry_riposte', 'ricochet_artillery'],
  pendulum_trigger: ['parry_riposte', 'ricochet_artillery'],
  silver_bolt: ['parry_riposte', 'crit_execute'],
  duelist_cape: ['parry_riposte', 'dash_assassin'],
  whetstone_oil: ['parry_riposte', 'crit_execute'],
  razor_pommel: ['parry_riposte', 'dash_assassin'],
  pact_scarlet_blade: ['parry_riposte', 'blood_vampiric'],
  iron_buckler: ['guard_counter', 'parry_riposte'],
  pact_iron_penance: ['guard_counter', 'parry_riposte'],
  iron_rosary: ['guard_counter', 'mp_cycle'],
  seraph_halo: ['guard_counter', 'zone_deployable'],
  magma_heart: ['guard_counter', 'overheat_vent'],
  chitin_shell: ['guard_counter', 'status_conduit'],
  anchor_lead_colossus: ['guard_counter', 'overheat_vent'],
  anchor_ether_aegis: ['guard_counter', 'mp_cycle'],
  monolith_heart: ['guard_counter', 'zone_deployable'],
};

/** Resolves 1–2 unique RunFantasyId tags for any relic definition. */
export function resolveRelicFantasyTags(
  relicId: string,
  tags: readonly [RelicTag, RelicTag],
): readonly RunFantasyId[] {
  const override = RELIC_ID_FANTASY_OVERRIDES[relicId];
  if (override) return override;
  const first = RELIC_TAG_TO_FANTASY[tags[0]];
  const second = RELIC_TAG_TO_FANTASY[tags[1]];
  return first === second ? [first] : [first, second];
}

export const CLASS_FANTASY_TAGS: Readonly<Record<RpgClassId, readonly RunFantasyId[]>> = {
  iron_vanguard: ['guard_counter', 'parry_riposte'],
  sigil_acolyte: ['mp_cycle', 'overheat_vent'],
  abyss_stalker: ['dash_assassin', 'crit_execute'],
  plague_alchemist: ['status_conduit', 'zone_deployable'],
  chrono_warden: ['ricochet_artillery', 'mp_cycle'],
};

export const BRANCH_FANTASY_TAGS: Readonly<Record<SpecBranchId, RunFantasyId>> = {
  vanguard_bastion: 'guard_counter',
  vanguard_breaker: 'overheat_vent',
  vanguard_siege: 'ricochet_artillery',
  acolyte_pyro: 'overheat_vent',
  acolyte_cryo: 'status_conduit',
  acolyte_volt: 'mp_cycle',
  stalker_shadow: 'dash_assassin',
  stalker_executioner: 'crit_execute',
  stalker_hematic: 'blood_vampiric',
  alchemist_apothecary: 'guard_counter',
  alchemist_blight: 'status_conduit',
  alchemist_mutagen: 'zone_deployable',
  chrono_stasis: 'zone_deployable',
  chrono_orbital: 'ricochet_artillery',
  chrono_rift: 'parry_riposte',
};

export const DOCTRINE_FANTASY_TAGS: Readonly<Record<DoctrineId, RunFantasyId>> = {
  doctrine_riposte_vanguard: 'parry_riposte',
  doctrine_elemental_cascade: 'status_conduit',
  doctrine_verdict_execution: 'crit_execute',
  doctrine_kinetic_flow: 'dash_assassin',
  doctrine_plague_crucible: 'overheat_vent',
  doctrine_arc_conductor: 'mp_cycle',
};

export const EQUIPMENT_TAG_TO_FANTASY: Readonly<Record<EquipmentTag, RunFantasyId>> = {
  fuego: 'overheat_vent',
  veneno: 'status_conduit',
  escarcha: 'status_conduit',
  rayo: 'mp_cycle',
  rebote: 'ricochet_artillery',
  critico: 'crit_execute',
  dash: 'dash_assassin',
  sigilo: 'blood_vampiric',
  defensa: 'guard_counter',
};

export const RUNE_FANTASY_OVERRIDES: Readonly<Partial<Record<RuneId, RunFantasyId>>> = {
  rune_bastion_riposte: 'parry_riposte',
  rune_aegis_temper: 'guard_counter',
  rune_pyre_wake: 'zone_deployable',
  rune_blight_bloom: 'zone_deployable',
  rune_phantom_reap: 'blood_vampiric',
  rune_verdict_spark: 'crit_execute',
};

export function resolveRuneFantasyTag(runeId: RuneId, equipTag: EquipmentTag): RunFantasyId {
  return RUNE_FANTASY_OVERRIDES[runeId] ?? EQUIPMENT_TAG_TO_FANTASY[equipTag];
}
