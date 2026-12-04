/**
 * Advanced RPG Itemization Catalog (Block 8):
 * - Consolidated Rarity Hierarchy (common -> uncommon -> rare -> epic -> legendary & cursed)
 * - 14 Controlled Prefixes/Suffixes with explicit incompatibility groups & cursed trade-offs
 * - 6 Named Relic Sets with 2-piece & 3-piece thresholds (never forcing full set completion)
 * - Deterministic Weapon Evolution specs (Forge + Mastery / Event ascension)
 * Pure static data (zero DOM or runtime side effects).
 */
import type { WeaponRarity } from '../core/types';
import type { RpgFactionId, WeaponFamilyId } from './rpgCore';

export type ItemRarityTier = WeaponRarity | 'legendary';

export type WeaponAffixSlot = 'prefix' | 'suffix';

export type WeaponAffixCategory = 'offensive' | 'defensive' | 'elemental' | 'economic' | 'functional' | 'cursed';

export type WeaponAffixId =
  | 'brutal'
  | 'keen'
  | 'rapid'
  | 'ricocheting'
  | 'volatile_edge'
  | 'phasing_dash'
  | 'piercing_tip'
  | 'pyro_infused'
  | 'cryo_tempered'
  | 'venom_etched'
  | 'voltaic_arc'
  | 'gilded'
  | 'cursed_bloodpact'
  | 'cursed_glassfury';

export interface WeaponAffixDef {
  readonly id: WeaponAffixId;
  readonly slot: WeaponAffixSlot;
  readonly category: WeaponAffixCategory;
  readonly label: string;
  readonly shortDesc: string;
  readonly curseCostDesc?: string;
  readonly conflictGroup?: string;
  readonly minStage: number;
  readonly weight: number;
  readonly isCursed?: boolean;
  readonly damagePct?: number;
  readonly fireRatePct?: number;
  readonly critChance?: number;
  readonly critMult?: number;
  readonly extraBounces?: number;
  readonly extraPierce?: number;
  readonly goldBonusPct?: number;
  readonly manaCostMult?: number;
  readonly extraDamageTaken?: number;
  readonly dashReloadMana?: number;
  readonly critExplosionDmg?: number;
  readonly critChainArcs?: number;
  readonly elementalApply?: 'fire' | 'frost' | 'poison';
}

export interface RolledWeaponItem {
  readonly weaponId: string;
  readonly tier: ItemRarityTier;
  readonly affixes: readonly WeaponAffixId[];
  readonly originLabel: string;
  readonly evolvedId?: WeaponEvolutionId;
  readonly evolvedTitle?: string;
  readonly cursePurified?: boolean;
}

export type RelicSetId =
  | 'set_forge_juggernaut'
  | 'set_sigil_conclave'
  | 'set_abyss_stalker'
  | 'set_prismatic_engine'
  | 'set_crimson_covenant'
  | 'set_gilded_contraband';

export interface RelicSetThresholdBonus {
  readonly pieces: 2 | 3;
  readonly summary: string;
  readonly damagePct?: number;
  readonly fireRatePct?: number;
  readonly critChance?: number;
  readonly critMult?: number;
  readonly moveSpeedPct?: number;
  readonly goldBonusPct?: number;
  readonly extraBounces?: number;
  readonly extraPierce?: number;
  readonly elementalPotencyPct?: number;
  readonly shopDiscountPct?: number;
  readonly specialRule?:
    | 'pulse_fire_ring'
    | 'crit_mana_cd'
    | 'dash_shadow_mine'
    | 'bounce_scorch'
    | 'crimson_cull'
    | 'gold_restores_mana';
  readonly drawbackDesc?: string;
}

export interface RelicSetDef {
  readonly id: RelicSetId;
  readonly name: string;
  readonly glyph: string;
  readonly accentColor: string;
  readonly factionAffinity?: RpgFactionId;
  readonly relicIds: readonly string[];
  readonly thresholds: readonly [RelicSetThresholdBonus, RelicSetThresholdBonus];
}

export type WeaponEvolutionId = 'iron_ascension' | 'sigil_overdrive' | 'abyssal_mutation';

