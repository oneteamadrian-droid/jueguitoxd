/**
 * Evolving Enemy Ecosystem, Extended Elite Affixes, Biome Adaptations,
 * Intentional Encounter Synergies, Boss Variants, and Special Encounters (Block 9).
 * Pure static data (zero DOM or runtime side effects).
 */
import type { BiomeId, EnemyArchetype } from '../core/types';

export type ExtendedEliteAffixId =
  | 'armored'
  | 'swift'
  | 'explosive'
  | 'vampiric'
  | 'elemental'
  | 'regenerative'
  | 'summoner';

export interface ExtendedEliteAffixDef {
  readonly id: ExtendedEliteAffixId;
  readonly name: string;
  readonly shortTag: string;
  readonly glyph: string;
  readonly accentColor: string;
  readonly description: string;
  readonly incompatibleWith: readonly ExtendedEliteAffixId[];
}

export interface BiomeAdaptationProfile {
  readonly biomeId: BiomeId;
  readonly title: string;
  readonly preferredArchetypes: readonly EnemyArchetype[];
  readonly preferredAffixes: readonly ExtendedEliteAffixId[];
  readonly hazardElement: 'none' | 'fire' | 'frost' | 'poison' | 'void';
  readonly hpBonusPct: number;
  readonly speedBonusPct: number;
  readonly tacticalNote: string;
}

export type EncounterSynergyId =
  | 'phalanx_artillery'
  | 'flank_pincer'
  | 'blink_crossfire'
  | 'swarm_censor'
  | 'double_elite_duel'
  | 'optional_guardian';

export interface EncounterSynergyDef {
  readonly id: EncounterSynergyId;
  readonly name: string;
  readonly isSpecial: boolean;
  readonly minRiskSkulls: 0 | 1 | 2 | 3;
  readonly coreSquad: readonly EnemyArchetype[];
  readonly fillerPool: readonly EnemyArchetype[];
  readonly eliteCount: number;
  readonly tacticalSummary: string;
  readonly rewardGoldMult: number;
  readonly guaranteeBonusRelic?: boolean;
}

export type BossVariantId = 'standard' | 'overclocked' | 'corrupted' | 'ascended';

export interface BossVariantDef {
  readonly id: BossVariantId;
  readonly titleSuffix: string;
  readonly accentColor: string;
  readonly hpMult: number;
  readonly speedMult: number;
  readonly cooldownMult: number;
  readonly phaseArenaHazard: 'none' | 'fire_ring' | 'void_mortars' | 'voltaic_cross';
  readonly rewardGoldMult: number;
  readonly rewardXpMult: number;
  readonly description: string;
}

export const EXTENDED_ELITE_AFFIX_CATALOG: readonly ExtendedEliteAffixDef[] = [
  {
    id: 'armored',
    name: 'Blindado',
    shortTag: 'BLIND',
    glyph: '⛨',
    accentColor: '#94a3b8',
    description: 'Reduce 24% el daño no crítico; los golpes críticos atraviesan su coraza.',
    incompatibleWith: ['swift'],
  },
  {
    id: 'swift',
    name: 'Veloz',
    shortTag: 'VELOZ',
    glyph: '»',
    accentColor: '#22d3ee',
    description: '+22% velocidad de desplazamiento y cadencia más ágil.',
    incompatibleWith: ['armored'],
  },
  {
    id: 'explosive',
    name: 'Explosivo',
    shortTag: 'VOLÁT',
    glyph: '✹',
    accentColor: '#f97316',
    description: 'Al morir detona un mortero telegrafiado de corto retraso.',
    incompatibleWith: ['regenerative'],
  },
  {
    id: 'vampiric',
    name: 'Vampírico',
    shortTag: 'VAMP',
    glyph: '🩸',
    accentColor: '#d92638',
    description: 'Al herir a un héroe recupera 12% de su salud máxima.',
    incompatibleWith: ['regenerative'],
  },
  {
    id: 'elemental',
    name: 'Elemental',
    shortTag: 'ELEM',
    glyph: '✦',
    accentColor: '#a855f7',
    description: 'Imbuido por el bioma: deja una zona elemental activa al caer.',
    incompatibleWith: [],
  },
  {
    id: 'regenerative',
    name: 'Regenerativo',
    shortTag: 'REGEN',
    glyph: '✚',
    accentColor: '#2ea893',
    description: 'Tras 3.5s sin recibir daño regenera 3.5% HP/s (tope 25% por encuentro).',
    incompatibleWith: ['explosive', 'vampiric'],
  },
  {
    id: 'summoner',
    name: 'Invocador',
    shortTag: 'INVOC',
    glyph: '◈',
    accentColor: '#c9973e',
    description: 'Invoca periódicamente 1 garrapata auxiliar (respeta límite de sala).',
    incompatibleWith: [],
  },
];

