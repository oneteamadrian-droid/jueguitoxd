/**
 * Weapon Family Masteries (6 families covering all 32 weapons),
 * 7 Emergent Build Specializations (non-rigid, attribute + gear driven),
 * and 6 Active Skill [C] (Pulso de Ruptura) functional variants.
 * Pure static data (zero DOM or simulation side effects).
 */
import type { WeaponId } from '../core/types';
import type { RpgAbilityModId, RpgAttributeId, WeaponFamilyId } from './rpgCore';
import type { RelicTag } from './relics';

export interface WeaponFamilyMeta {
  readonly id: WeaponFamilyId;
  readonly name: string;
  readonly glyph: string;
  readonly accentColor: string;
  readonly primaryAttr: RpgAttributeId;
  readonly secondaryAttr: RpgAttributeId;
  readonly rankPerks: Readonly<Record<1 | 3 | 5, string>>;
}

export interface EmergentSpecializationDef {
  readonly id:
    | 'berserker'
    | 'sigil_archon'
    | 'abyss_predator'
    | 'critical_executioner'
    | 'elementalist'
    | 'tactical_summoner'
    | 'iron_survivor';
  readonly name: string;
  readonly glyph: string;
  readonly accentColor: string;
  readonly primaryAttr: RpgAttributeId;
  readonly minPrimaryAttr: number;
  readonly preferredTags: readonly RelicTag[];
  readonly preferredFamilies: readonly WeaponFamilyId[];
  readonly mechanicSummary: string;
  readonly tradeoffSummary: string;
}

export interface AbilityModDef {
  readonly id: RpgAbilityModId;
  readonly name: string;
  readonly glyph: string;
  readonly accentColor: string;
  readonly unlockAttr?: { readonly attr: RpgAttributeId; readonly min: number };
  readonly unlockFamily?: { readonly family: WeaponFamilyId; readonly minRank: number };
  readonly summary: string;
  readonly tradeoff: string;
  readonly radiusMult: number;
  readonly cooldownMult: number;
  readonly hyperReflexSec: number;
}

export const WEAPON_FAMILY_META: Readonly<Record<WeaponFamilyId, WeaponFamilyMeta>> = {
  ballistic: {
    id: 'ballistic',
    name: 'Balística Táctica',
    glyph: '⌖',
    accentColor: '#38bdf8',
    primaryAttr: 'dexterity',
    secondaryAttr: 'luck',
    rankPerks: {
      1: '+4% prob. crítica y +5% velocidad de proyectil',
      3: '+1 perforación base en armas balísticas',
      5: 'Los críticos balísticos devuelven +4 MP',
    },
  },
  heavy_ordnance: {
    id: 'heavy_ordnance',
    name: 'Artillería Pesada',
    glyph: '✹',
    accentColor: '#f97316',
    primaryAttr: 'strength',
    secondaryAttr: 'vigor',
    rankPerks: {
      1: '+10% radio de explosión y salpicadura',
      3: '+12% empuje explosivo y +8% daño de área',
      5: 'Reduce a 0 el auto-daño explosivo a distancia media',
    },
  },
  arcane_beam: {
    id: 'arcane_beam',
    name: 'Arcanismo y Haces',
    glyph: '❖',
    accentColor: '#c084fc',
    primaryAttr: 'intellect',
    secondaryAttr: 'dexterity',
    rankPerks: {
      1: '+10% reg. maná y duración elemental',
      3: '+1 salto de cadena eléctrica en armas arcanas',
      5: '+22% potencia en reacciones elementales',
    },
  },
  blade_melee: {
    id: 'blade_melee',
    name: 'Acero y Filo',
    glyph: '⚔',
    accentColor: '#d92638',
    primaryAttr: 'strength',
    secondaryAttr: 'vigor',
    rankPerks: {
      1: '+10% alcance de tajo y +4 MP por desvío (parry)',
      3: 'El 3.er golpe de combo libera onda de choque extra',
      5: 'Desviar balas proyecta contra-pulso dañino cercano',
    },
  },
  kinetic_thrown: {
    id: 'kinetic_thrown',
    name: 'Cinética y Retorno',
    glyph: '◎',
    accentColor: '#eab308',
    primaryAttr: 'dexterity',
    secondaryAttr: 'strength',
    rankPerks: {
      1: '+1 rebote adicional en sierras, arcos y bumeranes',
      3: '+12% daño tras rebote o retorno',
      5: '+12% crítico con armas cinéticas',
    },
  },
  summon_pact: {
    id: 'summon_pact',
    name: 'Invocación y Pacto',
    glyph: '◈',
    accentColor: '#2ea893',
    primaryAttr: 'intellect',
    secondaryAttr: 'luck',
    rankPerks: {
      1: '+18% duración de torretas y drones',
      3: 'Bajas con invocación/sangre restauran +6 MP',
      5: 'Las torretas heredan +1 cadena/rebote adicional',
    },
  },
};