export interface WeaponEvolutionSpec {
  readonly id: WeaponEvolutionId;
  readonly titlePrefix: string;
  readonly accentColor: string;
  readonly targetTier: 'legendary' | 'cursed';
  readonly families: readonly WeaponFamilyId[];
  readonly minForgeLevel: number;
  readonly minMasteryRank: number;
  readonly summary: string;
  readonly drawback?: string;
  readonly bonusAffix: WeaponAffixId;
}

export const ITEM_RARITY_TIER_META: Readonly<
  Record<ItemRarityTier, { label: string; color: string; border: string; maxAffixes: number }>
> = {
  common: { label: 'Común', color: '#c7c2b6', border: '#5a5f6b', maxAffixes: 0 },
  uncommon: { label: 'Inusual', color: '#2ea893', border: '#2ea893', maxAffixes: 1 },
  rare: { label: 'Rara', color: '#38bdf8', border: '#38bdf8', maxAffixes: 1 },
  epic: { label: 'Épica', color: '#c9973e', border: '#c9973e', maxAffixes: 2 },
  legendary: { label: 'Legendaria', color: '#fde047', border: '#f59e0b', maxAffixes: 2 },
  cursed: { label: 'Maldita', color: '#d92638', border: '#d92638', maxAffixes: 2 },
};

export const WEAPON_AFFIX_CATALOG: readonly WeaponAffixDef[] = [
  {
    id: 'brutal',
    slot: 'prefix',
    category: 'offensive',
    label: 'Brutal',
    shortDesc: '+12% daño directo y mayor impacto físico.',
    conflictGroup: 'core_offense',
    minStage: 1,
    weight: 16,
    damagePct: 0.12,
  },
  {
    id: 'keen',
    slot: 'prefix',
    category: 'offensive',
    label: 'Afilada',
    shortDesc: '+8% prob. crítica y +0.20× multiplicador crítico.',
    conflictGroup: 'core_offense',
    minStage: 1,
    weight: 14,
    critChance: 0.08,
    critMult: 0.2,
  },
  {
    id: 'rapid',
    slot: 'prefix',
    category: 'offensive',
    label: 'Acelerada',
    shortDesc: '+11% cadencia de ataque.',
    conflictGroup: 'core_offense',
    minStage: 1,
    weight: 14,
    fireRatePct: 0.11,
  },
  {
    id: 'pyro_infused',
    slot: 'prefix',
    category: 'elemental',
    label: 'Ígnea',
    shortDesc: 'Imbuye quemadura ígnea al impactar.',
    conflictGroup: 'element_infusion',
    minStage: 1,
    weight: 12,
    damagePct: 0.05,
    elementalApply: 'fire',
  },
  {
    id: 'cryo_tempered',
    slot: 'prefix',
    category: 'elemental',
    label: 'Criogénica',
    shortDesc: 'Ralentiza/congela objetivos 1.8s al impactar.',
    conflictGroup: 'element_infusion',
    minStage: 1,
    weight: 12,
    elementalApply: 'frost',
  },
  {
    id: 'venom_etched',
    slot: 'prefix',
    category: 'elemental',
    label: 'Corrosiva',
    shortDesc: 'Aplica veneno corrosivo durante 2.4s.',
    conflictGroup: 'element_infusion',
    minStage: 1,
    weight: 12,
    elementalApply: 'poison',
  },
  {
    id: 'ricocheting',
    slot: 'suffix',
    category: 'functional',
    label: 'de Rebote',
    shortDesc: '+1 rebote en muros y obstáculos.',
    conflictGroup: 'ballistic_mod',
    minStage: 1,
    weight: 12,
    extraBounces: 1,
  },
  {
    id: 'piercing_tip',
    slot: 'suffix',
    category: 'functional',
    label: 'Perforante',
    shortDesc: '+1 perforación contra objetivos alineados.',
    conflictGroup: 'ballistic_mod',
    minStage: 1,
    weight: 12,
    extraPierce: 1,
  },
  {
    id: 'volatile_edge',
    slot: 'suffix',
    category: 'functional',
    label: 'de Detonación',
    shortDesc: 'Los golpes críticos detonan una explosión encadenada menor.',
    conflictGroup: 'crit_proc',
    minStage: 2,
    weight: 10,
    critExplosionDmg: 24,
  },
  {
    id: 'voltaic_arc',
    slot: 'suffix',
    category: 'functional',
    label: 'del Relámpago',
    shortDesc: 'Los golpes críticos saltan un arco eléctrico a un enemigo cercano.',
    conflictGroup: 'crit_proc',
    minStage: 2,
    weight: 10,
    critChainArcs: 1,
  },
  {
    id: 'phasing_dash',
    slot: 'suffix',
    category: 'defensive',
    label: 'de Fase',
    shortDesc: 'Al hacer Dash recuperas +12 MP al instante.',
    minStage: 1,
    weight: 11,
    dashReloadMana: 12,
  },
  {
    id: 'gilded',
    slot: 'suffix',
    category: 'economic',
    label: 'Áurea',
    shortDesc: '+15% Oro obtenido con esta arma.',
    minStage: 1,
    weight: 11,
    goldBonusPct: 0.15,
  },
  {
    id: 'cursed_bloodpact',
    slot: 'prefix',
    category: 'cursed',
    label: 'Profanada',
    shortDesc: '+22% daño y +10% crítico.',
    curseCostDesc: 'Maldición: +18% coste de Maná (purificable en el Curandero).',
    conflictGroup: 'cursed_pact',
    minStage: 2,
    weight: 6,
    isCursed: true,
    damagePct: 0.22,
    critChance: 0.1,
    manaCostMult: 1.18,
  },
  {
    id: 'cursed_glassfury',
    slot: 'suffix',
    category: 'cursed',
    label: 'del Estigma',
    shortDesc: '+18% cadencia y explosión crítica.',
    curseCostDesc: 'Maldición: +1 daño recibido por golpe (purificable en el Curandero).',
    conflictGroup: 'cursed_pact',
    minStage: 2,
    weight: 6,
    isCursed: true,
    fireRatePct: 0.18,
    critExplosionDmg: 28,
    extraDamageTaken: 1,
  },
];

