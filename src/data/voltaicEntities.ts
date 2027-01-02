/**
 * Region 2 ("El Sagrario Voltaico") High-Verb Archetypes & Act 2 Dynamic Boss Catalog:
 * - `arc_weaver` (Tejedor de Arco): drops 2 electric anchors (T1 tether) snapping into a T2 whip after 0.8s.
 * - `chrono_bulwark` (Baluarte Crono): channels T3 (1.3s) stasis dome (130px) slowing shots to 35% before T2 volley.
 * - `aether_sovereign` (La Soberana del Éter): Act 2 3-phase dynamic boss (65%/30%) interlocking with IntGrid 6/7.
 * Pure static data (zero DOM, zero simulation imports).
 */
import type { NewEnemyArchetypeDef } from './enemyArchetypesNew';
import type { ArenaBossDef } from './arenaBosses';
import { FEEL } from './feel';

export type VoltaicArchetypeId = 'arc_weaver' | 'chrono_bulwark';

export const VOLTAIC_ENEMY_ARCHETYPES: readonly NewEnemyArchetypeDef[] = [
  {
    id: 'arc_weaver',
    name: 'Tejedor de Arco',
    tacticalRoleLabel: 'Anclas Eléctricas · Látigo T2',
    radius: 18,
    baseHp: 138,
    baseSpeed: 158,
    scoreValue: 255,
    color: '#0ea5e9',
    accentColor: '#38bdf8',
    primaryTelegraphTier: 'T2',
    threatCost: 2.3,
    roomCap: 2,
    codexSummary: 'Despliega 2 anclas eléctricas (vínculo T1) que chasquean en un látigo T2 tras 0.8s.',
    codexThreat: 'Vínculo eléctrico T1 → Látigo voltaico T2 (2 HP) tras 0.8s',
    codexCounterplay: 'Destruye 1 ancla (1 golpe) o haz Parry al látigo T2 para revertir la descarga (1.8s aturdimiento) y energizar rieles.',
    associatedMaterials: 'Filamento Voltaico y Bobina de Arco',
  },
  {
    id: 'chrono_bulwark',
    name: 'Baluarte Crono',
    tacticalRoleLabel: 'Cúpula de Estasis · Canal T3',
    radius: 21,
    baseHp: 168,
    baseSpeed: 126,
    scoreValue: 265,
    color: '#6366f1',
    accentColor: '#c084fc',
    primaryTelegraphTier: 'T3',
    threatCost: 2.4,
    roomCap: 2,
    codexSummary: 'Canaliza T3 (1.3s) una cúpula de estasis (130px) que frena disparos al 35% y los devuelve en salva T2.',
    codexThreat: 'Canal T3 (1.3s) de Cúpula de Estasis (130px) → salva devuelta T2',
    codexCounterplay: 'Entra con Dash e interrumpe T3 (+12 MP, 1,5 s menos de espera en [Q] y [C]) o detona riel/explosión para reflejar la salva contra enemigos.',
    associatedMaterials: 'Cronocristal y Condensador de Estasis',
  },
] as const;

export const VOLTAIC_ARCHETYPE_PARAMS = {
  arcWeaver: {
    anchorCount: 2,
    anchorHp: 1,
    anchorRadiusPx: 14,
    tetherSnapSec: 0.8,
    tetherHalfSpanPx: 115,
    whipHitWidthPx: 26,
    counterStunSec: 1.8,
    counterSelfDamage: 38,
    cooldownSec: 2.5,
  },
  chronoBulwark: {
    t3ChannelSec: 1.3,
    domeRadiusPx: 130,
    projectileSlowMult: 0.35,
    interruptManaRefund: 12,
    interruptCdTrimSec: 1.5,
    reflectedVolleyDamage: 46,
    minVolleyBolts: 3,
    maxStoredBolts: 8,
    cooldownSec: 3.1,
  },
} as const;

export const AETHER_SOVEREIGN_PARAMS = {
  laneCount: 4,
  activeLanesP1: 2,
  t1SweepWindupSec: 0.42,
  t2SweepWindupSec: 0.72,
  phaseGateToggleIntervalSec: 4.5,
  p1RailFractureSec: 3.5,
  phaseNodeCount: 2,
  phaseNodeHp: 95,
  phaseNodeRadiusPx: 22,
  t3SingularityDurationSec: 1.5,
  t3ShortCircuitHpRatio: 0.1,
  t3ExposeSec: 3.0,
  t3ExposeMult: 1.4,
  p3PullCooldownSec: 5.0,
  p3PullDurationSec: 1.1,
  p3PullRadiusPx: 300,
  p3PullSpeedPx: 185,
  p3FanLanceWindupSec: 0.72,
  p3DeathEchoSec: 0.9,
  p3ParryHitstopMs: Math.round(FEEL.hitstop.perfectParry * 1000),
  p3ParryStaggerSec: 2.8,
  p3ParryPartyMana: 25,
} as const;

export const AETHER_SOVEREIGN_BOSS_DEF: ArenaBossDef = {
  id: 'aether_sovereign',
  name: 'LA SOBERANA DEL ÉTER',
  title: 'Jefa de Región · Sagrario Voltaico',
  pool: 'voltaic_act2_world_boss',
  biomeId: 'void',
  biomeIndex: 3,
  accentColor: '#38bdf8',
  sigilColor: '#c084fc',
  baseHp: 960,
  baseSpeed: 154,
  radius: 42,
  phaseThresholds: [0.65, 0.30],
  defeatHitstopMs: Math.round(FEEL.hitstop.killBoss * 1000),
  smuggledPair: ['status_conduit', 'ricochet_artillery'],
  sourceFactionId: 'sigil_conclave',
  t3ChannelName: 'Pulso de Singularidad',
  t3ChannelDurationSec: 1.5,
  phaseTaunts: {
    intro: 'No duele. Anótelo.',
    phase2: 'Están a salvo. Les pregunto cada día.',
    phase3: 'Siéntese. El otro lado del banco está libre.',
  },
  codexSummary: 'Energiza carriles voltaicos y puertas de fase en F1, despliega un Baluarte Crono + 2 Nodos de Fase con Pulso de Singularidad (T3) en F2, y desata atracción + lanzas T2 + Eco de Muerte en F3.',
  codexCounterplay: 'Electrifica carriles o haz Parry en F1 para Fractura; interrumpe T3 o rompe ambos Nodos en F2 (10% HP + Expuesta +40% 3.0s); haz Parry en F3 para +25 MP grupal y descarga aliada de rieles.',
};
