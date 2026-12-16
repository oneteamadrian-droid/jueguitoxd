/**
 * Static Catalog & Schema for Decision Nodes (Sacrifice Shrines, Wager Altars,
 * Mid-Run Camp Forge, and Opt-In Risk Pacts) shared by LDtk semi-open regions
 * and 5-stage expeditions.
 * Pure static data + types (zero DOM, zero Math.random).
 */
import type { RelicId } from './relics';
import type { RunFantasyId } from './runFantasies';

export type SacrificePactId = 'caliz_de_acero' | 'voto_del_duelista' | 'carga_volatil';

export type CampForgeOpId = 'templar_identidad' | 'modulador_tactico' | 'fundir_reliquia';

export type TacticalModulatorId = 'cool_compact' | 'ricochet_heavy';

export type RiskPactId = 'suelo_inestable' | 'escolta_de_elite' | 'marea_de_calor';

export type WagerRewardKind = 'fantasy_relic' | 'rune_upgrade';

export const CAMP_FORGE_MAX_OPS_PER_VISIT = 2 as const;

export const COOP_DECISION_VOTE_TIMEOUT_SEC = 6.0 as const;

export const WAGER_ALTAR_CONFIG = {
  timeLimitSec: 35,
  maxT2HitsForDouble: 0,
  bonusShardsOnDouble: 90,
  baseShardsOnClear: 45,
} as const;

export interface SacrificePactDef {
  readonly id: SacrificePactId;
  readonly name: string;
  readonly glyph: string;
  readonly accentColor: string;
  readonly benefit: string;
  readonly cost: string;
  readonly durationStages: number;
  readonly maxHpPenalty: number;
  readonly parryHealHp: number;
  readonly parryHealMp: number;
  readonly blocksOrbAndRestHeal: boolean;
  readonly thermalVentRadiusMult: number;
  readonly thermalVentFracture: boolean;
  readonly heatBuildMult: number;
  readonly bonusFantasyTier: number;
}

export const SACRIFICE_PACTS: readonly SacrificePactDef[] = [
  {
    id: 'caliz_de_acero',
    name: 'Cáliz de Acero',
    glyph: '⚗',
    accentColor: '#e11d48',
    benefit: '+1 nivel temporal a tu Fantasía principal (activa Nivel 4/6 o Catalizador).',
    cost: '-2 HP máx. durante 2 etapas/sectores.',
    durationStages: 2,
    maxHpPenalty: 2,
    parryHealHp: 0,
    parryHealMp: 0,
    blocksOrbAndRestHeal: false,
    thermalVentRadiusMult: 1,
    thermalVentFracture: false,
    heatBuildMult: 1,
    bonusFantasyTier: 1,
  },
  {
    id: 'voto_del_duelista',
    name: 'Voto del Duelista',
    glyph: '⚔',
    accentColor: '#fbbf24',
    benefit: 'Parry Perfecto cura +1 HP y +15 MP.',
    cost: 'Sin curación por orbes ni descanso durante 1 etapa/sector.',
    durationStages: 1,
    maxHpPenalty: 0,
    parryHealHp: 1,
    parryHealMp: 15,
    blocksOrbAndRestHeal: true,
    thermalVentRadiusMult: 1,
    thermalVentFracture: false,
    heatBuildMult: 1,
    bonusFantasyTier: 0,
  },
  {
    id: 'carga_volatil',
    name: 'Carga Volátil',
    glyph: '☄',
    accentColor: '#f97316',
    benefit: 'Purgas térmicas aplican Fractura y +35% de radio.',
    cost: '+20% generación de calor durante 2 etapas/sectores.',
    durationStages: 2,
    maxHpPenalty: 0,
    parryHealHp: 0,
    parryHealMp: 0,
    blocksOrbAndRestHeal: false,
    thermalVentRadiusMult: 1.35,
    thermalVentFracture: true,
    heatBuildMult: 1.2,
    bonusFantasyTier: 0,
  },
] as const;

export const SACRIFICE_PACT_MAP: Readonly<Record<SacrificePactId, SacrificePactDef>> = {
  caliz_de_acero: SACRIFICE_PACTS[0],
  voto_del_duelista: SACRIFICE_PACTS[1],
  carga_volatil: SACRIFICE_PACTS[2],
};

export interface TacticalModulatorDef {
  readonly id: TacticalModulatorId;
  readonly name: string;
  readonly upside: string;
  readonly downside: string;
  readonly heatBuildMult: number;
  readonly rangeMult: number;
  readonly extraBounce: number;
  readonly fireCooldownMult: number;
}

