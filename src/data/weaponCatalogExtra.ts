import type { WeaponCommitmentFamily, WeaponId, WeaponMechanic, WeaponRarity } from '../core/types';
import type { RelicTag } from './relics';

export interface WeaponMeta {
  id: WeaponId;
  keyHint: string;
  label: string;
  name: string;
  shortLabel: string;
  shortDesc: string;
  rarity: WeaponRarity;
  mechanic: WeaponMechanic;
  commitmentClass: WeaponCommitmentFamily;
  tags: readonly [RelicTag, RelicTag];
  manaCost: number;
  manaRefund: number;
  fireRate: number;
  cooldown: number;
  damage: number;
  color: string;
  accentColor: string;
  tagline: string;
  projectileSpeed?: number;
  pellets?: number;
  spread?: number;
  bounces?: number;
  pierce?: number;
  chainCount?: number;
  splashRadius?: number;
  chargeTimeSec?: number;
  pullRadius?: number;
  isMeleeWeapon?: boolean;
  gashaponPool?: boolean;
  forgeAttachment: string;
}

export interface WeaponRarityMeta {
  readonly label: string;
  readonly themeLabel: string;
  readonly color: string;
  readonly border: string;
  readonly bgTint: string;
  readonly forgeMult: number;
  readonly stageWeights: readonly [number, number, number, number, number];
}

export const WEAPON_RARITY_META: Readonly<Record<WeaponRarity, WeaponRarityMeta>> = {
  common: {
    label: 'Común',
    themeLabel: 'Y2K Acero',
    color: '#c7c2b6',
    border: '#5a5f6b',
    bgTint: '#14161c',
    forgeMult: 1.0,
    stageWeights: [50, 34, 18, 10, 6],
  },
  uncommon: {
    label: 'Inusual',
    themeLabel: 'Steampunk Escoria',
    color: '#2ea893',
    border: '#2ea893',
    bgTint: '#0d1917',
    forgeMult: 1.12,
    stageWeights: [34, 36, 28, 20, 14],
  },
  rare: {
    label: 'Rara',
    themeLabel: 'Cyberpunk Neón',
    color: '#38bdf8',
    border: '#38bdf8',
    bgTint: '#0b1721',
    forgeMult: 1.25,
    stageWeights: [13, 20, 30, 32, 28],
  },
  epic: {
    label: 'Épica',
    themeLabel: 'Tecno-Áureo',
    color: '#c9973e',
    border: '#c9973e',
    bgTint: '#1d170b',
    forgeMult: 1.4,
    stageWeights: [2, 7, 17, 26, 34],
  },
  cursed: {
    label: 'Maldita',
    themeLabel: 'Y2K Oculto',
    color: '#d92638',
    border: '#d92638',
    bgTint: '#1e0b10',
    forgeMult: 1.55,
    stageWeights: [1, 3, 7, 12, 18],
  },
};

export const WEAPON_MECHANIC_LABELS: Readonly<Record<WeaponMechanic, string>> = {
  standard: 'Proyectil / Ráfaga',
  charge: 'Carga Táctil',
  beam: 'Haz Continuo',
  boomerang: 'Bumerán Retorno',
  lob: 'Mortero Parabólico',
  melee_wave: 'Combo Cuerpo a Cuerpo',
  summon: 'Despliegue Autónomo',
  blood: 'Pacto Hemático',
};

