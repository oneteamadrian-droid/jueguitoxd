/**
 * Unified 3-Tier Telegraph System specification & legacy attack classification:
 * - T1 (Standard 1-HP threat): threat colour, thin outline, 380-500ms wind-up, rising crisp tick SFX.
 * - T2 (Heavy / Dome-breaker 2-HP threat): same colour and shape, thicker outline, 650-900ms wind-up, low pulse
 *   + metallic lock-in SFX 150ms before impact; bypasses passive domes and maps to ObjectPool priority 3.
 * - T3 (Interruptible Channel): one cyan ring that closes on the caster, 1100-1600ms cast, rising harmonic hum
 *   SFX; interrupted by heavy hit, melee finisher, or Fracture (1.5s stun + 12 MP refund).
 * Every danger gets one mark in the world, and what is drawn is the area that hurts.
 * Pure static data + deterministic classifiers (zero DOM, zero simulation imports).
 */
import type { TelegraphShape, TelegraphTier } from '../core/enemyVerbTypes';
import type { EnemyArchetype } from '../core/types';
import { PLAYER_THREAT_HEX } from './visualPalette';

export type TelegraphSfxKind = 't1_tick' | 't2_heavy_lock' | 't3_channel_hum';

export interface TelegraphTierSpec {
  readonly tier: TelegraphTier;
  readonly label: string;
  readonly primaryColor: string;
  readonly windupMinMs: number;
  readonly windupMaxMs: number;
  readonly windupMinSec: number;
  readonly windupMaxSec: number;
  readonly damageAmount: 0 | 1 | 2;
  readonly bypassesPassiveDome: boolean;
  readonly projectileRecyclePriority: 1 | 3;
  readonly sfxKind: TelegraphSfxKind;
  readonly lockInLeadMs: number;
  readonly lockInLeadSec: number;
  readonly interruptible: boolean;
  readonly interruptStunSec: number;
  readonly interruptManaRefund: number;
  readonly counterplayHint: string;
}

export const TELEGRAPH_TIERS: Readonly<Record<TelegraphTier, TelegraphTierSpec>> = {
  T1: {
    tier: 'T1',
    label: 'Amenaza Estándar (1 HP)',
    primaryColor: PLAYER_THREAT_HEX,
    windupMinMs: 380,
    windupMaxMs: 500,
    windupMinSec: 0.38,
    windupMaxSec: 0.5,
    damageAmount: 1,
    bypassesPassiveDome: false,
    projectileRecyclePriority: 1,
    sfxKind: 't1_tick',
    lockInLeadMs: 0,
    lockInLeadSec: 0,
    interruptible: false,
    interruptStunSec: 0,
    interruptManaRefund: 0,
    counterplayHint: 'Esquiva con Dash o devuelve con Parry.',
  },
  T2: {
    tier: 'T2',
    label: 'Impacto Pesado / Rompe-Cúpula (2 HP)',
    primaryColor: PLAYER_THREAT_HEX,
    windupMinMs: 650,
    windupMaxMs: 900,
    windupMinSec: 0.65,
    windupMaxSec: 0.9,
    damageAmount: 2,
    bypassesPassiveDome: true,
    projectileRecyclePriority: 3,
    sfxKind: 't2_heavy_lock',
    lockInLeadMs: 150,
    lockInLeadSec: 0.15,
    interruptible: false,
    interruptStunSec: 0,
    interruptManaRefund: 0,
    counterplayHint: 'Exige Parry Perfecto o Dash; atraviesa cúpulas pasivas.',
  },
  T3: {
    tier: 'T3',
    label: 'Canalización Interrumpible',
    primaryColor: '#22d3ee',
    windupMinMs: 1100,
    windupMaxMs: 1600,
    windupMinSec: 1.1,
    windupMaxSec: 1.6,
    damageAmount: 0,
    bypassesPassiveDome: false,
    projectileRecyclePriority: 1,
    sfxKind: 't3_channel_hum',
    lockInLeadMs: 0,
    lockInLeadSec: 0,
    interruptible: true,
    interruptStunSec: 1.5,
    interruptManaRefund: 12,
    counterplayHint: 'Interrumpe con golpe pesado, remate melee o Fractura (+12 MP y aturdimiento 1.5s).',
  },
} as const;