export const EXTENDED_ELITE_AFFIX_MAP: Readonly<Record<ExtendedEliteAffixId, ExtendedEliteAffixDef>> =
  EXTENDED_ELITE_AFFIX_CATALOG.reduce(
    (acc, item) => {
      acc[item.id] = item;
      return acc;
    },
    {} as Record<ExtendedEliteAffixId, ExtendedEliteAffixDef>,
  );

export const BIOME_ADAPTATION_PROFILES: Readonly<Record<BiomeId, BiomeAdaptationProfile>> = {
  tech: {
    biomeId: 'tech',
    title: 'Doctrina de Acero',
    preferredArchetypes: ['bulwark', 'sniper', 'lancer', 'feinter'],
    preferredAffixes: ['armored', 'swift', 'summoner'],
    hazardElement: 'none',
    hpBonusPct: 0.04,
    speedBonusPct: 0.02,
    tacticalNote: 'Escuadrones blindados con apoyo de francotiradores y lanceros.',
  },
  lava: {
    biomeId: 'lava',
    title: 'Asedio Incandescente',
    preferredArchetypes: ['mortar', 'lancer', 'bulwark', 'censor'],
    preferredAffixes: ['explosive', 'elemental', 'armored'],
    hazardElement: 'fire',
    hpBonusPct: 0.06,
    speedBonusPct: 0.03,
    tacticalNote: 'Artillería de área, élites explosivos y zonas abrasadoras.',
  },
  ice: {
    biomeId: 'ice',
    title: 'Cacería Glacial',
    preferredArchetypes: ['sniper', 'blinker', 'censor', 'zigzag'],
    preferredAffixes: ['elemental', 'regenerative', 'armored'],
    hazardElement: 'frost',
    hpBonusPct: 0.05,
    speedBonusPct: 0,
    tacticalNote: 'Control de zona gélido y emboscadas de precisión.',
  },
  toxic: {
    biomeId: 'toxic',
    title: 'Enjambre Corrosivo',
    preferredArchetypes: ['swarmer', 'mortar', 'censor', 'zigzag'],
    preferredAffixes: ['vampiric', 'summoner', 'elemental'],
    hazardElement: 'poison',
    hpBonusPct: 0.04,
    speedBonusPct: 0.05,
    tacticalNote: 'Presión numérica, veneno persistente e invocadores.',
  },
  void: {
    biomeId: 'void',
    title: 'Geometría Abisal',
    preferredArchetypes: ['blinker', 'sniper', 'lancer', 'censor'],
    preferredAffixes: ['swift', 'vampiric', 'explosive', 'summoner'],
    hazardElement: 'void',
    hpBonusPct: 0.08,
    speedBonusPct: 0.06,
    tacticalNote: 'Flanqueo de fase, alta letalidad y patrones cruzados.',
  },
};

