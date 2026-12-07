/**
 * 18 Active Tactical Contracts across all 5 Factions (including connected chains and reconciliation missions).
 * Re-exports the 5-Faction Catalog from `factionCatalog.ts`.
 * Pure static data + lookup helpers.
 */
import type { CampaignActId } from './campaignActs';
import type { HubFactionId } from './campaignWorldLore';
import type { RuneId } from './runes';

export {
  getHubFactionTierLabel,
  HUB_FACTION_IDS,
  HUB_FACTION_MAP,
  HUB_FACTIONS,
  resolveHubFactionTier,
  type FactionTacticalUnlock,
  type HubFactionDef,
  type HubFactionRankTier,
} from './factionCatalog';

export type TacticalContractConditionKind =
  | 'kill_elites_active_affix'
  | 'clear_rooms_low_pressure'
  | 'defeat_boss_max_one_heal'
  | 'open_secret_rooms'
  | 'clear_act_rooms'
  | 'defeat_act_boss'
  | 'clear_elite_no_heavy_hit'
  | 'defeat_enemies_reflex_crit'
  | 'complete_challenge_or_guardian'
  | 'reconciliation_purge';

export interface TacticalContractReward {
  readonly reputation: number;
  readonly rivalRepDelta?: number;
  readonly slagShard: number;
  readonly runeEssence: number;
  readonly grantRuneId?: RuneId;
  readonly unlockRecipeId?: RuneId;
  readonly unlockHubTag?: string;
}

export interface TacticalContractDef {
  readonly id: string;
  readonly factionId: HubFactionId;
  readonly title: string;
  readonly briefing: string;
  readonly tacticalConstraintLabel: string;
  readonly minActOrder: number;
  readonly targetActId?: CampaignActId;
  readonly conditionKind: TacticalContractConditionKind;
  readonly targetCount: number;
  readonly isEliteContract?: boolean;
  readonly isReconciliation?: boolean;
  readonly prerequisiteContractId?: string;
  readonly reward: TacticalContractReward;
}