export const EXTRA_WEAPON_LIST: readonly WeaponMeta[] = [
  {
    id: 'turret_pod',
    keyHint: '17',
    label: 'Centinela Autónomo',
    name: 'Centinela Autónomo',
    shortLabel: 'Centinela',
    shortDesc: 'Despliega hasta 2 mini-torretas temporales de doble bobina que apuntan solas y heredan tus reliquias.',
    rarity: 'epic',
    mechanic: 'summon',
    commitmentClass: 'heavy',
    tags: ['chain', 'split'],
    manaCost: 28,
    manaRefund: 12,
    fireRate: 2.38,
    cooldown: 0.42,
    damage: 34,
    pellets: 2,
    color: '#10b981',
    accentColor: '#10b981',
    tagline: 'Máx. 2 torretas gemelas · 28 Maná',
    forgeAttachment: 'Servo-Bobina Dual',
  },
  {
    id: 'blood_siphon',
    keyHint: '18',
    label: 'Sifón Hemático',
    name: 'Sifón Hemático',
    shortLabel: 'Sifón',
    shortDesc: 'Cuesta 0 MP; dispara agujas de sangre de alto daño con riesgo de sobrecarga vital.',
    rarity: 'cursed',
    mechanic: 'blood',
    commitmentClass: 'heavy',
    tags: ['vampiric', 'glass'],
    manaCost: 0,
    manaRefund: 8,
    fireRate: 4.17,
    cooldown: 0.24,
    damage: 52,
    projectileSpeed: 940,
    pierce: 1,
    color: '#be123c',
    accentColor: '#d92638',
    tagline: '0 Maná · Sobrecarga cada 6 tiros (-1 HP) · +1 HP cada 12 bajas',
    gashaponPool: true,
    forgeAttachment: 'Aguja Arterial',
  },
  {
    id: 'brimstone_eye',
    keyHint: '19',
    label: 'Ojo de Azufre',
    name: 'Ojo de Azufre',
    shortLabel: 'Azufre',
    shortDesc: 'Carga un rayo abisal sangriento que atraviesa toda la sala e incendia objetivos.',
    rarity: 'cursed',
    mechanic: 'charge',
    commitmentClass: 'precision',
    tags: ['fire', 'vampiric'],
    manaCost: 24,
    manaRefund: 18,
    fireRate: 2.08,
    cooldown: 0.48,
    damage: 118,
    chargeTimeSec: 0.8,
    pierce: 8,
    color: '#dc2626',
    accentColor: '#d92638',
    tagline: 'Carga rayo hemático perforante · 24 Maná',
    gashaponPool: true,
    forgeAttachment: 'Lente de Azufre',
  },
  {
    id: 'prism_matrix',
    keyHint: '20',
    label: 'Matriz Prismática',
    name: 'Matriz Prismática',
    shortLabel: 'Prisma',
    shortDesc: 'Láser continuo de refracción que divide haces secundarios al impactar.',
    rarity: 'rare',
    mechanic: 'beam',
    commitmentClass: 'rapid',
    tags: ['split', 'bounce'],
    manaCost: 5,
    manaRefund: 2,
    fireRate: 11.1,
    cooldown: 0.09,
    damage: 14,
    color: '#38bdf8',
    accentColor: '#38bdf8',
    tagline: 'Haz continuo refractivo · 5 Maná/tick',
    gashaponPool: true,
    forgeAttachment: 'Cristal Dicróico',
  },
  {
    id: 'hive_launcher',
    keyHint: '21',
    label: 'Colmena de Escoria',
    name: 'Colmena de Escoria',
    shortLabel: 'Colmena',
    shortDesc: 'Lanza tríos de drones óseos teledirigidos con toxina corrosiva.',
    rarity: 'uncommon',
    mechanic: 'summon',
    commitmentClass: 'rapid',
    tags: ['poison', 'split'],
    manaCost: 22,
    manaRefund: 8,
    fireRate: 1.72,
    cooldown: 0.58,
    damage: 24,
    pellets: 3,
    spread: 0.45,
    projectileSpeed: 640,
    color: '#a3e635',
    accentColor: '#2ea893',
    tagline: '3 drones buscadores tóxicos · 22 Maná',
    gashaponPool: true,
    forgeAttachment: 'Panal Biómico',
  },
  {
    id: 'clockwork_bomb',
    keyHint: '22',
    label: 'Mina de Latón',
    name: 'Mina de Latón',
    shortLabel: 'Latón',
    shortDesc: 'Proyectil parabólico steampunk que estalla en metralla radial sobre coberturas.',
    rarity: 'rare',
    mechanic: 'lob',
    commitmentClass: 'heavy',
    tags: ['explosive', 'split'],
    manaCost: 24,
    manaRefund: 12,
    fireRate: 1.35,
    cooldown: 0.74,
    damage: 102,
    projectileSpeed: 460,
    splashRadius: 118,
    color: '#c9973e',
    accentColor: '#c9973e',
    tagline: 'Mortero de latón + 4 esquirlas · 24 Maná',
    gashaponPool: true,
    forgeAttachment: 'Espoleta de Cuerda',
  },
  {
    id: 'void_harvester',
    keyHint: '23',
    label: 'Segador del Vacío',
    name: 'Segador del Vacío',
    shortLabel: 'Segador',
    shortDesc: 'Doble disco gravitatorio que orbita de vuelta atrayendo enemigos y drenando maná.',
    rarity: 'epic',
    mechanic: 'boomerang',
    commitmentClass: 'precision',
    tags: ['orbit', 'vampiric'],
    manaCost: 20,
    manaRefund: 14,
    fireRate: 1.85,
    cooldown: 0.54,
    damage: 48,
    pellets: 2,
    projectileSpeed: 700,
    pierce: 4,
    bounces: 2,
    pullRadius: 115,
    color: '#c084fc',
    accentColor: '#c9973e',
    tagline: 'Bumerán gravitatorio de retorno · 20 Maná',
    gashaponPool: true,
    forgeAttachment: 'Núcleo de Singularidad',
  },
  {
    id: 'gauss_repeater',
    keyHint: '24',
    label: 'Repetidor Gauss',
    name: 'Repetidor Gauss',
    shortLabel: 'Gauss',
    shortDesc: 'Subfusil electromagnético de altísima cadencia con flechettes perforantes.',
    rarity: 'uncommon',
    mechanic: 'standard',
    commitmentClass: 'rapid',
    tags: ['crit', 'chain'],
    manaCost: 6,
    manaRefund: 5,
    fireRate: 7.69,
    cooldown: 0.13,
    damage: 18,
    projectileSpeed: 1280,
    pierce: 1,
    color: '#06b6d4',
    accentColor: '#2ea893',
    tagline: 'Ráfaga supersónica perforante · 6 Maná',
    gashaponPool: true,
    forgeAttachment: 'Riel Compacto',
  },
  {
    id: 'sacrificial_chalice',
    keyHint: '25',
    label: 'Cáliz del Pacto',
    name: 'Cáliz del Pacto',
    shortLabel: 'Cáliz',
    shortDesc: 'Escopeta ritual de 0 MP que dispara abanico explosivo de sangre a coste de riesgo vital.',
    rarity: 'cursed',
    mechanic: 'blood',
    commitmentClass: 'heavy',
    tags: ['vampiric', 'explosive'],
    manaCost: 0,
    manaRefund: 12,
    fireRate: 2.27,
    cooldown: 0.44,
    damage: 34,
    pellets: 3,
    spread: 0.42,
    projectileSpeed: 780,
    color: '#e11d48',
    accentColor: '#d92638',
    tagline: '0 Maná · 3 proyectiles de pacto · Riesgo HP',
    gashaponPool: true,
    forgeAttachment: 'Relicario Carmesí',
  },
];

