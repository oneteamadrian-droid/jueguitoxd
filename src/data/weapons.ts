import type { PlayerEntity, WeaponId } from '../core/types';
import {
  capCoreWeaponDamage,
  capExoticDamageMult,
  computeDiminishingForgeMultiplier,
  PROC_AND_CADENCE_CAPS,
} from '../core/combat/combatCaps';
import { computeActiveTagSynergies, countRelicTags } from './relics';
import { MELEE_WEAPON_LIST } from './weaponCatalogMelee';
import {
  EXTRA_WEAPON_LIST,
  selectWeightedWeaponFromCatalog,
  WEAPON_MECHANIC_LABELS,
  WEAPON_RARITY_META,
  type WeaponDropSource,
  type WeaponMeta,
  type WeaponRarityMeta,
} from './weaponCatalogExtra';

export {
  WEAPON_MECHANIC_LABELS,
  WEAPON_RARITY_META,
  type WeaponDropSource,
  type WeaponMeta,
  type WeaponRarityMeta,
};

const BASE_AND_CORE_WEAPONS: readonly WeaponMeta[] = [
  {
    id: 'flick',
    keyHint: '1',
    label: 'Pulso Táctico',
    name: 'Pulso Táctico',
    shortLabel: 'Pulso',
    shortDesc: 'Carabina táctica de ráfagas medidas; sobrecalienta su coste de MP al mantener el gatillo.',
    rarity: 'common',
    mechanic: 'standard',
    tags: ['crit', 'bounce'],
    manaCost: 8,
    manaRefund: 0,
    fireRate: 4.17,
    cooldown: 0.24,
    damage: 24,
    projectileSpeed: 1080,
    color: '#38bdf8',
    accentColor: '#c7c2b6',
    tagline: 'Ráfagas medidas · 8 MP (+calor sostenido)',
    forgeAttachment: 'Estabilizador Cinético',
  },
  {
    id: 'shotgun',
    keyHint: '2',
    label: 'Escopeta de Metralla',
    name: 'Escopeta de Metralla',
    shortLabel: 'Escopeta',
    shortDesc: 'Descarga de 5 perdigones pesados ideal para combate cercano y rupturas.',
    rarity: 'common',
    mechanic: 'standard',
    tags: ['split', 'explosive'],
    manaCost: 16,
    manaRefund: 0,
    fireRate: 1.56,
    cooldown: 0.64,
    damage: 14,
    pellets: 5,
    spread: 0.34,
    projectileSpeed: 880,
    color: '#fb923c',
    accentColor: '#c7c2b6',
    tagline: '5 perdigones pesados · 16 MP + retroceso',
    forgeAttachment: 'Boca Estriada',
  },
  {
    id: 'sniper',
    keyHint: '3',
    label: 'Rifle Riel',
    name: 'Rifle Riel',
    shortLabel: 'Riel',
    shortDesc: 'Disparo instantáneo al cursor con gran impacto contra escudos de energía.',
    rarity: 'rare',
    mechanic: 'standard',
    tags: ['crit', 'glass'],
    manaCost: 22,
    manaRefund: 0,
    fireRate: 1.39,
    cooldown: 0.72,
    damage: 112,
    color: '#fbbf24',
    accentColor: '#38bdf8',
    tagline: 'Instantáneo de precisión · 22 MP',
    forgeAttachment: 'Óptica Telemétrica',
  },
  {
    id: 'plasma',
    keyHint: '4',
    label: 'Arco Voltaico',
    name: 'Arco Voltaico',
    shortLabel: 'Volta',
    shortDesc: 'Lanza orbes eléctricos que encadenan arcos y detonan Hielo/Veneno.',
    rarity: 'uncommon',
    mechanic: 'standard',
    tags: ['chain', 'orbit'],
    manaCost: 18,
    manaRefund: 0,
    fireRate: 2.5,
    cooldown: 0.4,
    damage: 46,
    chainCount: 2,
    projectileSpeed: 760,
    color: '#a855f7',
    accentColor: '#2ea893',
    tagline: 'Salta rayos en cadena · Reacciona con Hielo/Veneno',
    forgeAttachment: 'Bobina Bipolar',
  },
  {
    id: 'rocket',
    keyHint: '5',
    label: 'Lanzacohetes de Escoria',
    name: 'Lanzacohetes de Escoria',
    shortLabel: 'Cohete',
    shortDesc: 'Misil acelerado con detonación expansiva de área (cuidado con el radio propio).',
    rarity: 'rare',
    mechanic: 'standard',
    tags: ['explosive', 'fire'],
    manaCost: 28,
    manaRefund: 0,
    fireRate: 1.19,
    cooldown: 0.84,
    damage: 116,
    splashRadius: 132,
    projectileSpeed: 455,
    color: '#f43f5e',
    accentColor: '#38bdf8',
    tagline: 'Explosión área (daño propio) · 28 Maná',
    forgeAttachment: 'Ojiva Termobárica',
  },
  {
    id: 'stinger',
    keyHint: '6',
    label: 'Aguijoneador Óseo',
    name: 'Aguijoneador Óseo',
    shortLabel: 'Aguijón',
    shortDesc: 'Púas cristalinas guiadas que detonan Supercombinación al clavar 5 cargas.',
    rarity: 'rare',
    mechanic: 'standard',
    tags: ['poison', 'explosive'],
    manaCost: 11,
    manaRefund: 0,
    fireRate: 6.25,
    cooldown: 0.16,
    damage: 22,
    projectileSpeed: 920,
    color: '#e879f9',
    accentColor: '#38bdf8',
    tagline: 'Clava aguijones (5 = detonación) · Detona Hielo/Veneno',
    forgeAttachment: 'Aguja Reactiva',
  },
  {
    id: 'sawblade',
    keyHint: '7',
    label: 'Sierra de Rebote',
    name: 'Sierra de Rebote',
    shortLabel: 'Sierra',
    shortDesc: 'Discos metálicos giratorios que rebotan hasta 4 veces en muros y rebanan objetivos.',
    rarity: 'uncommon',
    mechanic: 'standard',
    tags: ['bounce', 'crit'],
    manaCost: 12,
    manaRefund: 6,
    fireRate: 2.94,
    cooldown: 0.34,
    damage: 40,
    projectileSpeed: 690,
    bounces: 4,
    pierce: 1,
    color: '#94a3b8',
    accentColor: '#2ea893',
    tagline: '4 rebotes en muros + corte perforante · 12 Maná',
    forgeAttachment: 'Dientes de Carburo',
  },
  {
    id: 'flamethrower',
    keyHint: '8',
    label: 'Lengua de Escoria',
    name: 'Lengua de Escoria',
    shortLabel: 'Llamas',
    shortDesc: 'Cono continuo de llamas cortas de alta cadencia que deja parches ígneos.',
    rarity: 'uncommon',
    mechanic: 'standard',
    tags: ['fire', 'explosive'],
    manaCost: 5,
    manaRefund: 2,
    fireRate: 9.09,
    cooldown: 0.11,
    damage: 9,
    pellets: 2,
    spread: 0.32,
    projectileSpeed: 520,
    color: '#f97316',
    accentColor: '#2ea893',
    tagline: 'Cono ígneo continuo + zonas de fuego · 5 Maná',
    forgeAttachment: 'Boquilla Presurizada',
  },
  {
    id: 'cryo_bow',
    keyHint: '9',
    label: 'Arco de Escarcha',
    name: 'Arco de Escarcha',
    shortLabel: 'Arco Hielo',
    shortDesc: 'Arma cargable: toque rápido lanza dardos; carga completa libera lanza que estalla en esquirlas.',
    rarity: 'rare',
    mechanic: 'charge',
    tags: ['frost', 'crit'],
    manaCost: 15,
    manaRefund: 12,
    fireRate: 3.57,
    cooldown: 0.28,
    damage: 52,
    chargeTimeSec: 0.72,
    projectileSpeed: 1020,
    splashRadius: 68,
    color: '#38bdf8',
    accentColor: '#38bdf8',
    tagline: 'Cargable · Lanza perforante con esquirlas gélidas · 15 Maná',
    forgeAttachment: 'Cuerda Criogénica',
  },
  {
    id: 'acid_lobber',
    keyHint: '10',
    label: 'Mortero de Plaga',
    name: 'Mortero de Plaga',
    shortLabel: 'Mortero',
    shortDesc: 'Lanza frascos parabólicos por encima de obstáculos bajos creando charcos tóxicos.',
    rarity: 'uncommon',
    mechanic: 'lob',
    tags: ['poison', 'explosive'],
    manaCost: 19,
    manaRefund: 10,
    fireRate: 1.61,
    cooldown: 0.62,
    damage: 66,
    projectileSpeed: 510,
    splashRadius: 96,
    color: '#84cc16',
    accentColor: '#2ea893',
    tagline: 'Parabólico sobre cobertura + charco tóxico · 19 Maná',
    forgeAttachment: 'Alambique Corrosivo',
  },
  {
    id: 'chakram',
    keyHint: '11',
    label: 'Bumerán Rúnico',
    name: 'Bumerán Rúnico',
    shortLabel: 'Chakram',
    shortDesc: 'Proyectil sigilista que avanza, frena girando y regresa hacia ti con daño extra.',
    rarity: 'rare',
    mechanic: 'boomerang',
    tags: ['bounce', 'orbit'],
    manaCost: 15,
    manaRefund: 9,
    fireRate: 2.27,
    cooldown: 0.44,
    damage: 62,
    projectileSpeed: 740,
    pierce: 3,
    bounces: 2,
    color: '#eab308',
    accentColor: '#38bdf8',
    tagline: 'Regresa al portador (+35% daño vuelta) · 15 Maná',
    forgeAttachment: 'Aro Sigilista',
  },
  {
    id: 'tesla_staff',
    keyHint: '12',
    label: 'Báculo Voltaico',
    name: 'Báculo Voltaico',
    shortLabel: 'Báculo',
    shortDesc: 'Descargas eléctricas que encadenan arcos entre 3 enemigos cercanos y reaccionan con reliquias.',
    rarity: 'rare',
    mechanic: 'standard',
    tags: ['chain', 'orbit'],
    manaCost: 20,
    manaRefund: 12,
    fireRate: 2.38,
    cooldown: 0.42,
    damage: 62,
    chainCount: 3,
    projectileSpeed: 820,
    color: '#22d3ee',
    accentColor: '#38bdf8',
    tagline: 'Cadena triple + sinergia Bobina Voltaica · 20 Maná',
    forgeAttachment: 'Núcleo Faraday',
  },
  {
    id: 'beam_laser',
    keyHint: '13',
    label: 'Haces de Purga',
    name: 'Haces de Purga',
    shortLabel: 'Láser',
    shortDesc: 'Láser continuo mientras mantienes disparo; drena maná suave y escala daño por calor.',
    rarity: 'epic',
    mechanic: 'beam',
    tags: ['fire', 'chain'],
    manaCost: 4,
    manaRefund: 1,
    fireRate: 12.2,
    cooldown: 0.082,
    damage: 16,
    color: '#ef4444',
    accentColor: '#c9973e',
    tagline: 'Haz continuo escalable (hasta ×2.1) · 4 Maná/tick',
    forgeAttachment: 'Colimador Térmico',
  },
  {
    id: 'railgun',
    keyHint: '14',
    label: 'Cañón Riel Brutalista',
    name: 'Cañón Riel Brutalista',
    shortLabel: 'Cañón Riel',
    shortDesc: 'Carga pesada con anillo visible; al soltar perfora toda la línea con golpe seco.',
    rarity: 'epic',
    mechanic: 'charge',
    tags: ['crit', 'glass'],
    manaCost: 26,
    manaRefund: 22,
    fireRate: 2.08,
    cooldown: 0.48,
    damage: 112,
    chargeTimeSec: 0.85,
    pierce: 6,
    color: '#fde047',
    accentColor: '#c9973e',
    tagline: 'Carga pesada · Rayo perforante brutal · 26 Maná',
    forgeAttachment: 'Riel Magnético',
  },
  {
    id: 'reaper_scythe',
    keyHint: '15',
    label: 'Guadaña Espectral',
    name: 'Guadaña Espectral',
    shortLabel: 'Guadaña',
    shortDesc: 'Combo cuerpo a cuerpo de 3 golpes (izq. → der. → tajo amplio con media luna y parry).',
    rarity: 'epic',
    mechanic: 'melee_wave',
    tags: ['vampiric', 'split'],
    manaCost: 10,
    manaRefund: 14,
    fireRate: 2.78,
    cooldown: 0.36,
    damage: 66,
    isMeleeWeapon: true,
    color: '#f43f5e',
    accentColor: '#c9973e',
    tagline: 'Combo 3 tajos · Destruye balas + onda lunar · 10 Maná',
    forgeAttachment: 'Hoja Segadora',
  },
  {
    id: 'singularity',
    keyHint: '16',
    label: 'Núcleo Abisal',
    name: 'Núcleo Abisal',
    shortLabel: 'Abismo',
    shortDesc: 'Esfera lenta de gravedad que atrae enemigos cercanos mientras avanza y luego implota.',
    rarity: 'epic',
    mechanic: 'standard',
    tags: ['orbit', 'explosive'],
    manaCost: 30,
    manaRefund: 16,
    fireRate: 1.16,
    cooldown: 0.86,
    damage: 138,
    projectileSpeed: 240,
    splashRadius: 150,
    pullRadius: 175,
    color: '#a855f7',
    accentColor: '#c9973e',
    tagline: 'Vórtice gravitatorio + implosión · 30 Maná',
    forgeAttachment: 'Lente Gravitatoria',
  },
];

