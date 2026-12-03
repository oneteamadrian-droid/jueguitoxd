/**
 * Data-driven catalog of 16 rule-changing relics and 6 emergent tag synergies.
 * Pure static data + deterministic query helpers (zero DOM or simulation imports).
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

export type RelicId =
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

export type TagSynergyId =
  | 'sustained_inferno'
  | 'voltaic_storm'
  | 'prismatic_rain'
  | 'phantom_sprinter'
  | 'cryo_plague'
  | 'executioner';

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
  readonly params: Readonly<Record<string, number>>;
}

export interface TagSynergyDefinition {
  readonly id: TagSynergyId;
  readonly name: string;
  readonly requiredTags: readonly RelicTag[];
  readonly threshold: number;
  readonly requirementLabel: string;
  readonly shortDesc: string;
  readonly accentColor: string;
  readonly glyph: string;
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

export const RELIC_CATALOG: readonly RelicDefinition[] = [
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

export const RELIC_MAP: Readonly<Record<RelicId, RelicDefinition>> = RELIC_CATALOG.reduce(
  (acc, def) => {
    acc[def.id] = def;
    return acc;
  },
  {} as Record<RelicId, RelicDefinition>,
);

export const TAG_SYNERGIES: readonly TagSynergyDefinition[] = [
  {
    id: 'sustained_inferno',
    name: 'Infierno Sostenido',
    requiredTags: ['fire'],
    threshold: 2,
    requirementLabel: '2× FUEGO',
    shortDesc: 'Explosiones y zonas de fuego ganan +35% de radio y mayor daño de quemadura.',
    accentColor: '#f97316',
    glyph: '🔥',
    params: { radiusMult: 1.35, damageMult: 1.28 },
  },
  {
    id: 'voltaic_storm',
    name: 'Tormenta Voltaica',
    requiredTags: ['chain'],
    threshold: 2,
    requirementLabel: '2× CADENA',
    shortDesc: 'Los arcos eléctricos saltan a +2 objetivos adicionales en cada descarga.',
    accentColor: '#38bdf8',
    glyph: '⚡',
    params: { extraChainTargets: 2 },
  },
  {
    id: 'prismatic_rain',
    name: 'Lluvia Prismática',
    requiredTags: ['bounce', 'split'],
    threshold: 2,
    requirementLabel: '2× REBOTE / DIVISIÓN',
    shortDesc: 'Los proyectiles rebotados o divididos ganan +25% daño y +25% velocidad.',
    accentColor: '#fde047',
    glyph: '◈',
    params: { damageMult: 1.25, speedMult: 1.25 },
  },
  {
    id: 'phantom_sprinter',
    name: 'Velocista Fantasma',
    requiredTags: ['dash'],
    threshold: 2,
    requirementLabel: '2× DASH',
    shortDesc: 'Cooldown de dash -25% y el dash emite un micro-pulso de empuje alrededor.',
    accentColor: '#22d3ee',
    glyph: '✦',
    params: { dashCooldownMult: 0.75, pulseRadius: 112, pulseKnockback: 310, pulseDamage: 14 },
  },
  {
    id: 'cryo_plague',
    name: 'Plaga Criogénica',
    requiredTags: ['poison', 'frost'],
    threshold: 2,
    requirementLabel: '2× VENENO / ESCARCHA',
    shortDesc: 'Enemigos congelados o envenenados detonan una reacción elemental en área al morir.',
    accentColor: '#34d399',
    glyph: '☣',
    params: { reactionRadius: 132 },
  },
  {
    id: 'executioner',
    name: 'Verdugo',
    requiredTags: ['crit', 'glass'],
    threshold: 2,
    requirementLabel: '2× CRÍTICO / CRISTAL',
    shortDesc: 'Aumenta el multiplicador crítico (+0.45×) y restaura +6 maná en cada impacto crítico.',
    accentColor: '#f43f5e',
    glyph: '◇',
    params: { critMultBonus: 0.45, manaOnCrit: 6 },
  },
] as const;

export const TAG_SYNERGY_MAP: Readonly<Record<TagSynergyId, TagSynergyDefinition>> = TAG_SYNERGIES.reduce(
  (acc, syn) => {
    acc[syn.id] = syn;
    return acc;
  },
  {} as Record<TagSynergyId, TagSynergyDefinition>,
);

export function isRelicId(value: string): value is RelicId {
  return Object.prototype.hasOwnProperty.call(RELIC_MAP, value);
}

export function getRelicStacks(relics: Readonly<Record<string, number>>, id: RelicId): number {
  const count = relics[id];
  return typeof count === 'number' && count > 0 ? Math.floor(count) : 0;
}

/**
 * Aggregates tag totals across all acquired relics (each relic stack contributes 1 to both of its tags).
 * Zero hardcoded ID pairs: synergies emerge strictly from tag accumulation.
 */
export function countRelicTags(relics: Readonly<Record<string, number>>): Record<RelicTag, number> {
  const counts: Record<RelicTag, number> = {
    bounce: 0,
    split: 0,
    chain: 0,
    fire: 0,
    poison: 0,
    frost: 0,
    orbit: 0,
    dash: 0,
    crit: 0,
    vampiric: 0,
    explosive: 0,
    glass: 0,
  };
  for (const [id, rawStacks] of Object.entries(relics)) {
    if (!isRelicId(id) || rawStacks <= 0) continue;
    const stacks = Math.floor(rawStacks);
    const def = RELIC_MAP[id];
    counts[def.tags[0]] += stacks;
    counts[def.tags[1]] += stacks;
  }
  return counts;
}

/** Returns every emergent tag synergy whose required tag count meets or exceeds its threshold. */
export function computeActiveTagSynergies(
  relics: Readonly<Record<string, number>>,
): TagSynergyDefinition[] {
  const tagCounts = countRelicTags(relics);
  const active: TagSynergyDefinition[] = [];
  for (let i = 0; i < TAG_SYNERGIES.length; i++) {
    const syn = TAG_SYNERGIES[i];
    if (syn.requiredTags.some((tag) => tagCounts[tag] >= syn.threshold)) {
      active.push(syn);
    }
  }
  return active;
}

/** Returns synergies that are NOT currently active but WOULD activate upon adding one stack of `candidateId`. */
export function previewSynergiesIfAdded(
  relics: Readonly<Record<string, number>>,
  candidateId: RelicId,
): TagSynergyDefinition[] {
  const beforeIds = new Set(computeActiveTagSynergies(relics).map((s) => s.id));
  const nextRelics: Record<string, number> = { ...relics, [candidateId]: getRelicStacks(relics, candidateId) + 1 };
  return computeActiveTagSynergies(nextRelics).filter((s) => !beforeIds.has(s.id));
}
