/**
 * Data-Driven RPG Skill Tree Catalog (60 playable nodes = 5 classes × 3 branches × 4 nodes):
 * - Iron Vanguard (12 nodes): Bastión, Demoledor, Artillero de Asedio
 * - Sigil Acolyte (12 nodes): Piromante, Crio-Arcano, Tejedor Voltaico
 * - Abyss Stalker (12 nodes): Sombra, Ejecutor, Heraldo Hemático
 * - Plague Alchemist + Chrono Warden (24 nodes imported from `skillsExtra.ts`)
 * Every branch features: 2 Tier-1 passives -> 1 Tier-2 `active_mod` altering [Q] -> 1 Tier-3 `keystone`.
 * Pure static data (zero DOM or runtime side effects).
 */
import {
  CLASS_CATALOG,
  CLASS_IDS,
  CLASS_MAP,
  DEFAULT_RPG_CLASS_ID,
  getBranchesForClass,
  isRpgClassId,
  SPEC_BRANCH_CATALOG,
  SPEC_BRANCH_MAP,
  type RpgClassDef,
  type RpgClassId,
  type RpgSpecBranchDef,
  type SpecBranchId,
} from './classes';
import { VANGUARD_ACOLYTE_SKILL_NODES } from './skillsCore';
import { EXTRA_CLASS_SKILL_NODES } from './skillsExtra';

export {
  CLASS_CATALOG,
  CLASS_IDS,
  CLASS_MAP,
  DEFAULT_RPG_CLASS_ID,
  getBranchesForClass,
  isRpgClassId,
  SPEC_BRANCH_CATALOG,
  SPEC_BRANCH_MAP,
  type RpgClassDef,
  type RpgClassId,
  type RpgSpecBranchDef,
  type SpecBranchId,
};

export type SkillNodeKind = 'passive' | 'active_mod' | 'keystone';

export interface SkillNodeModifiers {
  readonly damagePctPerRank?: number;
  readonly meleeDamagePctPerRank?: number;
  readonly fireRatePctPerRank?: number;
  readonly moveSpeedPctPerRank?: number;
  readonly critChancePerRank?: number;
  readonly critMultPerRank?: number;
  readonly elementalPotencyPctPerRank?: number;
  readonly dashCdPctPerRank?: number;
  readonly classSkillCdPctPerRank?: number;
  readonly pulseCdPctPerRank?: number;
  readonly manaRegenPerRank?: number;
  readonly maxHpBonusPerRank?: number;
  readonly healEfficiencyPctPerRank?: number;
  readonly extraPiercePerRank?: number;
  readonly extraBouncesPerRank?: number;
  readonly turretFireRatePctPerRank?: number;
  readonly turretLifePctPerRank?: number;
  readonly goldBonusPctPerRank?: number;
  readonly chargeSpeedPctPerRank?: number;
}

export interface SkillNodeDef {
  readonly id: string;
  readonly classId: RpgClassId;
  readonly branchId: SpecBranchId;
  readonly tier: 1 | 2 | 3;
  readonly maxRank: number;
  readonly requires: readonly string[];
  readonly kind: SkillNodeKind;
  readonly name: string;
  readonly description: string;
  readonly synergyTags: readonly string[];
  readonly modifiers: SkillNodeModifiers;
  readonly flags: readonly string[];
}