export const WEAPON_AFFIX_MAP: Readonly<Record<WeaponAffixId, WeaponAffixDef>> = WEAPON_AFFIX_CATALOG.reduce(
  (acc, item) => {
    acc[item.id] = item;
    return acc;
  },
  {} as Record<WeaponAffixId, WeaponAffixDef>,
);

export const RELIC_SET_CATALOG: readonly RelicSetDef[] = [
  {
    id: 'set_forge_juggernaut',
    name: 'Armadura de la Forja',
    glyph: '⚒',
    accentColor: '#c26c38',
    factionAffinity: 'iron_forge',
    relicIds: ['volatile_corpse', 'overcharged_parry', 'napalm_trail', 'orbital_aegis'],
    thresholds: [
      { pieces: 2, summary: '+12% daño directo y +10% potencia explosiva.', damagePct: 0.12 },
      { pieces: 3, summary: 'Pulso [C] deja un anillo ígneo abrasador alrededor.', damagePct: 0.08, specialRule: 'pulse_fire_ring' },
    ],
  },
  {
    id: 'set_sigil_conclave',
    name: 'Cónclave de Runas',
    glyph: '❖',
    accentColor: '#a855f7',
    factionAffinity: 'sigil_conclave',
    relicIds: ['voltaic_coil', 'brittle_frost', 'overload_battery', 'orbital_aegis'],
    thresholds: [
      { pieces: 2, summary: '+16% potencia elemental y de reacciones.', elementalPotencyPct: 0.16 },
      { pieces: 3, summary: 'Los críticos restauran +4 MP y aceleran Pulso [C].', critChance: 0.06, specialRule: 'crit_mana_cd' },
    ],
  },
  {
    id: 'set_abyss_stalker',
    name: 'Acecho del Abismo',
    glyph: '☠',
    accentColor: '#c9973e',
    factionAffinity: 'abyss_scavengers',
    relicIds: ['spectral_step', 'crimson_fang', 'necrotic_spores', 'glass_cannon'],
    thresholds: [
      { pieces: 2, summary: '+8% prob. crítica y +8% velocidad de movimiento.', critChance: 0.08, moveSpeedPct: 0.08 },
      { pieces: 3, summary: 'El Dash siembra una carga sombría que estalla tras 0.3s.', critMult: 0.25, specialRule: 'dash_shadow_mine' },
    ],
  },
  {
    id: 'set_prismatic_engine',
    name: 'Motor Prismático',
    glyph: '✦',
    accentColor: '#38bdf8',
    relicIds: ['kinetic_ricochet', 'fractured_prism', 'piercing_core', 'room_echo'],
    thresholds: [
      { pieces: 2, summary: '+1 rebote y +1 perforación en todo tu arsenal.', extraBounces: 1, extraPierce: 1 },
      { pieces: 3, summary: 'Proyectiles rebotados queman y ganan +10% cadencia.', fireRatePct: 0.1, specialRule: 'bounce_scorch' },
    ],
  },
  {
    id: 'set_crimson_covenant',
    name: 'Pacto Carmesí',
    glyph: '🩸',
    accentColor: '#d92638',
    relicIds: ['glass_cannon', 'crimson_fang', 'volatile_corpse'],
    thresholds: [
      { pieces: 2, summary: '+15% daño total y cura +1 HP cada 10 bajas.', damagePct: 0.15, specialRule: 'crimson_cull' },
      {
        pieces: 3,
        summary: '+0.35× multiplicador crítico.',
        critMult: 0.35,
        drawbackDesc: 'Riesgo ritual: enemigos ligeramente más rápidos si acumulas maldiciones.',
      },
    ],
  },
  {
    id: 'set_gilded_contraband',
    name: 'Contrabando Áureo',
    glyph: '⚖',
    accentColor: '#eab308',
    factionAffinity: 'abyss_scavengers',
    relicIds: ['midas_spark', 'room_echo', 'spectral_step', 'overload_battery'],
    thresholds: [
      { pieces: 2, summary: '+18% Oro y -10% en costes de tienda/reroll.', goldBonusPct: 0.18, shopDiscountPct: 0.1 },
      { pieces: 3, summary: 'Recoger esquirlas de Oro restaura +3 MP.', goldBonusPct: 0.1, specialRule: 'gold_restores_mana' },
    ],
  },
];

