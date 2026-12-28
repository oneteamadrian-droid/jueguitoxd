export type ShakeScale = number;
export type HitstopScale = 1 | 0.5 | 0;

export const SHAKE_SCALE_OPTIONS: ReadonlyArray<{ value: 1 | 0.5 | 0; label: string }> = [
  { value: 1, label: '100%' },
  { value: 0.5, label: '50%' },
  { value: 0, label: 'OFF' },
];

export const HITSTOP_SCALE_OPTIONS: ReadonlyArray<{ value: HitstopScale; label: string }> = [
  { value: 1, label: '100%' },
  { value: 0.5, label: '50%' },
  { value: 0, label: '0%' },
];

/**
 * Single source of truth for arcade Game Feel tuning across camera shake,
 * hitstop, solo-safe slow-motion, hit-flashes, elastic squash & stretch,
 * knockback impulses, combat particle/decal budgets, and procedural audio variation.
 */
export const FEEL = {
  camera: {
    /** Immersive close desktop zoom (~1.32x) so hero, enemies, and 2D lighting command the frame. */
    baseZoom: 1.32,
    /** Slight pullback in Boss arenas (~1.28x) preserving 3-phase telegraph readability. */
    bossZoom: 1.28,
    /** Gentler zoom on compact tablet/mobile screens so touch sightlines stay fair. */
    mobileZoom: 1.14,
    /** Target vertical world sightline (world px) on mobile landscape viewports (e.g. 667x375, 844x390). */
    mobileLandscapeTargetWorldHeight: 470,
    /** Target horizontal world sightline (world px) on narrow mobile portrait viewports (e.g. 375x667, 390x844). */
    mobilePortraitTargetWorldWidth: 460,
    minZoom: 0.72,
    maxZoom: 1.44,
    followLerpRate: 10.5,
    zoomLerpRate: 6.5,
    lookaheadFactor: 0.14,
    maxLookaheadPx: 92,
    /** Tight room clamp margin (0 world px = zero empty abyss beyond outer stone walls). */
    clampMarginWorldPx: 0,
  },
  shake: {
    maxOffsetPx: 10,
    maxOffsetPxPc: 10,
    maxOffsetPxMobile: 6,
    phaseSpeed: 52,
    decayPerSec: 2.8,
    coopAttenuation: 0.5,
    directionalFactor: 1.0,
    kickDecayPerSec: 18,
    maxKickPx: 10,
    kickForce: {
      flick: 1.2,
      plasma: 2.2,
      shotgun: 4.2,
      railgun: 4.8,
      furnaceHammer: 4.5,
      sniper: 4.6,
      rocket: 4.4,
      stinger: 1.6,
      parry: 4.5,
      t3Interrupt: 4.0,
      explosion: 5.0,
      bossSlam: 4.8,
    },
    trauma: {
      shotFlick: 0.08,
      shotPlasma: 0.14,
      shotRocket: 0.24,
      shotShotgun: 0.28,
      shotSniper: 0.30,
      shotStinger: 0.10,
      meleeMiss: 0.06,
      meleeHit: 0.22,
      meleeParry: 0.30,
      ability: 0.45,
      elementalReaction: 0.36,
      gashaponExplode: 0.55,
      gashaponJackpot: 0.25,
      gashaponNormal: 0.10,
      explosionCrate: 0.14,
      explosionHeavy: 0.52,
      explosionLight: 0.30,
      shieldBreak: 0.18,
      bossSlam: 0.44,
      bossAttack: 0.24,
      bossPhase: 0.58,
      hitNormal: 0.08,
      hitCrit: 0.34,
      killNormal: 0.30,
      killElite: 0.44,
      killBoss: 0.74,
      playerDash: 0.14,
      playerHurtLocal: 0.56,
      playerHurtAlly: 0.12,
      challengeStart: 0.35,
    },
  },
  hitstop: {
    maxDurationSec: 0.12,
    globalIcdSec: 0.18,
    standardHit: 0,
    crit: 0.035,
    meleeFinisher: 0.035,
    shieldShatter: 0.035,
    t3Interrupt: 0.055,
    critExecute: 0.055,
    kill: 0.035,
    killElite: 0.055,
    killBoss: 0.11,
    parry: 0.065,
    perfectParry: 0.075,
    catalyst: 0.075,
    peakMoment: 0.075,
    ability: 0.035,
    elementalReaction: 0.035,
    explosionHeavy: 0.055,
    explosionLight: 0.035,
    bossPhase: 0.11,
    playerHurt: 0.055,
  },
  slowMo: {
    minScale: 0.15,
    bossPhaseScale: 0.36,
    bossPhaseDurationSec: 0.24,
    bossKillScale: 0.28,
    bossKillDurationSec: 0.28,
    roomClearScale: 0.32,
    roomClearDurationSec: 0.18,
    returnRampRatio: 0.45,
  },
  hitFlash: {
    enemySec: 0.09,
    enemySolidWhiteSec: 0.06,
    shieldSec: 0.10,
    playerSec: 0.16,
    hazardSec: 0.08,
  },
  squash: {
    recoverRate: 16,
    recoilRecoverRate: 22,
    playerDash: { x: 1.28, y: 0.76 },
    playerDamage: { x: 1.26, y: 0.74, recoil: 4.5 },
    playerMelee: { x: 1.20, y: 0.84, recoil: -3.5 },
    playerShot: {
      flick: { x: 0.90, y: 1.10, recoil: 4.5 },
      plasma: { x: 0.86, y: 1.14, recoil: 6.0 },
      shotgun: { x: 0.80, y: 1.22, recoil: 9.5 },
      sniper: { x: 0.76, y: 1.26, recoil: 11.0 },
      rocket: { x: 0.80, y: 1.22, recoil: 10.0 },
      stinger: { x: 0.88, y: 1.12, recoil: 5.0 },
    },
    enemyTelegraph: { x: 1.22, y: 0.80 },
    enemyLunge: { x: 0.78, y: 1.26 },
    enemyFire: { x: 0.86, y: 1.16, recoil: 4.5 },
    enemyHit: { x: 1.24, y: 0.80, recoil: 5.0 },
    enemyCritHit: { x: 1.32, y: 0.72, recoil: 7.5 },
    bossPhase: { x: 1.36, y: 0.70 },
  },
  knockback: {
    projectile: 145,
    sniper: 255,
    melee: 290,
    ability: 360,
    explosionEnemy: 240,
    explosionPlayer: 320,
    contactPlayer: 280,
    shotgunRecoil: 115,
    sniperRecoil: 140,
    rocketRecoil: 95,
    resistBoss: 0.14,
    resistElite: 0.45,
    resistNormal: 1.0,
  },
  particles: {
    maxFloorDecals: 64,
    maxDashGhosts: 10,
    killBurstNormal: 24,
    killBurstElite: 32,
    killBurstBoss: 50,
    killDirectionalNormal: 10,
    killDirectionalElite: 14,
    killDirectionalBoss: 20,
    hitSparksNormal: 6,
    hitSparksCrit: 14,
    shieldSparks: 7,
    shieldBreakBurst: 16,
    explosionMain: 28,
    explosionCore: 14,
    damagePopScaleCrit: 1.34,
    damagePopScaleHigh: 1.16,
    damagePopHighThreshold: 45,
    damagePopDurationRatio: 0.24,
  },
  floatingText: {
    /** Non-crit hits this close in time and space add up into one rising total. */
    mergeWindowSec: 0.15,
    mergeRadiusPx: 26,
    /** Callouts waiting behind the visible one; the oldest is dropped when another arrives. */
    maxQueuedCallouts: 2,
    /** `maxScale` keeps rewards below the smallest damage number (0.9). */
    styles: {
      damage: { lifeSec: 0.82, vy: -56, maxScale: 1.4 },
      reward: { lifeSec: 0.55, vy: -44, maxScale: 0.78 },
      callout: { lifeSec: 1.1, vy: 0, maxScale: 1.4 },
      warning: { lifeSec: 1.2, vy: -16, maxScale: 1.4 },
      voice: { lifeSec: 1.8, vy: -8, maxScale: 1.15 },
    },
  },
  audio: {
    volumeJitterMin: 0.90,
    volumeJitterMax: 1.10,
    pitchJitterTight: 0.04,
    pitchJitterMedium: 0.08,
    pitchJitterWide: 0.10,
    confirmCrunchGain: 0.055,
    parryConfirmGain: 0.08,
    critConfirmGain: 0.075,
    killConfirmGain: 0.065,
  },
} as const;