const STALKER_SKILL_NODES: readonly SkillNodeDef[] = [
  // ======================== ACECHADOR DEL ABISMO ========================
  // Rama 1: Sombra
  {
    id: 'ss_phantom_step',
    classId: 'abyss_stalker',
    branchId: 'stalker_shadow',
    tier: 1,
    maxRank: 2,
    requires: [],
    kind: 'passive',
    name: 'Estela Cortante',
    description:
      'Al hacer Dash dejas un eco cortante (85 px) que daña y aplica Sangrado; reduce el CD de Dash 8% por rango.',
    synergyTags: ['Dash', 'Sangrado', 'Movilidad'],
    modifiers: { dashCdPctPerRank: 0.08, moveSpeedPctPerRank: 0.04 },
    flags: ['stalker_dash_echo'],
  },
  {
    id: 'ss_flank_momentum',
    classId: 'abyss_stalker',
    branchId: 'stalker_shadow',
    tier: 1,
    maxRank: 2,
    requires: [],
    kind: 'passive',
    name: 'Impulso de Emboscada',
    description:
      'Los críticos tras Dash o [Q] restauran +12 MP y otorgan +9% cadencia y probabilidad crítica por rango.',
    synergyTags: ['Dash', 'Crítico', 'MP'],
    modifiers: { fireRatePctPerRank: 0.06, critChancePerRank: 0.05 },
    flags: ['stalker_crit_momentum'],
  },
  {
    id: 'ss_reset_blade',
    classId: 'abyss_stalker',
    branchId: 'stalker_shadow',
    tier: 2,
    maxRank: 1,
    requires: ['ss_phantom_step'],
    kind: 'active_mod',
    name: 'Eco Incesante',
    description:
      'MOD [Q]: Si Paso de Cuchilla elimina un enemigo o corta a un objetivo marcado, recupera 45% de su CD y resetea tu Dash.',
    synergyTags: ['MOD [Q]', 'Dash', 'Baja'],
    modifiers: {},
    flags: ['q_stalker_reset_blade'],
  },
  {
    id: 'ss_mirage_keystone',
    classId: 'abyss_stalker',
    branchId: 'stalker_shadow',
    tier: 3,
    maxRank: 1,
    requires: ['ss_reset_blade', 'ss_flank_momentum'],
    kind: 'keystone',
    name: 'Cadena de Ecos',
    description:
      'PIEDRA ANGULAR: Encadenar Dash -> Crítico -> [Q] o [C] invoca un doble eco de cuchillas hacia todos los enemigos marcados cercanos.',
    synergyTags: ['KEYSTONE', 'Dash+[Q]', 'Ecos'],
    modifiers: { critChancePerRank: 0.08 },
    flags: ['keystone_echo_chain'],
  },

  // Rama 2: Ejecutor
  {
    id: 'se_marked_pierce',
    classId: 'abyss_stalker',
    branchId: 'stalker_executioner',
    tier: 1,
    maxRank: 2,
    requires: [],
    kind: 'passive',
    name: 'Mira Perforante',
    description:
      'Ganas +1 perforación en disparos; tus ataques contra objetivos marcados ganan +12% daño crítico por rango.',
    synergyTags: ['Marca', 'Perforación', 'Crítico'],
    modifiers: { extraPiercePerRank: 1, critMultPerRank: 0.12 },
    flags: ['stalker_marked_pierce'],
  },
  {
    id: 'se_charge_deadeye',
    classId: 'abyss_stalker',
    branchId: 'stalker_executioner',
    tier: 1,
    maxRank: 2,
    requires: [],
    kind: 'passive',
    name: 'Ojo de Verdugo',
    description:
      'Armas de carga aceleran +16% por rango; tus críticos marcan automáticamente al objetivo (+5% prob. crítica/rango).',
    synergyTags: ['Carga', 'Marca', 'Armas'],
    modifiers: { chargeSpeedPctPerRank: 0.16, critChancePerRank: 0.05 },
    flags: ['stalker_crit_marks'],
  },
  {
    id: 'se_sniper_blink',
    classId: 'abyss_stalker',
    branchId: 'stalker_executioner',
    tier: 2,
    maxRank: 1,
    requires: ['se_marked_pierce'],
    kind: 'active_mod',
    name: 'Sentencia Perforante',
    description:
      'MOD [Q]: Paso de Cuchilla dispara además una lanza perforante de precisión a lo largo de la trayectoria que marca toda la fila.',
    synergyTags: ['MOD [Q]', 'Perforación', 'Marca'],
    modifiers: {},
    flags: ['q_stalker_pierce_lance'],
  },
  {
    id: 'se_verdict_keystone',
    classId: 'abyss_stalker',
    branchId: 'stalker_executioner',
    tier: 3,
    maxRank: 1,
    requires: ['se_sniper_blink', 'se_charge_deadeye'],
    kind: 'keystone',
    name: 'Golpe Definitivo',
    description:
      'PIEDRA ANGULAR: Impactar objetivos Marcados con perforación o bajo 30% HP detona Sentencia Crítica (+40% mult. crítico, respeta tope 14% en jefes) y propaga Marca.',
    synergyTags: ['KEYSTONE', 'Marca+Perforación', 'Ejecución'],
    modifiers: { critMultPerRank: 0.25 },
    flags: ['keystone_final_verdict'],
  },

  // Rama 3: Heraldo Hemático
  {
    id: 'sh_crimson_edge',
    classId: 'abyss_stalker',
    branchId: 'stalker_hematic',
    tier: 1,
    maxRank: 2,
    requires: [],
    kind: 'passive',
    name: 'Filo Carmesí',
    description:
      'Enemigos con Sangrado reciben +10% daño por rango y al morir restauran +14 MP (sinergia con armas de sangre/malditas).',
    synergyTags: ['Sangrado', 'Sangre', 'MP'],
    modifiers: { damagePctPerRank: 0.05 },
    flags: ['stalker_bleed_amp'],
  },
  {
    id: 'sh_pact_poise',
    classId: 'abyss_stalker',
    branchId: 'stalker_hematic',
    tier: 1,
    maxRank: 2,
    requires: [],
    kind: 'passive',
    name: 'Equilibrio del Pacto',
    description:
      'Por debajo del 60% de HP ganas +14% daño y +12% prob. crítica; curarte al máximo otorga 1 Escudo Hemático breve.',
    synergyTags: ['Riesgo HP', 'Crítico', 'Escudo'],
    modifiers: { critChancePerRank: 0.04, healEfficiencyPctPerRank: 0.12 },
    flags: ['stalker_low_hp_power'],
  },
  {
    id: 'sh_blood_reap',
    classId: 'abyss_stalker',
    branchId: 'stalker_hematic',
    tier: 2,
    maxRank: 1,
    requires: ['sh_crimson_edge'],
    kind: 'active_mod',
    name: 'Cosecha Carmesí',
    description:
      'MOD [Q]: Si Paso de Cuchilla atraviesa ≥2 objetivos sangrantes (o un jefe sangrando), drena +1 HP (enfriamiento 10 s).',
    synergyTags: ['MOD [Q]', 'Sangrado', 'Curación'],
    modifiers: {},
    flags: ['q_stalker_blood_reap'],
  },
  {
    id: 'sh_crimson_keystone',
    classId: 'abyss_stalker',
    branchId: 'stalker_hematic',
    tier: 3,
    maxRank: 1,
    requires: ['sh_blood_reap', 'sh_pact_poise'],
    kind: 'keystone',
    name: 'Juicio Hemático',
    description:
      'PIEDRA ANGULAR: Activar [Q] o [C] consume el Sangrado de enemigos cercanos detonando Ejecución Hemática escalada por tu riesgo vital.',
    synergyTags: ['KEYSTONE', 'Sangrado+Ejecución', '[Q]+[C]'],
    modifiers: { damagePctPerRank: 0.08 },
    flags: ['keystone_hematic_verdict'],
  },
];

export const SKILL_NODES: readonly SkillNodeDef[] = [
  ...VANGUARD_ACOLYTE_SKILL_NODES,
  ...STALKER_SKILL_NODES,
  ...EXTRA_CLASS_SKILL_NODES,
];

export const SKILL_NODE_MAP: Readonly<Record<string, SkillNodeDef>> = SKILL_NODES.reduce(
  (acc, node) => {
    acc[node.id] = node;
    return acc;
  },
  {} as Record<string, SkillNodeDef>,
);

export function getSkillsForClass(classId: RpgClassId): SkillNodeDef[] {
  return SKILL_NODES.filter((n) => n.classId === classId);
}

export function getSkillsForBranch(branchId: SpecBranchId): SkillNodeDef[] {
  return SKILL_NODES.filter((n) => n.branchId === branchId);
}