export const TELEGRAPH_FAIRNESS = {
  /** Maximum simultaneous T2 impacts allowed inside any < 350ms window. */
  maxOverlappingT2Impacts: 2,
  /** Sliding overlap window (seconds) enforced by the Anti-Checkmate Fairness Scheduler. */
  t2OverlapWindowSec: 0.35,
  /** Minimum stagger step (seconds) applied when delaying a 3rd+ overlapping T2 wind-up. */
  t2StaggerStepSec: 0.36,
  /** Minimum spawn distance (px) from any active player. */
  minSpawnClearancePx: 220,
  /** Minimum single-hit damage considered a heavy interrupt source against T3 channels. */
  heavyHitInterruptDamageThreshold: 55,
} as const;

export interface LegacyAttackTelegraphDescriptor {
  readonly archetype: EnemyArchetype;
  readonly defaultTier: TelegraphTier;
  readonly heavyTier: TelegraphTier;
  readonly shape: TelegraphShape;
  readonly defaultRangePx: number;
  /**
   * Who shows the wind-up. `floor`: the area is marked. `body`: a light hit that the pose alone tells, marked only
   * when heavy. `spawned`: what it leaves behind (shell, beam, ring) carries the mark, so the caster shows none.
   */
  readonly tell: 'floor' | 'body' | 'spawned';
  /** Width of a line: the caster's own body when it charges, or the shot. */
  readonly lane?: 'body' | 'shot';
}

/**
 * Classifies every legacy enemy & boss attack onto T1/T2/T3 visual & audio descriptors
 * without rewriting legacy enemy AI loops.
 */
export const LEGACY_ATTACK_TELEGRAPH_MAP: Readonly<Record<EnemyArchetype, LegacyAttackTelegraphDescriptor>> = {
  feinter: { archetype: 'feinter', defaultTier: 'T1', heavyTier: 'T2', shape: 'line', defaultRangePx: 240, tell: 'body', lane: 'shot' },
  swarmer: { archetype: 'swarmer', defaultTier: 'T1', heavyTier: 'T1', shape: 'line', defaultRangePx: 140, tell: 'body', lane: 'body' },
  sniper: { archetype: 'sniper', defaultTier: 'T1', heavyTier: 'T2', shape: 'line', defaultRangePx: 620, tell: 'floor', lane: 'shot' },
  bulwark: { archetype: 'bulwark', defaultTier: 'T1', heavyTier: 'T2', shape: 'line', defaultRangePx: 280, tell: 'floor', lane: 'body' },
  zigzag: { archetype: 'zigzag', defaultTier: 'T1', heavyTier: 'T1', shape: 'line', defaultRangePx: 220, tell: 'body', lane: 'shot' },
  blinker: { archetype: 'blinker', defaultTier: 'T1', heavyTier: 'T2', shape: 'circle', defaultRangePx: 180, tell: 'floor' },
  mortar: { archetype: 'mortar', defaultTier: 'T1', heavyTier: 'T2', shape: 'circle', defaultRangePx: 68, tell: 'spawned' },
  censor: { archetype: 'censor', defaultTier: 'T1', heavyTier: 'T2', shape: 'cone', defaultRangePx: 220, tell: 'floor' },
  lancer: { archetype: 'lancer', defaultTier: 'T1', heavyTier: 'T2', shape: 'line', defaultRangePx: 320, tell: 'floor', lane: 'body' },
  aegis_warden: { archetype: 'aegis_warden', defaultTier: 'T1', heavyTier: 'T2', shape: 'circle', defaultRangePx: 132, tell: 'floor' },
  rift_weaver: { archetype: 'rift_weaver', defaultTier: 'T1', heavyTier: 'T2', shape: 'line', defaultRangePx: 260, tell: 'spawned' },
  harrier: { archetype: 'harrier', defaultTier: 'T1', heavyTier: 'T2', shape: 'line', defaultRangePx: 260, tell: 'body', lane: 'shot' },
  aegis_lancer: { archetype: 'aegis_lancer', defaultTier: 'T2', heavyTier: 'T2', shape: 'line', defaultRangePx: 340, tell: 'floor', lane: 'body' },
  rift_siphon: { archetype: 'rift_siphon', defaultTier: 'T3', heavyTier: 'T3', shape: 'ring', defaultRangePx: 54, tell: 'floor' },
  cinder_mortar: { archetype: 'cinder_mortar', defaultTier: 'T2', heavyTier: 'T2', shape: 'circle', defaultRangePx: 74, tell: 'spawned' },
  phase_stalker: { archetype: 'phase_stalker', defaultTier: 'T1', heavyTier: 'T2', shape: 'arc', defaultRangePx: 108, tell: 'floor' },
  null_sentinel: { archetype: 'null_sentinel', defaultTier: 'T1', heavyTier: 'T1', shape: 'ring', defaultRangePx: 240, tell: 'spawned' },
  volatile_husk: { archetype: 'volatile_husk', defaultTier: 'T2', heavyTier: 'T2', shape: 'circle', defaultRangePx: 132, tell: 'floor' },
  arc_weaver: { archetype: 'arc_weaver', defaultTier: 'T1', heavyTier: 'T2', shape: 'line', defaultRangePx: 230, tell: 'floor', lane: 'shot' },
  chrono_bulwark: { archetype: 'chrono_bulwark', defaultTier: 'T3', heavyTier: 'T3', shape: 'ring', defaultRangePx: 130, tell: 'floor' },
  resonante_repetidor: { archetype: 'resonante_repetidor', defaultTier: 'T3', heavyTier: 'T3', shape: 'circle', defaultRangePx: 125, tell: 'floor' },
  resonante_portavoz: { archetype: 'resonante_portavoz', defaultTier: 'T1', heavyTier: 'T1', shape: 'line', defaultRangePx: 190, tell: 'floor', lane: 'body' },
  camillero: { archetype: 'camillero', defaultTier: 'T1', heavyTier: 'T1', shape: 'circle', defaultRangePx: 72, tell: 'body' },
  vertido: { archetype: 'vertido', defaultTier: 'T2', heavyTier: 'T2', shape: 'circle', defaultRangePx: 96, tell: 'spawned' },
  zurdo: { archetype: 'zurdo', defaultTier: 'T1', heavyTier: 'T1', shape: 'line', defaultRangePx: 420, tell: 'body', lane: 'shot' },
  quieto: { archetype: 'quieto', defaultTier: 'T1', heavyTier: 'T2', shape: 'line', defaultRangePx: 140, tell: 'body', lane: 'body' },
  comensal: { archetype: 'comensal', defaultTier: 'T1', heavyTier: 'T1', shape: 'arc', defaultRangePx: 88, tell: 'body' },
  boss: { archetype: 'boss', defaultTier: 'T1', heavyTier: 'T2', shape: 'line', defaultRangePx: 440, tell: 'floor', lane: 'body' },
};