export const WEAPON_LIST: readonly WeaponMeta[] = [...BASE_AND_CORE_WEAPONS, ...EXTRA_WEAPON_LIST, ...MELEE_WEAPON_LIST];

export const ALL_WEAPON_IDS: readonly WeaponId[] = WEAPON_LIST.map((w) => w.id);

export const WEAPON_META_MAP: Record<WeaponId, WeaponMeta> = WEAPON_LIST.reduce(
  (acc, weapon) => {
    acc[weapon.id] = weapon;
    return acc;
  },
  {} as Record<WeaponId, WeaponMeta>,
);

export function createInitialWeaponLevels(): Record<WeaponId, number> {
  const levels = {} as Record<WeaponId, number>;
  for (let i = 0; i < WEAPON_LIST.length; i++) {
    levels[WEAPON_LIST[i].id] = 0;
  }
  return levels;
}

export function rollWeightedWeaponDrop(
  rng: { next(): number },
  stageNumber: number,
  excludedWeapons: readonly WeaponId[],
  source: WeaponDropSource = 'pedestal',
): WeaponId {
  return selectWeightedWeaponFromCatalog(WEAPON_LIST, rng, stageNumber, excludedWeapons, source);
}

/**
 * Deterministic resonance multiplier between equipped weapon tags and acquired RelicSystem tags/synergies.
 * Returns 1.0 with zero matching relics so baseline calculations remain exact.
 */