export const WEAPON_FAMILY_MAP: Readonly<Record<WeaponId, WeaponFamilyId>> = {
  flick: 'ballistic',
  shotgun: 'ballistic',
  sniper: 'ballistic',
  gauss_repeater: 'ballistic',
  railgun: 'ballistic',

  rocket: 'heavy_ordnance',
  stinger: 'heavy_ordnance',
  flamethrower: 'heavy_ordnance',
  acid_lobber: 'heavy_ordnance',
  clockwork_bomb: 'heavy_ordnance',

  plasma: 'arcane_beam',
  tesla_staff: 'arcane_beam',
  beam_laser: 'arcane_beam',
  prism_matrix: 'arcane_beam',
  singularity: 'arcane_beam',
  brimstone_eye: 'arcane_beam',

  reaper_scythe: 'blade_melee',
  rust_cleaver: 'blade_melee',
  voltaic_katana: 'blade_melee',
  furnace_hammer: 'blade_melee',
  cryo_halberd: 'blade_melee',
  plague_claws: 'blade_melee',
  astral_lance: 'blade_melee',
  abyssal_whip: 'blade_melee',

  sawblade: 'kinetic_thrown',
  cryo_bow: 'kinetic_thrown',
  chakram: 'kinetic_thrown',
  void_harvester: 'kinetic_thrown',

  turret_pod: 'summon_pact',
  hive_launcher: 'summon_pact',
  blood_siphon: 'summon_pact',
  sacrificial_chalice: 'summon_pact',
};

export const EMERGENT_SPECIALIZATIONS: readonly EmergentSpecializationDef[] = [
  {
    id: 'berserker',
    name: 'Berserker',
    glyph: '▲',
    accentColor: '#d92638',
    primaryAttr: 'strength',
    minPrimaryAttr: 3,
    preferredTags: ['vampiric', 'explosive', 'dash'],
    preferredFamilies: ['blade_melee', 'heavy_ordnance'],
    mechanicSummary: 'Bajo 50% HP gana +22% daño y +12% velocidad de combate.',
    tradeoffSummary: 'Ventana de invulnerabilidad -0.10s mientras arde en furia.',
  },
  {
    id: 'sigil_archon',
    name: 'Arconte Sigilista',
    glyph: '❖',
    accentColor: '#a855f7',
    primaryAttr: 'intellect',
    minPrimaryAttr: 3,
    preferredTags: ['chain', 'orbit', 'frost'],
    preferredFamilies: ['arcane_beam'],
    mechanicSummary: '+18% potencia elemental y -14% CD del Pulso [C].',
    tradeoffSummary: '-8% empuje físico cuerpo a cuerpo.',
  },
  {
    id: 'abyss_predator',
    name: 'Depredador del Abismo',
    glyph: '☠',
    accentColor: '#c9973e',
    primaryAttr: 'dexterity',
    minPrimaryAttr: 3,
    preferredTags: ['dash', 'crit', 'bounce'],
    preferredFamilies: ['kinetic_thrown', 'ballistic'],
    mechanicSummary: 'Tras cada Dash obtienes +24% crítico durante 1.2s y +12% vel. dash.',
    tradeoffSummary: '+5% coste de maná en disparos estándar.',
  },
  {
    id: 'critical_executioner',
    name: 'Ejecutor Crítico',
    glyph: '⌖',
    accentColor: '#fde047',
    primaryAttr: 'dexterity',
    minPrimaryAttr: 3,
    preferredTags: ['crit', 'glass'],
    preferredFamilies: ['ballistic', 'blade_melee'],
    mechanicSummary: '+1 perforación y +5 MP recuperados al asestar críticos.',
    tradeoffSummary: '-4% daño en golpes no críticos.',
  },
  {
    id: 'elementalist',
    name: 'Elementalista',
    glyph: '❄',
    accentColor: '#38bdf8',
    primaryAttr: 'intellect',
    minPrimaryAttr: 2,
    preferredTags: ['fire', 'frost', 'poison'],
    preferredFamilies: ['arcane_beam', 'heavy_ordnance'],
    mechanicSummary: 'Los críticos propagan frío/veneno y extienden reacciones elementales +20%.',
    tradeoffSummary: '-6% daño bruto sin estados activos.',
  },
  {
    id: 'tactical_summoner',
    name: 'Invocador Táctico',
    glyph: '◈',
    accentColor: '#2ea893',
    primaryAttr: 'intellect',
    minPrimaryAttr: 2,
    preferredTags: ['orbit', 'split', 'chain'],
    preferredFamilies: ['summon_pact'],
    mechanicSummary: 'Torretas e invocaciones disparan +18% más rápido y duran +25% más.',
    tradeoffSummary: '-4% cadencia directa del arma principal.',
  },
  {
    id: 'iron_survivor',
    name: 'Superviviente Férreo',
    glyph: '✚',
    accentColor: '#60a5fa',
    primaryAttr: 'vigor',
    minPrimaryAttr: 3,
    preferredTags: ['vampiric', 'orbit'],
    preferredFamilies: ['blade_melee', 'heavy_ordnance'],
    mechanicSummary: '+0.22s invulnerabilidad al recibir daño y +1 HP al limpiar sala bajo 50% HP.',
    tradeoffSummary: '-4% velocidad de desplazamiento con vida completa.',
  },
];