export const WEAPON_EVOLUTION_SPECS: readonly WeaponEvolutionSpec[] = [
  {
    id: 'iron_ascension',
    titlePrefix: 'Forjada en Sangre',
    accentColor: '#fde047',
    targetTier: 'legendary',
    families: ['ballistic', 'heavy_ordnance', 'blade_melee'],
    minForgeLevel: 2,
    minMasteryRank: 1,
    summary: 'Ascensión Legendaria: +18% daño y explosión encadenada en críticos.',
    bonusAffix: 'volatile_edge',
  },
  {
    id: 'sigil_overdrive',
    titlePrefix: 'Sigilo Primordial',
    accentColor: '#c084fc',
    targetTier: 'legendary',
    families: ['arcane_beam', 'kinetic_thrown', 'summon_pact'],
    minForgeLevel: 2,
    minMasteryRank: 1,
    summary: 'Ascensión Legendaria: +15% potencia elemental y arcos voltaicos en críticos.',
    bonusAffix: 'voltaic_arc',
  },
  {
    id: 'abyssal_mutation',
    titlePrefix: 'Corrupción Abisal',
    accentColor: '#d92638',
    targetTier: 'cursed',
    families: ['ballistic', 'heavy_ordnance', 'arcane_beam', 'blade_melee', 'kinetic_thrown', 'summon_pact'],
    minForgeLevel: 2,
    minMasteryRank: 0,
    summary: 'Mutación Maldita: +22% daño y +10% crítico.',
    drawback: '+18% coste de Maná (purificable con el Curandero).',
    bonusAffix: 'cursed_bloodpact',
  },
];