export type HitstopTier =
  | 'standard'
  | 'crit'
  | 'melee_finisher'
  | 'shield_shatter'
  | 't3_interrupt'
  | 'crit_execute'
  | 'perfect_parry'
  | 'catalyst'
  | 'peak_moment'
  | 'boss_death'
  | 'boss_phase';

export interface HitstopEvaluation {
  readonly accepted: boolean;
  readonly durationSec: number;
  readonly freezeSim: boolean;
  readonly freezeNet: boolean;
  readonly freezeLocalPresentation: boolean;
}

export interface TraumaShakeEvaluation {
  readonly capPx: number;
  readonly magnitudePx: number;
  readonly nextTrauma: number;
}

export function resolveHitstopTierSec(tier: HitstopTier): number {
  switch (tier) {
    case 'standard': return FEEL.hitstop.standardHit;
    case 'crit': return FEEL.hitstop.crit;
    case 'melee_finisher': return FEEL.hitstop.meleeFinisher;
    case 'shield_shatter': return FEEL.hitstop.shieldShatter;
    case 't3_interrupt': return FEEL.hitstop.t3Interrupt;
    case 'crit_execute': return FEEL.hitstop.critExecute;
    case 'perfect_parry': return FEEL.hitstop.perfectParry;
    case 'catalyst': return FEEL.hitstop.catalyst;
    case 'peak_moment': return FEEL.hitstop.peakMoment;
    case 'boss_death': return FEEL.hitstop.killBoss;
    case 'boss_phase': return FEEL.hitstop.bossPhase;
  }
}