export type WeaponDropSource = 'pedestal' | 'gashapon' | 'boss' | 'obelisk';

export function selectWeightedWeaponFromCatalog(
  catalog: readonly WeaponMeta[],
  rng: { next(): number },
  stageNumber: number,
  excludedWeapons: readonly WeaponId[],
  source: WeaponDropSource = 'pedestal',
): WeaponId {
  const excluded = new Set<WeaponId>(excludedWeapons);
  const filtered = catalog.filter((w) => !excluded.has(w.id));
  const pool = filtered.length > 0 ? filtered : catalog;
  const stageIdx = Math.max(0, Math.min(4, Math.floor(stageNumber) - 1));

  let totalWeight = 0;
  const weights: number[] = [];
  for (let i = 0; i < pool.length; i++) {
    const w = pool[i];
    let weight = WEAPON_RARITY_META[w.rarity].stageWeights[stageIdx];
    if (source === 'gashapon') {
      if (w.gashaponPool) weight *= 2.4;
      if (w.rarity === 'cursed') weight *= 1.5;
    } else if (source === 'boss' || source === 'obelisk') {
      if (w.rarity === 'rare') weight *= 1.45;
      if (w.rarity === 'epic' || w.rarity === 'cursed') weight *= 1.85;
      if (w.rarity === 'common') weight *= 0.35;
    }
    weights.push(weight);
    totalWeight += weight;
  }

  let roll = rng.next() * totalWeight;
  for (let i = 0; i < pool.length; i++) {
    roll -= weights[i];
    if (roll <= 0) return pool[i].id;
  }
  return pool[pool.length - 1].id;
}
