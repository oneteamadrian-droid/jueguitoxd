/**
 * Catalog of the 6 High-Verb Enemy Archetypes (lean HP tuned to stage baseline, zero HP sponges):
 * - aegis_lancer (Baluarte): 140° frontal shield + T2 charge (parry shatters shield 3.0s + Fracture).
 * - rift_siphon (Canalizador): backline T3 1.4s channel tethering <=2 allies (haste + DR; interrupt stuns group 1.2s + 12 MP).
 * - cinder_mortar (Artillero): low HP, predictive parabolic T2 shells leaving 3.5s burning embers (parryable back at enemies).
 * - phase_stalker (Cazador): phases out 0.55s leaving floor trail, reappears behind target with T1->T2 combo (parrying 2nd exposes +50% dmg 2.0s + Dash reset).
 * - null_sentinel (Supresor): expanding dash-throughable rings (0 HP dmg, drains MP + adds +25% trigger heat).
 * - volatile_husk (Disruptor): rushes player; proximity/death primes 0.75s T2 blast with real friendly fire (damages enemies, shatters shields, interrupts channels).
 * Pure static data (zero DOM, zero simulation imports).
 */
import type { NewEnemyArchetypeId, TelegraphTier } from '../core/enemyVerbTypes';
import { ODD_ENEMY_ARCHETYPES } from './oddEntities';
import { RESONANTE_ENEMY_ARCHETYPES } from './resonanteEntities';
import { VOLTAIC_ENEMY_ARCHETYPES } from './voltaicEntities';

export interface NewEnemyArchetypeDef {
  readonly id: NewEnemyArchetypeId;
  readonly name: string;
  readonly tacticalRoleLabel: string;
  readonly radius: number;
  /** Lean HP calibrated to Stage 1 baseline (~95-175 HP, comparable to swarmer/sniper/lancer — zero sponges). */
  readonly baseHp: number;
  readonly baseSpeed: number;
  readonly scoreValue: number;
  readonly color: string;
  readonly accentColor: string;
  readonly primaryTelegraphTier: TelegraphTier;
  readonly threatCost: number;
  readonly roomCap: number;
  readonly codexSummary: string;
  readonly codexThreat: string;
  readonly codexCounterplay: string;
  readonly associatedMaterials: string;
}

export const NEW_ENEMY_ARCHETYPES: readonly NewEnemyArchetypeDef[] = [
  {
    id: 'aegis_lancer',
    name: 'Baluarte',
    tacticalRoleLabel: 'Escudo Direccional · Carga T2',
    radius: 21,
    baseHp: 174,
    baseSpeed: 162,
    scoreValue: 235,
    color: '#0284c7',
    accentColor: '#fbbf24',
    primaryTelegraphTier: 'T2',
    threatCost: 2.2,
    roomCap: 2,
    codexSummary: 'Escudo frontal de 140° que bloquea disparos con eco metálico; prepara cargas lineales T2.',
    codexThreat: 'Escudo frontal 140° + Carga lineal T2 (2 HP, rompe-cúpula)',
    codexCounterplay: 'Flanquea con Dash o haz Parry a su carga para quebrar el escudo 3.0s y aplicar Fractura.',
    associatedMaterials: 'Escoria de Acero y Núcleo Cinético',
  },
  {
    id: 'rift_siphon',
    name: 'Canalizador',
    tacticalRoleLabel: 'Soporte Retaguardia · Canal T3',
    radius: 18,
    baseHp: 132,
    baseSpeed: 148,
    scoreValue: 245,
    color: '#06b6d4',
    accentColor: '#a855f7',
    primaryTelegraphTier: 'T3',
    threatCost: 2.3,
    roomCap: 2,
    codexSummary: 'Se mantiene en retaguardia y canaliza T3 (1.4s) vinculando hasta 2 aliados con prisa y mitigación.',
    codexThreat: 'Canal T3 de 1.4s: otorga prisa y -30% daño recibido a 2 aliados',
    codexCounterplay: 'Interrumpe con golpe pesado, remate melee o Fractura: corta enlaces, aturde al grupo 1.2s y devuelve +12 MP.',
    associatedMaterials: 'Esencia de Grieta y Cristal Resonante',
  },
  {
    id: 'cinder_mortar',
    name: 'Artillero',
    tacticalRoleLabel: 'Artillería Predictiva · Proyectil T2',
    radius: 19,
    baseHp: 108,
    baseSpeed: 112,
    scoreValue: 225,
    color: '#ea580c',
    accentColor: '#fde047',
    primaryTelegraphTier: 'T2',
    threatCost: 2.1,
    roomCap: 2,
    codexSummary: 'Artillero ligero que lanza proyectiles parabólicos T2 que dejan brasas ardientes 3.5s en pasillos.',
    codexThreat: 'Obús parabólico T2 (2 HP) + zona de brasas ardientes 3.5s',
    codexCounterplay: 'Haz Parry al obús para devolverlo contra enemigos con impacto completo.',
    associatedMaterials: 'Ceniza Alquímica y Escoria Térmica',
  },
  {
    id: 'phase_stalker',
    name: 'Cazador',
    tacticalRoleLabel: 'Asesino de Fase · Combo T1→T2',
    radius: 17,
    baseHp: 124,
    baseSpeed: 238,
    scoreValue: 240,
    color: '#e11d48',
    accentColor: '#38bdf8',
    primaryTelegraphTier: 'T2',
    threatCost: 2.2,
    roomCap: 2,
    codexSummary: 'Se desvanece 0.55s dejando un rastro legible en el suelo y reaparece tras su objetivo con combo T1→T2.',
    codexThreat: 'Desfase 0.55s a tu espalda + Combo melee T1 (1 HP) → T2 (2 HP)',
    codexCounterplay: 'Haz Parry al 2.º tajo (T2) para exponerlo (+50% daño recibido 2.0s) y reiniciar tu Dash.',
    associatedMaterials: 'Fragmento de Fase y Filo Sombrío',
  },
  {
    id: 'null_sentinel',
    name: 'Supresor',
    tacticalRoleLabel: 'Presión de Recursos · Anillos Nulos',
    radius: 20,
    baseHp: 146,
    baseSpeed: 132,
    scoreValue: 230,
    color: '#6366f1',
    accentColor: '#22d3ee',
    primaryTelegraphTier: 'T1',
    threatCost: 2.0,
    roomCap: 2,
    codexSummary: 'Emite anillos expansivos de 0 daño HP que drenan Maná y añaden +25% calor de disparo al contacto.',
    codexThreat: 'Anillo expansivo (0 HP): drena Maná y suma +25% calor térmico',
    codexCounterplay: 'Atraviesa el anillo con Dash (inmune) y derríbalo antes de que ahogue tu build.',
    associatedMaterials: 'Condensador Nulo y Esencia Arcana',
  },
  {
    id: 'volatile_husk',
    name: 'Disruptor',
    tacticalRoleLabel: 'Carga Volátil · Fuego Amigo T2',
    radius: 17,
    baseHp: 98,
    baseSpeed: 246,
    scoreValue: 210,
    color: '#f97316',
    accentColor: '#ef4444',
    primaryTelegraphTier: 'T2',
    threatCost: 1.8,
    roomCap: 3,
    codexSummary: 'Corre hacia el jugador; al acercarse o morir activa una explosión T2 (0.75s) con fuego amigo real.',
    codexThreat: 'Explosión T2 de 0.75s (2 HP) con fuego amigo real',
    codexCounterplay: 'Kitea y detónalo dentro de escuadras enemigas para dañarlas, romper escudos e interrumpir canales.',
    associatedMaterials: 'Núcleo Inestable y Polvo Volátil',
  },
] as const;