export function computeWeaponTagResonanceBonus(player: PlayerEntity, weaponId: WeaponId): number {
  const meta = WEAPON_META_MAP[weaponId];
  const counts = countRelicTags(player.relics);
  const tagHits = Math.min(6, counts[meta.tags[0]] ?? 0) + Math.min(6, counts[meta.tags[1]] ?? 0);
  if (tagHits <= 0) return 1.0;

  let synBonus = 0;
  const activeSynergies = computeActiveTagSynergies(player.relics);
  for (let i = 0; i < activeSynergies.length; i++) {
    const req = activeSynergies[i].requiredTags;
    if (req.includes(meta.tags[0]) || req.includes(meta.tags[1])) {
      synBonus = 0.08;
      break;
    }
  }
  return +(1 + Math.min(0.45, tagHits * 0.04) + synBonus).toFixed(4);
}

export function getEffectiveWeaponBaseDamage(player: PlayerEntity, weaponId: WeaponId): number {
  const meta = WEAPON_META_MAP[weaponId];
  const resonance = computeWeaponTagResonanceBonus(player, weaponId);
  let base: number;
  if (weaponId === 'flick') base = capCoreWeaponDamage(player.stats.flickDamage, meta.damage);
  else if (weaponId === 'shotgun') base = capCoreWeaponDamage(player.stats.shotgunDamage, meta.damage);
  else if (weaponId === 'sniper') base = capCoreWeaponDamage(player.stats.sniperDamage, meta.damage);
  else if (weaponId === 'plasma') base = capCoreWeaponDamage(player.stats.plasmaDamage, meta.damage);
  else if (weaponId === 'rocket') base = capCoreWeaponDamage(player.stats.rocketDamage, meta.damage);
  else if (weaponId === 'stinger') base = capCoreWeaponDamage(player.stats.stingerDamage, meta.damage);
  else {
    const lvl = player.weaponLevels[weaponId] ?? 0;
    const forgeMult = computeDiminishingForgeMultiplier(lvl, 0.22 * WEAPON_RARITY_META[meta.rarity].forgeMult);
    base = meta.damage * forgeMult * capExoticDamageMult(player.stats.exoticDamageMult ?? 1);
  }
  return Math.max(1, Math.round(base * resonance));
}