/** Range of the boss moves whose wind-up already shows where they land; the rest mark only the body. */
export const BOSS_LANE_TELEGRAPHS: Readonly<Record<string, { rangePx: number; widthPx: number }>> = {
  charge: { rangePx: 440, widthPx: 56 },
  sniper: { rangePx: 680, widthPx: 14 },
};
export const BOSS_SEISMIC_RADIUS_PX = 78;
/** Room around a body for the marks that follow it. */
export const BODY_MARK_MARGIN_PX = 14;

/** Clamps a wind-up duration (seconds) into the canonical tier window. */
export function clampTelegraphWindupSec(tier: TelegraphTier, requestedSec: number): number {
  const spec = TELEGRAPH_TIERS[tier];
  if (!Number.isFinite(requestedSec)) return spec.windupMinSec;
  return Math.max(spec.windupMinSec, Math.min(spec.windupMaxSec, +requestedSec.toFixed(3)));
}

/** Resolves the canonical T1/T2/T3 tier for any legacy or new enemy attack. */
export function classifyEnemyAttackTelegraphTier(
  archetype: EnemyArchetype,
  options?: {
    explicitTier?: TelegraphTier;
    isHeavy?: boolean;
    damageAmount?: number;
    isChanneling?: boolean;
  },
): TelegraphTier {
  if (options?.explicitTier) return options.explicitTier;
  if (options?.isChanneling || archetype === 'rift_siphon' || archetype === 'chrono_bulwark') return 'T3';
  if (options?.isHeavy || (options?.damageAmount ?? 1) >= 2) return 'T2';
  return LEGACY_ATTACK_TELEGRAPH_MAP[archetype]?.defaultTier ?? 'T1';
}

/** True when a threat is T2 (heavy 2-HP dome-breaker) and must bypass passive domes like Fortaleza Inquebrantable. */
export function isDomeBreakerThreat(
  tier?: TelegraphTier,
  isHeavyTelegraph?: boolean,
  damageAmount?: number,
): boolean {
  return tier === 'T2' || Boolean(isHeavyTelegraph) || (damageAmount ?? 1) >= 2;
}
