/**
 * Relics 2.0 core definitions: types, visual hero traits, rule-changing anchors,
 * the 16 foundational rule-changing relics, and 18 emergent 2/4/6-threshold tag synergies.
 * Pure static data (zero DOM or simulation imports).
 */

export type RelicRarity = 'common' | 'rare' | 'epic' | 'cursed';

export type RelicTag =
  | 'bounce'
  | 'split'
  | 'chain'
  | 'fire'
  | 'poison'
  | 'frost'
  | 'orbit'
  | 'dash'
  | 'crit'
  | 'vampiric'
  | 'explosive'
  | 'glass';

/** Visible physical transformations applied to the hero sprite & projectile auras. */
export type HeroVisualTrait = 'halo' | 'wings' | 'horns' | 'trail';

/** Rule-changing Anchor Relics that fundamentally alter how a run is played. */
export type AnchorRuleId =
  | 'no_dash_double_shot'
  | 'melee_only_titan'
  | 'mana_shield'
  | 'glass_overdrive'
  | 'ricochet_madness'
  | 'blood_cast'
  | 'heavy_juggernaut'
  | 'hyper_dash_assassin';

export interface RelicEffectSpec {
  readonly damagePct?: number;
  readonly fireRatePct?: number;
  readonly critChance?: number;
  readonly critMult?: number;
  readonly moveSpeedPct?: number;
  readonly maxHpDelta?: number;
  readonly maxManaDelta?: number;
  readonly manaRegenDelta?: number;
  readonly goldBonusPct?: number;
  readonly extraPierce?: number;
  readonly extraBounces?: number;
  readonly dashCdMult?: number;
  readonly damageTakenDelta?: number;
  readonly enemySpeedDelta?: number;
  readonly manaCostMult?: number;
  readonly meleeDamagePct?: number;
  readonly meleeRangeDelta?: number;
  readonly onHitFreezeSec?: number;
  readonly onHitPoisonSec?: number;
  readonly onHitBurnDps?: number;
  readonly onHitManaGain?: number;
  readonly onHitChainTargets?: number;
  readonly onKillExplodeDmg?: number;
  readonly onKillGoldBonus?: number;
  readonly onDashShockDmg?: number;
  readonly stingerBonusStacks?: number;
  readonly visualTrait?: HeroVisualTrait;
  readonly bulletTint?: string;
  readonly anchorRule?: AnchorRuleId;
  readonly isBloodPact?: boolean;
}

export type CoreRelicId =
  | 'kinetic_ricochet'
  | 'fractured_prism'
  | 'voltaic_coil'
  | 'volatile_corpse'
  | 'necrotic_spores'
  | 'brittle_frost'
  | 'napalm_trail'
  | 'spectral_step'
  | 'orbital_aegis'
  | 'overcharged_parry'
  | 'crimson_fang'
  | 'overload_battery'
  | 'glass_cannon'
  | 'midas_spark'
  | 'room_echo'
  | 'piercing_core';

/** Open union keeping strict autocomplete for core relics while supporting 140+ expanded IDs. */
export type RelicId = CoreRelicId | (string & {});

export type TagSynergyId =
  | 'sustained_inferno'
  | 'voltaic_storm'
  | 'prismatic_rain'
  | 'phantom_sprinter'
  | 'cryo_plague'
  | 'executioner'
  | 'ashen_lord'
  | 'solar_apocalypse'
  | 'voltaic_archangel'
  | 'tesla_singularity'
  | 'fractal_tempest'
  | 'prismatic_cataclysm'
  | 'quantum_phantom'
  | 'eternal_blight'
  | 'absolute_edge'
  | 'crystal_deity'
  | 'crimson_avatar'
  | 'blood_sovereign';

export interface RelicDefinition {
  readonly id: RelicId;
  readonly name: string;
  readonly shortDesc: string;
  readonly rarity: RelicRarity;
  readonly tags: readonly [RelicTag, RelicTag];
  readonly weight: number;
  readonly maxStacks: number;
  readonly accentColor: string;
  readonly glyph: string;
  readonly buffText?: string;
  readonly nerfText?: string;
  readonly isAnchor?: boolean;
  readonly visualTrait?: HeroVisualTrait;
  readonly effect?: RelicEffectSpec;
  readonly params: Readonly<Record<string, number>>;
}

export interface TagSynergyDefinition {
  readonly id: TagSynergyId;
  readonly name: string;
  readonly requiredTags: readonly RelicTag[];
  readonly threshold: 2 | 4 | 6;
  readonly tier: 1 | 2 | 3;
  readonly requirementLabel: string;
  readonly shortDesc: string;
  readonly accentColor: string;
  readonly glyph: string;
  readonly visualTrait?: HeroVisualTrait;
  readonly params: Readonly<Record<string, number>>;
}