export function getEffectiveWeaponBaseCooldown(player: PlayerEntity, weaponId: WeaponId): number {
  if (weaponId === 'flick') return Math.max(PROC_AND_CADENCE_CAPS.minFireCooldownSec, player.stats.flickCooldown);
  if (weaponId === 'shotgun') return Math.max(PROC_AND_CADENCE_CAPS.minFireCooldownSec, player.stats.shotgunCooldown);
  if (weaponId === 'sniper') return Math.max(PROC_AND_CADENCE_CAPS.minFireCooldownSec, player.stats.sniperCooldown);
  if (weaponId === 'plasma') return Math.max(PROC_AND_CADENCE_CAPS.minFireCooldownSec, player.stats.plasmaCooldown);
  if (weaponId === 'rocket') return Math.max(PROC_AND_CADENCE_CAPS.minFireCooldownSec, player.stats.rocketCooldown);
  if (weaponId === 'stinger') return Math.max(PROC_AND_CADENCE_CAPS.minFireCooldownSec, player.stats.stingerCooldown);

  const meta = WEAPON_META_MAP[weaponId];
  const lvl = player.weaponLevels[weaponId] ?? 0;
  const effectiveLvl = lvl <= 3 ? lvl : 3 + (lvl - 3) * 0.45;
  const forgeCd = Math.pow(0.92, Math.min(6, effectiveLvl));
  const mult = player.stats.exoticCooldownMult ?? 1;
  return Math.max(PROC_AND_CADENCE_CAPS.minFireCooldownSec, +(meta.cooldown * forgeCd * mult).toFixed(3));
}