export const ENCOUNTER_SYNERGY_CATALOG: readonly EncounterSynergyDef[] = [
  {
    id: 'phalanx_artillery',
    name: 'Falange y Artillería',
    isSpecial: false,
    minRiskSkulls: 1,
    coreSquad: ['bulwark', 'mortar', 'sniper'],
    fillerPool: ['feinter', 'bulwark', 'sniper'],
    eliteCount: 0,
    tacticalSummary: 'Juggernauts cubren a francotiradores y morteros: flanquea la retaguardia.',
    rewardGoldMult: 1.08,
  },
  {
    id: 'flank_pincer',
    name: 'Pinza de Flanqueo',
    isSpecial: false,
    minRiskSkulls: 1,
    coreSquad: ['lancer', 'zigzag', 'censor'],
    fillerPool: ['feinter', 'zigzag', 'lancer'],
    eliteCount: 0,
    tacticalSummary: 'Lanceros y sabuesos te empujan hacia zonas de ceniza.',
    rewardGoldMult: 1.1,
  },
  {
    id: 'blink_crossfire',
    name: 'Fuego Cruzado de Fase',
    isSpecial: false,
    minRiskSkulls: 1,
    coreSquad: ['blinker', 'sniper', 'feinter'],
    fillerPool: ['blinker', 'sniper', 'zigzag'],
    eliteCount: 0,
    tacticalSummary: 'Teletransportadores rompen tu cobertura mientras los tiradores apuntan.',
    rewardGoldMult: 1.12,
  },
  {
    id: 'swarm_censor',
    name: 'Oleada del Incensario',
    isSpecial: false,
    minRiskSkulls: 0,
    coreSquad: ['swarmer', 'swarmer', 'censor'],
    fillerPool: ['swarmer', 'feinter', 'mortar'],
    eliteCount: 0,
    tacticalSummary: 'Elimina al incensario antes de que el enjambre cierre el espacio.',
    rewardGoldMult: 1.06,
  },
  {
    id: 'double_elite_duel',
    name: 'Duelo de Élites Gemelos',
    isSpecial: true,
    minRiskSkulls: 2,
    coreSquad: ['lancer', 'bulwark', 'sniper'],
    fillerPool: ['feinter', 'zigzag'],
    eliteCount: 2,
    tacticalSummary: '2 Élites con afijos complementarios coordinados · Botín superior.',
    rewardGoldMult: 1.45,
  },
  {
    id: 'optional_guardian',
    name: 'Guardián del Sector',
    isSpecial: true,
    minRiskSkulls: 3,
    coreSquad: ['bulwark', 'censor', 'blinker', 'lancer'],
    fillerPool: ['sniper', 'mortar'],
    eliteCount: 2,
    tacticalSummary: 'Guardián de Alto Riesgo y escolta · Garantiza Reliquia Mayor al limpiar.',
    rewardGoldMult: 1.65,
    guaranteeBonusRelic: true,
  },
];

export const BOSS_VARIANT_MAP: Readonly<Record<BossVariantId, BossVariantDef>> = {
  standard: {
    id: 'standard',
    titleSuffix: '',
    accentColor: '#e5dfd2',
    hpMult: 1.0,
    speedMult: 1.0,
    cooldownMult: 1.0,
    phaseArenaHazard: 'none',
    rewardGoldMult: 1.0,
    rewardXpMult: 1.0,
    description: 'Encuentro canónico de 3 fases.',
  },
  overclocked: {
    id: 'overclocked',
    titleSuffix: 'SOBRECARGADO',
    accentColor: '#38bdf8',
    hpMult: 1.1,
    speedMult: 1.08,
    cooldownMult: 0.9,
    phaseArenaHazard: 'voltaic_cross',
    rewardGoldMult: 1.35,
    rewardXpMult: 1.3,
    description: 'Activado por ruta de Alto Riesgo: ventanas más rápidas y red voltaica en transición.',
  },
  corrupted: {
    id: 'corrupted',
    titleSuffix: 'CORRUPTO',
    accentColor: '#d92638',
    hpMult: 1.14,
    speedMult: 1.05,
    cooldownMult: 0.92,
    phaseArenaHazard: 'fire_ring',
    rewardGoldMult: 1.45,
    rewardXpMult: 1.4,
    description: 'Activado por maldiciones/decisiones oscuras: erupción elemental en cambios de fase.',
  },
  ascended: {
    id: 'ascended',
    titleSuffix: 'ASCENDIDO',
    accentColor: '#c9973e',
    hpMult: 1.18,
    speedMult: 1.06,
    cooldownMult: 0.88,
    phaseArenaHazard: 'void_mortars',
    rewardGoldMult: 1.55,
    rewardXpMult: 1.5,
    description: 'Etapas profundas / Bifurcación de Bioma: bombardeo perimetral en Fase II y III.',
  },
};