export const TACTICAL_MODULATORS: readonly TacticalModulatorDef[] = [
  {
    id: 'cool_compact',
    name: 'Disipador Compacto',
    upside: '-15% generación de calor',
    downside: '-10% alcance de proyectiles',
    heatBuildMult: 0.85,
    rangeMult: 0.9,
    extraBounce: 0,
    fireCooldownMult: 1.0,
  },
  {
    id: 'ricochet_heavy',
    name: 'Cañón de Rebote',
    upside: '+1 rebote en proyectiles',
    downside: '-15% cadencia de fuego',
    heatBuildMult: 1.0,
    rangeMult: 1.0,
    extraBounce: 1,
    fireCooldownMult: 1.15,
  },
] as const;

export const TACTICAL_MODULATOR_MAP: Readonly<Record<TacticalModulatorId, TacticalModulatorDef>> = {
  cool_compact: TACTICAL_MODULATORS[0],
  ricochet_heavy: TACTICAL_MODULATORS[1],
};

export interface CampForgeOpDef {
  readonly id: CampForgeOpId;
  readonly name: string;
  readonly glyph: string;
  readonly summary: string;
}

export const CAMP_FORGE_OPS: readonly CampForgeOpDef[] = [
  {
    id: 'templar_identidad',
    name: 'Templar Identidad',
    glyph: '⚒',
    summary: 'Cambia la 2.ª etiqueta de Fantasía de tu arma activa para completar Catalizadores.',
  },
  {
    id: 'modulador_tactico',
    name: 'Modulador Táctico',
    glyph: '⚙',
    summary: 'Instala 1 compensación táctica (-15% calor/-10% alcance o +1 rebote/-15% cadencia).',
  },
  {
    id: 'fundir_reliquia',
    name: 'Fundir Reliquia',
    glyph: '🔥',
    summary: 'Destruye 1 reliquia sobrante para elegir entre 3 reliquias de tu Fantasía activa.',
  },
] as const;

export interface RiskPactDef {
  readonly id: RiskPactId;
  readonly name: string;
  readonly glyph: string;
  readonly accentColor: string;
  readonly ruleEffect: string;
  readonly payoffSummary: string;
  readonly emberDurationSec: number;
  readonly extraElitesPerEncounter: number;
  readonly heatCoolMult: number;
  readonly factionRepMultiplier: number;
  readonly payoffKind: 'extra_forge' | 'targeted_relic';
}

export const RISK_PACTS: readonly RiskPactDef[] = [
  {
    id: 'suelo_inestable',
    name: 'Suelo Inestable',
    glyph: '🔥',
    accentColor: '#f97316',
    ruleEffect: 'Enemigos abatidos dejan brasas activas durante 2.0 s.',
    payoffSummary: '×2 reputación de facción + 1 uso extra de Forja al completar.',
    emberDurationSec: 2.0,
    extraElitesPerEncounter: 0,
    heatCoolMult: 1.0,
    factionRepMultiplier: 2,
    payoffKind: 'extra_forge',
  },
  {
    id: 'escolta_de_elite',
    name: 'Escolta de Élite',
    glyph: '★',
    accentColor: '#c084fc',
    ruleEffect: '+1 afijo/Élite adicional por encuentro (sin inflar HP).',
    payoffSummary: '×2 reputación de facción + nodo de Reliquia dirigida al completar.',
    emberDurationSec: 0,
    extraElitesPerEncounter: 1,
    heatCoolMult: 1.0,
    factionRepMultiplier: 2,
    payoffKind: 'targeted_relic',
  },
  {
    id: 'marea_de_calor',
    name: 'Marea de Calor',
    glyph: '♨',
    accentColor: '#ef4444',
    ruleEffect: 'Enfriamiento térmico -20% más lento durante toda la etapa/sector.',
    payoffSummary: '×2 reputación de facción + 1 uso extra de Forja al completar.',
    emberDurationSec: 0,
    extraElitesPerEncounter: 0,
    heatCoolMult: 0.8,
    factionRepMultiplier: 2,
    payoffKind: 'extra_forge',
  },
] as const;

export const RISK_PACT_MAP: Readonly<Record<RiskPactId, RiskPactDef>> = {
  suelo_inestable: RISK_PACTS[0],
  escolta_de_elite: RISK_PACTS[1],
  marea_de_calor: RISK_PACTS[2],
};

export interface WagerRewardPreview {
  readonly kind: WagerRewardKind;
  readonly title: string;
  readonly subtitle: string;
  readonly fantasyId: RunFantasyId;
  readonly relicId?: RelicId;
  readonly runeId?: string;
}

export function isSacrificePactId(value: string): value is SacrificePactId {
  return value === 'caliz_de_acero' || value === 'voto_del_duelista' || value === 'carga_volatil';
}

export function isRiskPactId(value: string): value is RiskPactId {
  return value === 'suelo_inestable' || value === 'escolta_de_elite' || value === 'marea_de_calor';
}

export function isTacticalModulatorId(value: string): value is TacticalModulatorId {
  return value === 'cool_compact' || value === 'ricochet_heavy';
}