/** Pure evaluator for differentiated hit stop: 180ms global ICD, intensity scaling, and co-op local-only freeze. */
export function evaluateHitstopTrigger(
  durationOrTier: number | HitstopTier,
  intensity: HitstopScale,
  elapsedSinceLastSec: number,
  isCoop: boolean,
): HitstopEvaluation {
  const baseSec = typeof durationOrTier === 'number' ? durationOrTier : resolveHitstopTierSec(durationOrTier);
  const safeIntensity = intensity === 0 || intensity === 0.5 ? intensity : 1;
  if (!Number.isFinite(baseSec) || baseSec <= 0 || safeIntensity <= 0 || elapsedSinceLastSec < FEEL.hitstop.globalIcdSec) {
    return { accepted: false, durationSec: 0, freezeSim: false, freezeNet: false, freezeLocalPresentation: false };
  }
  const durationSec = Math.min(FEEL.hitstop.maxDurationSec, +(baseSec * safeIntensity).toFixed(4));
  return {
    accepted: durationSec > 0,
    durationSec,
    freezeSim: !isCoop,
    freezeNet: false,
    freezeLocalPresentation: true,
  };
}

/** Pure quadratic trauma shake evaluator with 2.8/s decay and 10px PC / 6px mobile hard caps. */
export function evaluateTraumaShake(
  trauma: number,
  shakeScale: number,
  isMobile: boolean,
  dtSec = 0,
): TraumaShakeEvaluation {
  const clampedTrauma = Number.isFinite(trauma) ? Math.max(0, Math.min(1, trauma)) : 0;
  const clampedScale = Number.isFinite(shakeScale) ? Math.max(0, Math.min(1, shakeScale)) : 1;
  const capPx = isMobile ? FEEL.shake.maxOffsetPxMobile : FEEL.shake.maxOffsetPxPc;
  const magnitudePx = Math.min(capPx, clampedTrauma * clampedTrauma * capPx * clampedScale);
  const safeDt = Number.isFinite(dtSec) && dtSec > 0 ? dtSec : 0;
  const nextTrauma = Math.max(0, clampedTrauma - safeDt * FEEL.shake.decayPerSec);
  return { capPx, magnitudePx, nextTrauma };
}