export const TACTICAL_CONTRACTS: readonly TacticalContractDef[] = [
  {
    id: 'ctr_forge_elites_1',
    factionId: 'iron_forge',
    title: 'Purga de Afijos Blindados',
    briefing: 'Elimina 2 enemigos Élite con afijos activos en salas reales de combate.',
    tacticalConstraintLabel: 'Solo élites con afijo activo en combate real',
    minActOrder: 1,
    conditionKind: 'kill_elites_active_affix',
    targetCount: 2,
    reward: { reputation: 16, rivalRepDelta: -3, slagShard: 18, runeEssence: 2 },
  },
  {
    id: 'ctr_forge_bastion_clear',
    factionId: 'iron_forge',
    title: 'Reconquista del Bastión',
    briefing: 'Limpia 3 salas de combate consecutivas demostrando dominio del primer cerco.',
    tacticalConstraintLabel: 'Salas de combate reales completadas',
    minActOrder: 1,
    targetActId: 'act_1_bastion',
    conditionKind: 'clear_act_rooms',
    targetCount: 3,
    reward: { reputation: 14, slagShard: 16, runeEssence: 1, unlockRecipeId: 'rune_bastion_riposte' },
  },
  {
    id: 'ctr_forge_no_heavy_chain',
    factionId: 'iron_forge',
    title: 'Acero Sin Grietas (Cadena II)',
    briefing: 'Supera 2 salas con Élite sin recibir ningún impacto pesado (2 HP).',
    tacticalConstraintLabel: 'Cero impactos pesados en sala élite',
    minActOrder: 2,
    prerequisiteContractId: 'ctr_forge_elites_1',
    conditionKind: 'clear_elite_no_heavy_hit',
    targetCount: 2,
    isEliteContract: true,
    reward: { reputation: 22, rivalRepDelta: -4, slagShard: 28, runeEssence: 3, grantRuneId: 'rune_bastion_riposte' },
  },
  {
    id: 'ctr_forge_boss_austere',
    factionId: 'iron_forge',
    title: 'Juicio del Yunque',
    briefing: 'Derrota a un Jefe de Acto usando como máximo 1 curación de combate.',
    tacticalConstraintLabel: 'Jefe derrotado con <= 1 cura en sala',
    minActOrder: 2,
    conditionKind: 'defeat_boss_max_one_heal',
    targetCount: 1,
    isEliteContract: true,
    reward: { reputation: 26, slagShard: 34, runeEssence: 4, grantRuneId: 'rune_aegis_temper' },
  },
  {
    id: 'ctr_conclave_low_pressure',
    factionId: 'sigil_conclave',
    title: 'Danza Anti-Estático',
    briefing: 'Limpia 3 salas de combate manteniendo la presión anti-estático por debajo de 0.35.',
    tacticalConstraintLabel: 'Presión estática < 0.35 al despejar',
    minActOrder: 1,
    conditionKind: 'clear_rooms_low_pressure',
    targetCount: 3,
    reward: { reputation: 16, slagShard: 12, runeEssence: 3 },
  },
  {
    id: 'ctr_conclave_reflex',
    factionId: 'sigil_conclave',
    title: 'Precisión del Sigilo',
    briefing: 'Consigue 4 bajas o impactos críticos reflejos contra enemigos en combate real.',
    tacticalConstraintLabel: 'Críticos reflejos reales (Maniquí excluido)',
    minActOrder: 1,
    conditionKind: 'defeat_enemies_reflex_crit',
    targetCount: 4,
    reward: { reputation: 15, slagShard: 10, runeEssence: 3, unlockRecipeId: 'rune_cinder_detonator' },
  },
  {
    id: 'ctr_conclave_crucible_boss',
    factionId: 'sigil_conclave',
    title: 'Silenciar al Oráculo (Cadena II)',
    briefing: 'Derrota al Jefe de cierre del Crisol Profano o superior para recuperar su sello.',
    tacticalConstraintLabel: 'Victoria contra Jefe de Acto II+',
    minActOrder: 2,
    prerequisiteContractId: 'ctr_conclave_low_pressure',
    targetActId: 'act_2_crucible',
    conditionKind: 'defeat_act_boss',
    targetCount: 1,
    isEliteContract: true,
    reward: { reputation: 24, rivalRepDelta: -4, slagShard: 18, runeEssence: 5, grantRuneId: 'rune_arc_conduit' },
  },
  {
    id: 'ctr_conclave_reconcile',
    factionId: 'sigil_conclave',
    title: 'Ofrenda de Tregua Sigilista',
    briefing: 'Contrato de reconciliación: despeja 2 salas sin estancarte (< 0.35) para restaurar favor.',
    tacticalConstraintLabel: 'Restaura reputación con Cónclave sin penalizar rivales',
    minActOrder: 1,
    conditionKind: 'reconciliation_purge',
    targetCount: 2,
    isReconciliation: true,
    reward: { reputation: 20, slagShard: 8, runeEssence: 2 },
  },
  {
    id: 'ctr_abyss_secret_room',
    factionId: 'abyss_scavengers',
    title: 'Brecha en el Muro',
    briefing: 'Abre 1 sala secreta durante una expedición usando explosivos, Pulso o dash cargado.',
    tacticalConstraintLabel: 'Pared agrietada abierta en expedición',
    minActOrder: 1,
    conditionKind: 'open_secret_rooms',
    targetCount: 1,
    reward: { reputation: 18, rivalRepDelta: -3, slagShard: 20, runeEssence: 2, unlockRecipeId: 'rune_ambush_veil' },
  },
  {
    id: 'ctr_abyss_elites_loot',
    factionId: 'abyss_scavengers',
    title: 'Caza de Trofeos Activos',
    briefing: 'Abate 3 élites con afijo activo para extraer núcleos de contrabando.',
    tacticalConstraintLabel: '3 élites con afijo activo abatidos',
    minActOrder: 1,
    conditionKind: 'kill_elites_active_affix',
    targetCount: 3,
    reward: { reputation: 20, slagShard: 24, runeEssence: 3 },
  },
  {
    id: 'ctr_abyss_secret_chain',
    factionId: 'abyss_scavengers',
    title: 'Red Clandestina (Cadena II)',
    briefing: 'Abre 2 cámaras secretas o supera 2 salas de desafío/guardián en campaña.',
    tacticalConstraintLabel: 'Alto riesgo clandestino',
    minActOrder: 2,
    prerequisiteContractId: 'ctr_abyss_secret_room',
    conditionKind: 'complete_challenge_or_guardian',
    targetCount: 2,
    isEliteContract: true,
    reward: { reputation: 25, slagShard: 30, runeEssence: 4, grantRuneId: 'rune_ambush_veil', unlockHubTag: 'route_secret_breach' },
  },
  {
    id: 'ctr_abyss_reconcile',
    factionId: 'abyss_scavengers',
    title: 'Pago de Deuda del Subsuelo',
    briefing: 'Contrato de reconciliación: despeja 2 salas reales para saldar cuentas con los Carroñeros.',
    tacticalConstraintLabel: 'Restaura reputación con Abismo sin penalizar a la Forja',
    minActOrder: 1,
    conditionKind: 'reconciliation_purge',
    targetCount: 2,
    isReconciliation: true,
    reward: { reputation: 20, slagShard: 14, runeEssence: 1 },
  },
  {
    id: 'ctr_veil_mobile_survey',
    factionId: 'veil_cartographers',
    title: 'Mapeo en Movimiento',
    briefing: 'Despeja 4 salas reales manteniendo la presión anti-estático < 0.35.',
    tacticalConstraintLabel: 'Movilidad constante (< 0.35 presión)',
    minActOrder: 2,
    conditionKind: 'clear_rooms_low_pressure',
    targetCount: 4,
    reward: { reputation: 20, slagShard: 16, runeEssence: 4, unlockRecipeId: 'rune_phase_strider' },
  },
  {
    id: 'ctr_veil_guardian_study',
    factionId: 'veil_cartographers',
    title: 'Anatomía del Guardián',
    briefing: 'Derrota 2 Guardianes o supera 2 salas de Desafío en los Actos II–V.',
    tacticalConstraintLabel: 'Guardianes/Desafíos superados',
    minActOrder: 2,
    conditionKind: 'complete_challenge_or_guardian',
    targetCount: 2,
    reward: { reputation: 22, rivalRepDelta: -3, slagShard: 22, runeEssence: 4, grantRuneId: 'rune_phase_strider' },
  },
  {
    id: 'ctr_veil_act3_boss',
    factionId: 'veil_cartographers',
    title: 'Fracturar la Ciudadela',
    briefing: 'Derrota al Jefe de cierre de la Ciudadela del Velo (Acto III) o posterior.',
    tacticalConstraintLabel: 'Jefe de Acto III+ derrotado',
    minActOrder: 3,
    targetActId: 'act_3_veil',
    conditionKind: 'defeat_act_boss',
    targetCount: 1,
    isEliteContract: true,
    reward: { reputation: 28, slagShard: 26, runeEssence: 5, grantRuneId: 'rune_kinetic_prism' },
  },
  {
    id: 'ctr_ash_austere_boss',
    factionId: 'ash_wardens',
    title: 'Prueba de los 6 HP',
    briefing: 'Derrota a cualquier Jefe de Acto con como máximo 1 curación de combate utilizada.',
    tacticalConstraintLabel: 'Jefe derrotado con <= 1 cura',
    minActOrder: 3,
    conditionKind: 'defeat_boss_max_one_heal',
    targetCount: 1,
    isEliteContract: true,
    reward: { reputation: 26, slagShard: 28, runeEssence: 5, grantRuneId: 'rune_verdict_spark' },
  },
  {
    id: 'ctr_ash_clean_elites',
    factionId: 'ash_wardens',
    title: 'Escuadra Implacable',
    briefing: 'Despeja 2 salas con élites activos sin sufrir golpes pesados de 2 HP.',
    tacticalConstraintLabel: 'Cero impactos pesados (2 HP)',
    minActOrder: 3,
    conditionKind: 'clear_elite_no_heavy_hit',
    targetCount: 2,
    isEliteContract: true,
    reward: { reputation: 24, rivalRepDelta: -3, slagShard: 26, runeEssence: 4, unlockRecipeId: 'rune_momentum_seal' },
  },
  {
    id: 'ctr_ash_throne_assault',
    factionId: 'ash_wardens',
    title: 'Asedio al Trono del Fin',
    briefing: 'Derrota al Jefe de cierre del Acto IV o Acto V para asegurar el futuro de la Ciudad-Hub.',
    tacticalConstraintLabel: 'Jefe de Acto IV o V abatido',
    minActOrder: 4,
    conditionKind: 'defeat_act_boss',
    targetCount: 1,
    isEliteContract: true,
    reward: { reputation: 32, slagShard: 38, runeEssence: 6, grantRuneId: 'rune_momentum_seal' },
  },
];

export const TACTICAL_CONTRACT_MAP: Readonly<Record<string, TacticalContractDef>> = Object.fromEntries(
  TACTICAL_CONTRACTS.map((c) => [c.id, c]),
);