export const NEW_ENEMY_ARCHETYPE_MAP: Readonly<Record<NewEnemyArchetypeId, NewEnemyArchetypeDef>> = {
  aegis_lancer: NEW_ENEMY_ARCHETYPES[0],
  rift_siphon: NEW_ENEMY_ARCHETYPES[1],
  cinder_mortar: NEW_ENEMY_ARCHETYPES[2],
  phase_stalker: NEW_ENEMY_ARCHETYPES[3],
  null_sentinel: NEW_ENEMY_ARCHETYPES[4],
  volatile_husk: NEW_ENEMY_ARCHETYPES[5],
  arc_weaver: VOLTAIC_ENEMY_ARCHETYPES[0],
  chrono_bulwark: VOLTAIC_ENEMY_ARCHETYPES[1],
  resonante_repetidor: RESONANTE_ENEMY_ARCHETYPES[0],
  resonante_portavoz: RESONANTE_ENEMY_ARCHETYPES[1],
  camillero: ODD_ENEMY_ARCHETYPES[0],
  vertido: ODD_ENEMY_ARCHETYPES[1],
  zurdo: ODD_ENEMY_ARCHETYPES[2],
  quieto: ODD_ENEMY_ARCHETYPES[3],
  comensal: ODD_ENEMY_ARCHETYPES[4],
};

export const NEW_ARCHETYPE_PARAMS = {
  aegisLancer: {
    shieldHalfAngleRad: (70 * Math.PI) / 180, // 140° full frontal cone
    chargeWindupSec: 0.78, // T2 [0.65..0.90]
    chargeDurationSec: 0.44,
    chargeSpeedMult: 3.15,
    shieldBrokenSec: 3.0,
    parryFractureSec: 3.0,
    parryStunSec: 0.75,
    turnRateRadPerSec: 1.9,
  },
  riftSiphon: {
    channelDurationSec: 1.4, // T3 [1.10..1.60]
    maxTethers: 2,
    tetherRangePx: 380,
    allyHasteSpeedMult: 1.25,
    allyHasteCadenceMult: 0.78,
    allyDamageReduction: 0.3,
    interruptStunCasterSec: 1.5,
    interruptStunAlliesSec: 1.2,
    interruptManaRefund: 12,
  },
  cinderMortar: {
    windupSec: 0.76, // T2 [0.65..0.90]
    shellRadius: 72,
    emberDurationSec: 3.5,
    emberDps: 14,
    reflectedShellDamage: 96,
    reflectedSplashRadius: 84,
    parryLandingWindowSec: 0.28,
  },
  phaseStalker: {
    phaseDurationSec: 0.55,
    reappearOffsetPx: 68,
    slash1WindupSec: 0.42, // T1 [0.38..0.50]
    slash2WindupSec: 0.72, // T2 [0.65..0.90]
    slashRangePx: 108,
    slashArcHalfRad: 1.12,
    exposedDurationSec: 2.0,
    exposedDamageMult: 1.5, // +50% damage taken
  },
  nullSentinel: {
    windupSec: 0.45, // T1 [0.38..0.50]
    ringMaxRadiusPx: 250,
    ringSpeedPxPerSec: 235,
    ringThicknessPx: 22,
    manaDrain: 24,
    heatAdd: 0.25, // +25% trigger heat
    cooldownSec: 2.6,
  },
  volatileHusk: {
    proximityTriggerPx: 78,
    blastWindupSec: 0.75, // T2 [0.65..0.90]
    blastRadiusPx: 132,
    friendlyFireDamage: 92,
    shieldBreakSec: 3.0,
  },
} as const;

export function isNewVerbArchetype(archetype: string): archetype is NewEnemyArchetypeId {
  return archetype in NEW_ENEMY_ARCHETYPE_MAP;
}