export const ABILITY_MOD_CATALOG: readonly AbilityModDef[] = [
  {
    id: 'pulse_standard',
    name: 'Pulso de Ruptura (Base)',
    glyph: '◎',
    accentColor: '#00f0ff',
    summary: 'Onda expansiva equilibrada: convierte balas en Oro/MP y da 2.4s Hiper-Reflejo.',
    tradeoff: 'Sin alteración especializada.',
    radiusMult: 1.0,
    cooldownMult: 1.0,
    hyperReflexSec: 2.4,
  },
  {
    id: 'pulse_wide_nova',
    name: 'Nova Sísmica',
    glyph: '✹',
    accentColor: '#f97316',
    unlockAttr: { attr: 'strength', min: 2 },
    summary: '+35% radio de impacto, +45% daño de onda y empuje masivo que rompe paredes secretas a distancia.',
    tradeoff: '+15% tiempo de recarga.',
    radiusMult: 1.35,
    cooldownMult: 1.15,
    hyperReflexSec: 2.0,
  },
  {
    id: 'pulse_chain_surge',
    name: 'Sobrecarga Sigilista',
    glyph: '⚡',
    accentColor: '#a855f7',
    unlockAttr: { attr: 'intellect', min: 2 },
    summary: 'Dispara 4 arcos voltaicos encadenados y detona reacciones elementales en enemigos afectados.',
    tradeoff: '-10% radio de conversión de balas.',
    radiusMult: 0.9,
    cooldownMult: 1.0,
    hyperReflexSec: 2.1,
  },
  {
    id: 'pulse_vampiric_siphon',
    name: 'Sifón de Sangre',
    glyph: '🩸',
    accentColor: '#d92638',
    unlockAttr: { attr: 'vigor', min: 2 },
    summary: 'Al impactar ≥3 enemigos o absorber ≥4 proyectiles restaura +1 HP.',
    tradeoff: 'Hiper-Reflejo reducido a 1.5s.',
    radiusMult: 1.05,
    cooldownMult: 1.1,
    hyperReflexSec: 1.5,
  },
  {
    id: 'pulse_frost_shatter',
    name: 'Cero Absoluto',
    glyph: '❄',
    accentColor: '#38bdf8',
    unlockAttr: { attr: 'intellect', min: 3 },
    summary: 'Congela a todos los enemigos en área por 3.0s y lanza 6 esquirlas gélidas radiales.',
    tradeoff: '-20% daño inicial de la onda.',
    radiusMult: 1.0,
    cooldownMult: 1.05,
    hyperReflexSec: 2.0,
  },
  {
    id: 'pulse_crit_overclock',
    name: 'Sobremarcha Crítica',
    glyph: '✦',
    accentColor: '#fde047',
    unlockAttr: { attr: 'dexterity', min: 2 },
    summary: '-22% enfriamiento, reinicia el Dash al instante y extiende Hiper-Reflejo a 3.4s.',
    tradeoff: 'Radio de onda reducido (-25%).',
    radiusMult: 0.75,
    cooldownMult: 0.78,
    hyperReflexSec: 3.4,
  },
];

export const ABILITY_MOD_MAP: Readonly<Record<RpgAbilityModId, AbilityModDef>> = ABILITY_MOD_CATALOG.reduce(
  (acc, mod) => {
    acc[mod.id] = mod;
    return acc;
  },
  {} as Record<RpgAbilityModId, AbilityModDef>,
);