export const RELIC_TAG_LABELS: Readonly<Record<RelicTag, string>> = {
  bounce: 'REBOTE',
  split: 'DIVISIÓN',
  chain: 'CADENA',
  fire: 'FUEGO',
  poison: 'VENENO',
  frost: 'ESCARCHA',
  orbit: 'ÓRBITA',
  dash: 'DASH',
  crit: 'CRÍTICO',
  vampiric: 'VAMPÍRICO',
  explosive: 'EXPLOSIVO',
  glass: 'CRISTAL',
};

export const RELIC_RARITY_META: Readonly<
  Record<RelicRarity, { readonly label: string; readonly color: string; readonly border: string }>
> = {
  common: { label: 'Común', color: '#cbd5e1', border: '#64748b' },
  rare: { label: 'Rara', color: '#38bdf8', border: '#38bdf8' },
  epic: { label: 'Épica', color: '#c084fc', border: '#a855f7' },
  cursed: { label: 'Maldita', color: '#fb7185', border: '#f43f5e' },
};

export const CORE_RELICS: readonly RelicDefinition[] = [
  {
    id: 'kinetic_ricochet',
    name: 'Rebote Cinético',
    shortDesc: 'Tus proyectiles rebotan +1 vez en muros/obstáculos y ganan +18% daño por cada rebote.',
    rarity: 'common',
    tags: ['bounce', 'crit'],
    weight: 16,
    maxStacks: 3,
    accentColor: '#fbbf24',
    glyph: '⤸',
    params: { extraBounces: 1, damageGainPerBounce: 0.18 },
  },
  {
    id: 'fractured_prism',
    name: 'Prisma Fracturado',
    shortDesc: 'Al impactar un enemigo, tu disparo se divide en 2 micro-esquirlas anguladas (sin bucles).',
    rarity: 'rare',
    tags: ['split', 'bounce'],
    weight: 12,
    maxStacks: 2,
    accentColor: '#fde047',
    glyph: '◈',
    visualTrait: 'trail',
    params: { shardCount: 2, shardDamageRatio: 0.48, stackBonusRatio: 0.14, spreadRad: 0.44 },
  },
  {
    id: 'voltaic_coil',
    name: 'Bobina Voltaica',
    shortDesc: 'Los críticos y bajas desatan un arco eléctrico visible que salta a 2 enemigos cercanos.',
    rarity: 'rare',
    tags: ['chain', 'crit'],
    weight: 12,
    maxStacks: 3,
    accentColor: '#38bdf8',
    glyph: '⚡',
    visualTrait: 'halo',
    params: { baseTargets: 2, range: 235, damageRatio: 0.58, minDamage: 16 },
  },
  {
    id: 'volatile_corpse',
    name: 'Cadáver Volátil',
    shortDesc: 'Los enemigos eliminados explotan en área y dejan una zona incendiaria breve en el suelo.',
    rarity: 'common',
    tags: ['explosive', 'fire'],
    weight: 15,
    maxStacks: 3,
    accentColor: '#f97316',
    glyph: '✹',
    params: { explosionRadius: 96, explosionDamage: 36, fireRadius: 70, fireDuration: 2.8, fireDps: 24 },
  },
  {
    id: 'necrotic_spores',
    name: 'Esporas Necróticas',
    shortDesc: 'Los enemigos eliminados liberan un charco tóxico persistente que envenena a otros rivales.',
    rarity: 'common',
    tags: ['poison', 'explosive'],
    weight: 15,
    maxStacks: 3,
    accentColor: '#84cc16',
    glyph: '☣',
    params: { zoneRadius: 86, zoneDuration: 4.8, radiusPerStack: 14 },
  },
  {
    id: 'brittle_frost',
    name: 'Escarcha Quebradiza',
    shortDesc: 'Congela al impactar (+35% daño crítico a helados) y al morir dispara 4 agujas de hielo radiales.',
    rarity: 'rare',
    tags: ['frost', 'crit'],
    weight: 12,
    maxStacks: 3,
    accentColor: '#7dd3fc',
    glyph: '❄',
    params: { freezeSec: 2.5, critBonusVsFrozen: 0.35, needleCount: 4, needleDamage: 18, needleSpeed: 640 },
  },
  {
    id: 'napalm_trail',
    name: 'Estela de Napalm',
    shortDesc: 'El dash deja 3 brasas incendiarias tras de ti que queman a los perseguidores.',
    rarity: 'common',
    tags: ['dash', 'fire'],
    weight: 15,
    maxStacks: 3,
    accentColor: '#fb923c',
    glyph: '🔥',
    visualTrait: 'trail',
    params: { emberCount: 3, emberRadius: 46, emberDuration: 3.1, emberDps: 26, emberSpacing: 32 },
  },
  {
    id: 'spectral_step',
    name: 'Paso Espectral',
    shortDesc: 'Al hacer dash envenenas a los enemigos cercanos a tu paso y recuperas 20% de maná.',
    rarity: 'rare',
    tags: ['dash', 'poison'],
    weight: 12,
    maxStacks: 3,
    accentColor: '#a3e635',
    glyph: '✦',
    visualTrait: 'wings',
    params: { radius: 98, poisonSec: 4.0, damage: 14, manaRestorePct: 0.2 },
  },
  {
    id: 'orbital_aegis',
    name: 'Égida Orbital',
    shortDesc: 'Invoca 2 orbes giratorios que bloquean proyectiles enemigos y dañan al contacto (+1 orbe/stack, máx 5).',
    rarity: 'epic',
    tags: ['orbit', 'chain'],
    weight: 8,
    maxStacks: 4,
    accentColor: '#22d3ee',
    glyph: '◎',
    visualTrait: 'halo',
    params: { baseOrbs: 2, maxOrbs: 5, orbitRadius: 44, orbRadius: 10, baseSpeed: 3.1, speedPerStack: 0.45, damage: 16 },
  },
  {
    id: 'overcharged_parry',
    name: 'Parry Sobrecargado',
    shortDesc: 'Desviar proyectiles con la espada desata una onda expansiva y reduce drásticamente el CD del Pulso [C].',
    rarity: 'rare',
    tags: ['chain', 'explosive'],
    weight: 12,
    maxStacks: 3,
    accentColor: '#a855f7',
    glyph: '⚔',
    params: { shockRadius: 160, shockDamage: 30, abilityCdReductionSec: 4.5 },
  },
  {
    id: 'crimson_fang',
    name: 'Colmillo Carmesí',
    shortDesc: 'Cada 8 bajas recuperas +1 HP; a vida llena libera una onda sangrienta y +15% crítico temporal.',
    rarity: 'epic',
    tags: ['vampiric', 'crit'],
    weight: 8,
    maxStacks: 3,
    accentColor: '#f43f5e',
    glyph: '🩸',
    visualTrait: 'horns',
    params: { killsRequired: 8, healAmount: 1, fullHpRadius: 150, fullHpDamage: 36, tempCritBonus: 0.15, tempCritSec: 5.5 },
  },
  {
    id: 'overload_battery',
    name: 'Batería de Sobrecarga',
    shortDesc: 'Bajo 25% de maná o cada 5 disparos, tu próximo tiro sale sobrecargado: más grande, explosivo y 0 maná.',
    rarity: 'epic',
    tags: ['chain', 'fire'],
    weight: 8,
    maxStacks: 3,
    accentColor: '#f59e0b',
    glyph: '⚡',
    params: { lowManaPct: 0.25, everyNShots: 5, damageMult: 1.38, radiusMult: 1.38, blastRadius: 82 },
  },
  {
    id: 'glass_cannon',
    name: 'Cañón de Cristal',
    shortDesc: '+45% daño total y +20% prob. crítico, pero recibes +1 daño extra por cada golpe.',
    rarity: 'cursed',
    tags: ['glass', 'crit'],
    weight: 7,
    maxStacks: 2,
    accentColor: '#e879f9',
    glyph: '◇',
    visualTrait: 'horns',
    buffText: '+45% daño total y +20% prob. de crítico con todas las armas.',
    nerfText: 'Recibes +1 de daño adicional en cada impacto recibido.',
    params: { damageBonus: 0.45, critChanceBonus: 0.2, extraDamageTaken: 1 },
  },
  {
    id: 'midas_spark',
    name: 'Chispa de Midas',
    shortDesc: '+35% oro obtenido y recoger oro dispara una chispa teledirigida al enemigo más cercano.',
    rarity: 'rare',
    tags: ['explosive', 'vampiric'],
    weight: 11,
    maxStacks: 3,
    accentColor: '#facc15',
    glyph: '✧',
    params: { goldBonus: 0.35, sparkRange: 460, sparkDamage: 20 },
  },
  {
    id: 'room_echo',
    name: 'Eco de Sala',
    shortDesc: 'Al limpiar una sala ganas 4 s de cadencia frenética en la siguiente y cada 3 tiros sumas 1 proyectil paralelo.',
    rarity: 'epic',
    tags: ['orbit', 'split'],
    weight: 8,
    maxStacks: 3,
    accentColor: '#60a5fa',
    glyph: '❖',
    visualTrait: 'wings',
    params: { frenzySec: 4.0, frenzyCooldownMult: 0.62, everyNShots: 3, parallelOffset: 10 },
  },
  {
    id: 'piercing_core',
    name: 'Núcleo Perforante',
    shortDesc: 'Tus proyectiles perforan +1 enemigo adicional y cada perforación aumenta su daño en +20%.',
    rarity: 'rare',
    tags: ['split', 'glass'],
    weight: 11,
    maxStacks: 3,
    accentColor: '#c084fc',
    glyph: '➤',
    params: { extraPierce: 1, damageGainPerPierce: 0.2 },
  },
] as const;

export { TAG_SYNERGIES } from './relicSynergies';
