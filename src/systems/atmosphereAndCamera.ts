/**
 * Unified Atmosphere & Cinematography Engine (pure headless TypeScript, zero DOM, deterministic PRNG):
 * - Single-place Camera Composition Order: base follow -> boss blend/reveal -> look-ahead -> zoom -> cosmetic shake/kick.
 * - Exact screen-to-world aim projection excluding cosmetic shake/kickback.
 * - Boss Framing (72/28, >= 0.90x zoom floor), 1.2s non-blocking Boss Reveal, Climax Micro-Punch (1.04x / 140ms),
 *   Peak Moment Framing (1.06x + 0.5s look-ahead freeze), 260ms Directional Sector Wipe (N/S/E/W).
 */
import type { EnemyEntity, Vec2 } from '../core/types';
import type { World } from '../core/World';
import type { SectorGateEntityIR } from '../core/worldRegion/worldRegionTypes';
import {
  createFrameBudgetGuardState,
  createWeatherPool,
  DEGRADE_ORDER,
  FOUNDRY_SECTOR_IDS,
  getWeatherParticleCap,
  getWeatherVaporConductorRadiusMultiplier,
  HUMID_SECTOR_IDS,
  isCosmeticFeatureEnabled,
  nextCosmeticUnit,
  OBSIDIAN_SECTOR_IDS,
  resolveWeatherAndGrading,
  stepFrameBudgetGuard,
  syncFrameBudgetDegradeTier,
  stepWeatherParticlePool,
  WEATHER_BUDGET_CONFIG,
  type DegradeStepId,
  type FrameBudgetGuardState,
  type SubBiomeGradingId,
  type WeatherKind,
  type WeatherParticleSlot,
} from './atmosphereWeather';

export {
  createFrameBudgetGuardState,
  DEGRADE_ORDER,
  FOUNDRY_SECTOR_IDS,
  getWeatherParticleCap,
  getWeatherVaporConductorRadiusMultiplier,
  HUMID_SECTOR_IDS,
  isCosmeticFeatureEnabled,
  nextCosmeticUnit,
  OBSIDIAN_SECTOR_IDS,
  resolveWeatherAndGrading,
  stepFrameBudgetGuard,
  syncFrameBudgetDegradeTier,
  type DegradeStepId,
  type FrameBudgetGuardState,
  type SubBiomeGradingId,
  type WeatherKind,
  type WeatherParticleSlot,
};

export type CardinalEdge = 'N' | 'S' | 'E' | 'W';

export const ATMOSPHERE_CONFIG = {
  lookAheadCapPcPx: 55,
  lookAheadCapMobilePx: 30,
  lookAheadFactor: 0.16,
  lookAheadLerpRate: 9.5,
  bossPlayerWeight: 0.72,
  bossTargetWeight: 0.28,
  bossZoomFloorMult: 0.9,
  bossBlendLerpRate: 4.8,
  bossRevealDurationSec: 1.2,
  climaxPunchScale: 1.04,
  climaxPunchDurationSec: 0.14,
  peakPunchScale: 1.06,
  peakLookAheadFreezeSec: 0.5,
  sectorWipeDurationSec: 0.26,
  ...WEATHER_BUDGET_CONFIG,
} as const;

export interface CameraCompositionInput {
  readonly baseX: number;
  readonly baseY: number;
  readonly bossX?: number | null;
  readonly bossY?: number | null;
  readonly bossBlendWeight?: number;
  readonly bossRevealWeight?: number;
  readonly aimDeltaX: number;
  readonly aimDeltaY: number;
  readonly isMobile: boolean;
  readonly cameraIntensity: number;
  readonly reduceMotion: boolean;
  readonly lookAheadFrozen?: boolean;
  readonly prevLookAheadX?: number;
  readonly prevLookAheadY?: number;
  readonly dt?: number;
  readonly baseZoom: number;
  readonly punchScaleOffset?: number;
  readonly shakeX?: number;
  readonly shakeY?: number;
  readonly kickX?: number;
  readonly kickY?: number;
}

export interface ComposedCameraResult {
  readonly aimX: number;
  readonly aimY: number;
  readonly zoom: number;
  readonly bossZoomFactor: number;
  readonly lookAheadX: number;
  readonly lookAheadY: number;
  readonly cosmeticOffsetX: number;
  readonly cosmeticOffsetY: number;
  readonly renderX: number;
  readonly renderY: number;
}

export interface CameraAimProjection {
  readonly aimX: number;
  readonly aimY: number;
  readonly zoom: number;
}

export interface AtmosphereRuntimeState {
  cameraIntensity: number;
  reduceMotion: boolean;
  lookAheadX: number;
  lookAheadY: number;
  bossBlend: number;
  bossRevealTimer: number;
  bossRevealTargetId: number | null;
  bossRevealToast: string | null;
  bossRevealToastTimer: number;
  seenBossKeys: string[];
  punchScaleOffset: number;
  punchElapsedSec: number;
  punchDurationSec: number;
  punchDelaySec: number;
  lookAheadFreezeSec: number;
  wipeRemainingSec: number;
  wipeEdge: CardinalEdge;
  wipeToast: string | null;
  wipeToastTimer: number;
  weatherKind: WeatherKind;
  gradingId: SubBiomeGradingId;
  prevGradingId: SubBiomeGradingId;
  gradingCrossfadeRemainingSec: number;
  corruptionClarityTimer: number;
  waterLightningFlashSec: number;
  waterLightningX: number;
  waterLightningY: number;
  riftPressure: number;
  prngCounter: number;
  weatherPool: WeatherParticleSlot[];
  activeParticleCount: number;
  budgetGuard: FrameBudgetGuardState;
  lastAimProjection: CameraAimProjection;
}

export interface AtmosphereAndCameraSnapshot {
  readonly zoom: number;
  readonly lookAheadX: number;
  readonly lookAheadY: number;
  readonly wipeProgress: number;
  readonly wipeEdge: CardinalEdge;
  readonly wipeToast: string | null;
  readonly bossRevealRemainingSec: number;
  readonly bossRevealToast: string | null;
  readonly weatherKind: WeatherKind;
  readonly gradingId: SubBiomeGradingId;
  readonly prevGradingId: SubBiomeGradingId;
  readonly gradingBlend: number;
  readonly corruptionClarityTimer: number;
  readonly activeParticleCount: number;
  readonly degradeTier: number;
  readonly reduceMotion: boolean;
  readonly cameraIntensity: number;
}

const REDUCE_MOTION_STORAGE_KEY = 'solo_roguelike_reduce_motion_v1';
let cachedReduceMotion: boolean | null = null;

export function getReduceMotionPreference(): boolean {
  if (cachedReduceMotion !== null) return cachedReduceMotion;
  if (typeof window !== 'undefined') {
    try {
      const saved = window.localStorage?.getItem(REDUCE_MOTION_STORAGE_KEY);
      if (saved === '1' || saved === 'true') return (cachedReduceMotion = true);
      if (saved === '0' || saved === 'false') return (cachedReduceMotion = false);
      if (typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        return (cachedReduceMotion = true);
      }
    } catch { /* storage blocked */ }
  }
  return (cachedReduceMotion = false);
}

export function setReduceMotionPreference(enabled: boolean): boolean {
  cachedReduceMotion = Boolean(enabled);
  if (typeof window !== 'undefined') {
    try { window.localStorage?.setItem(REDUCE_MOTION_STORAGE_KEY, cachedReduceMotion ? '1' : '0'); } catch { /* ignore */ }
  }
  return cachedReduceMotion;
}

/**
 * Pure single-place camera composition order:
 * 1. Base follow target -> 2. Boss blend (72/28) + reveal pan -> 3. Look-ahead (55 PC / 30 mobile, 0 at 0%)
 * -> 4. Zoom (boss >= 0.90x floor * elastic punch) -> 5. Cosmetic layers (shake + kickback) excluded from aim.
 */
export function composeCinematicCamera(input: CameraCompositionInput): ComposedCameraResult {
  const intensity = Number.isFinite(input.cameraIntensity) ? Math.max(0, Math.min(1, input.cameraIntensity)) : 1;
  const hasBoss = typeof input.bossX === 'number' && typeof input.bossY === 'number'
    && Number.isFinite(input.bossX) && Number.isFinite(input.bossY);
  const bossBlend = hasBoss ? Math.max(0, Math.min(1, input.bossBlendWeight ?? 0)) : 0;
  const revealWeight = hasBoss && !input.reduceMotion ? Math.max(0, Math.min(1, input.bossRevealWeight ?? 0)) : 0;

  const framedBossPull = bossBlend * ATMOSPHERE_CONFIG.bossTargetWeight;
  const totalBossPull = Math.min(0.68, framedBossPull + revealWeight * (0.62 - framedBossPull));
  const blendedX = hasBoss ? input.baseX * (1 - totalBossPull) + (input.bossX as number) * totalBossPull : input.baseX;
  const blendedY = hasBoss ? input.baseY * (1 - totalBossPull) + (input.bossY as number) * totalBossPull : input.baseY;

  const cap = input.isMobile ? ATMOSPHERE_CONFIG.lookAheadCapMobilePx : ATMOSPHERE_CONFIG.lookAheadCapPcPx;
  let lookX = input.prevLookAheadX ?? 0;
  let lookY = input.prevLookAheadY ?? 0;
  if (intensity <= 0) {
    lookX = 0; lookY = 0;
  } else if (!input.lookAheadFrozen) {
    let rawX = input.aimDeltaX * ATMOSPHERE_CONFIG.lookAheadFactor * intensity;
    let rawY = input.aimDeltaY * ATMOSPHERE_CONFIG.lookAheadFactor * intensity;
    const mag = Math.hypot(rawX, rawY);
    const maxCap = cap * intensity;
    if (mag > maxCap && mag > 1e-4) { rawX = (rawX / mag) * maxCap; rawY = (rawY / mag) * maxCap; }
    if (typeof input.dt === 'number' && input.dt >= 0) {
      const k = 1 - Math.exp(-ATMOSPHERE_CONFIG.lookAheadLerpRate * input.dt);
      lookX += (rawX - lookX) * k;
      lookY += (rawY - lookY) * k;
    } else { lookX = rawX; lookY = rawY; }
  }
  const finalMag = Math.hypot(lookX, lookY);
  const absCap = cap * intensity;
  if (finalMag > absCap && finalMag > 1e-4) { lookX = (lookX / finalMag) * absCap; lookY = (lookY / finalMag) * absCap; }

  const aimX = blendedX + lookX;
  const aimY = blendedY + lookY;
  const bossZoomFactor = Math.max(ATMOSPHERE_CONFIG.bossZoomFloorMult, Math.min(1, 1 - bossBlend * (1 - ATMOSPHERE_CONFIG.bossZoomFloorMult)));
  const revealZoomFactor = 1 + revealWeight * 0.05;
  const punchOffset = input.reduceMotion ? 0 : Math.max(0, input.punchScaleOffset ?? 0) * intensity;
  const baseSafe = Math.max(0.5, Number.isFinite(input.baseZoom) ? input.baseZoom : 1);
  const zoom = Math.max(0.5, baseSafe * bossZoomFactor * revealZoomFactor * (1 + punchOffset));
  const cosmeticOffsetX = (input.shakeX ?? 0) + (input.kickX ?? 0);
  const cosmeticOffsetY = (input.shakeY ?? 0) + (input.kickY ?? 0);

  return { aimX, aimY, zoom, bossZoomFactor, lookAheadX: lookX, lookAheadY: lookY, cosmeticOffsetX, cosmeticOffsetY, renderX: aimX + cosmeticOffsetX, renderY: aimY + cosmeticOffsetY };
}

/** Exact screen-to-world projection using active camera composition (excluding cosmetic shake/kickback). */
export function screenToWorldWithCamera(screenX: number, screenY: number, viewportWidth: number, viewportHeight: number, cam: CameraAimProjection): Vec2 {
  const z = Math.max(0.25, Number.isFinite(cam.zoom) ? cam.zoom : 1);
  return { x: cam.aimX + (screenX - viewportWidth * 0.5) / z, y: cam.aimY + (screenY - viewportHeight * 0.5) / z };
}

/** Exact world-to-screen inverse of `screenToWorldWithCamera` (excluding cosmetic shake/kickback). */
export function worldToScreenWithCamera(worldX: number, worldY: number, viewportWidth: number, viewportHeight: number, cam: CameraAimProjection): Vec2 {
  const z = Math.max(0.25, Number.isFinite(cam.zoom) ? cam.zoom : 1);
  return { x: viewportWidth * 0.5 + (worldX - cam.aimX) * z, y: viewportHeight * 0.5 + (worldY - cam.aimY) * z };
}

export function inferSectorGateEdge(gate: Pick<SectorGateEntityIR, 'x' | 'y' | 'width' | 'height'>, sectorW: number, sectorH: number): CardinalEdge {
  const cx = gate.x + gate.width * 0.5;
  const cy = gate.y + gate.height * 0.5;
  const minD = Math.min(cy, Math.max(0, sectorH - cy), cx, Math.max(0, sectorW - cx));
  if (minD === cy) return 'N';
  if (minD === Math.max(0, sectorH - cy)) return 'S';
  return minD === cx ? 'W' : 'E';
}

export function createAtmosphereRuntimeState(): AtmosphereRuntimeState {
  return {
    cameraIntensity: 1, reduceMotion: getReduceMotionPreference(), lookAheadX: 0, lookAheadY: 0, bossBlend: 0,
    bossRevealTimer: 0, bossRevealTargetId: null, bossRevealToast: null, bossRevealToastTimer: 0, seenBossKeys: [],
    punchScaleOffset: 0, punchElapsedSec: 0, punchDurationSec: 0, punchDelaySec: 0, lookAheadFreezeSec: 0,
    wipeRemainingSec: 0, wipeEdge: 'E', wipeToast: null, wipeToastTimer: 0, weatherKind: 'bastion_dust',
    gradingId: 'bastion', prevGradingId: 'bastion', gradingCrossfadeRemainingSec: 0, corruptionClarityTimer: 0,
    waterLightningFlashSec: 0, waterLightningX: 0, waterLightningY: 0, riftPressure: 0, prngCounter: 1337,
    weatherPool: createWeatherPool(), activeParticleCount: 0, budgetGuard: createFrameBudgetGuardState(),
    lastAimProjection: { aimX: 0, aimY: 0, zoom: 1 },
  };
}

export function ensureAtmosphereRuntime(world: World): AtmosphereRuntimeState {
  if (!world.runtime.atmosphere) {
    world.runtime.atmosphere = createAtmosphereRuntimeState();
    world.runtime.atmosphere.cameraIntensity = world.shakeScale;
  }
  return world.runtime.atmosphere;
}

/** Finds active boss or mini-boss (`crucible_architect`, `rift_weaver`, S5 mini-boss, or room boss). */
export function findActiveFramingBoss(world: World): EnemyEntity | null {
  for (let i = 0; i < world.enemies.length; i++) {
    const e = world.enemies[i];
    if (e.dying || e.hp <= 0) continue;
    if (e.isBoss || (e.bossName && !e.bossName.startsWith('Heraldo de Grieta'))) return e;
  }
  return null;
}

export function triggerClimaxMicroPunch(world: World, opts?: { scale?: number; durationSec?: number; hitstopDelaySec?: number }): void {
  const atmo = ensureAtmosphereRuntime(world);
  if (atmo.reduceMotion || atmo.cameraIntensity <= 0) return;
  const targetOffset = Math.max(0, (opts?.scale ?? ATMOSPHERE_CONFIG.climaxPunchScale) - 1);
  if (targetOffset >= atmo.punchScaleOffset || atmo.punchElapsedSec >= atmo.punchDurationSec) {
    atmo.punchScaleOffset = targetOffset;
    atmo.punchDurationSec = opts?.durationSec ?? ATMOSPHERE_CONFIG.climaxPunchDurationSec;
    atmo.punchElapsedSec = 0;
    atmo.punchDelaySec = Math.max(0, opts?.hitstopDelaySec ?? 0);
  }
}

export function triggerPeakMomentFraming(world: World, hitstopDelaySec = 0): void {
  const atmo = ensureAtmosphereRuntime(world);
  if (atmo.reduceMotion) return;
  triggerClimaxMicroPunch(world, { scale: ATMOSPHERE_CONFIG.peakPunchScale, durationSec: ATMOSPHERE_CONFIG.climaxPunchDurationSec * 1.25, hitstopDelaySec });
  atmo.lookAheadFreezeSec = Math.max(atmo.lookAheadFreezeSec, ATMOSPHERE_CONFIG.peakLookAheadFreezeSec);
}

export function triggerDirectionalSectorWipe(world: World, edge: CardinalEdge, sectorName: string): void {
  const atmo = ensureAtmosphereRuntime(world);
  atmo.wipeEdge = edge;
  atmo.wipeToast = sectorName;
  atmo.wipeToastTimer = 2.0;
  atmo.wipeRemainingSec = atmo.reduceMotion ? 0 : ATMOSPHERE_CONFIG.sectorWipeDurationSec;
}

export function triggerCorruptionClarityRelief(world: World, durationSec = ATMOSPHERE_CONFIG.corruptionClaritySec): void {
  const atmo = ensureAtmosphereRuntime(world);
  atmo.corruptionClarityTimer = Math.max(atmo.corruptionClarityTimer, durationSec);
}

export function triggerWaterLightningFlash(world: World, x: number, y: number): void {
  const atmo = ensureAtmosphereRuntime(world);
  atmo.waterLightningFlashSec = 0.22;
  atmo.waterLightningX = x;
  atmo.waterLightningY = y;
}

export function evaluateElasticPunchOffset(atmo: AtmosphereRuntimeState, dt: number): number {
  if (atmo.reduceMotion || atmo.punchScaleOffset <= 0 || atmo.punchDurationSec <= 0) return 0;
  if (atmo.punchDelaySec > 0) { atmo.punchDelaySec = Math.max(0, atmo.punchDelaySec - dt); return atmo.punchScaleOffset * 0.5; }
  atmo.punchElapsedSec += dt;
  const t = atmo.punchElapsedSec / atmo.punchDurationSec;
  if (t >= 1) { atmo.punchScaleOffset = 0; atmo.punchElapsedSec = 0; atmo.punchDurationSec = 0; return 0; }
  return atmo.punchScaleOffset * Math.sin((1 - t) * Math.PI * 0.5) * (1 - t * 0.35);
}

export function stepAtmosphereRuntime(
  world: World,
  dt: number,
  opts: { sectorId?: string | null; subBiomeId?: string | null; isCorrupted?: boolean; riftPressure?: number; isMobile: boolean; lowQuality: boolean; viewLeft: number; viewTop: number; viewWidth: number; viewHeight: number; thermalPullActive?: boolean },
): AtmosphereRuntimeState {
  const atmo = ensureAtmosphereRuntime(world);
  const safeDt = Math.max(0, Math.min(0.1, Number.isFinite(dt) ? dt : 0));
  atmo.reduceMotion = getReduceMotionPreference();
  atmo.cameraIntensity = Math.max(0, Math.min(1, world.shakeScale));
  atmo.riftPressure = Math.max(0, Math.min(5, opts.riftPressure ?? 0));

  if (atmo.lookAheadFreezeSec > 0) atmo.lookAheadFreezeSec = Math.max(0, atmo.lookAheadFreezeSec - safeDt);
  if (atmo.wipeRemainingSec > 0) atmo.wipeRemainingSec = Math.max(0, atmo.wipeRemainingSec - safeDt);
  if (atmo.wipeToastTimer > 0 && (atmo.wipeToastTimer = Math.max(0, atmo.wipeToastTimer - safeDt)) <= 0) atmo.wipeToast = null;
  if (atmo.bossRevealTimer > 0) atmo.bossRevealTimer = Math.max(0, atmo.bossRevealTimer - safeDt);
  if (atmo.bossRevealToastTimer > 0 && (atmo.bossRevealToastTimer = Math.max(0, atmo.bossRevealToastTimer - safeDt)) <= 0) atmo.bossRevealToast = null;
  if (atmo.corruptionClarityTimer > 0) atmo.corruptionClarityTimer = Math.max(0, atmo.corruptionClarityTimer - safeDt);
  if (atmo.waterLightningFlashSec > 0) atmo.waterLightningFlashSec = Math.max(0, atmo.waterLightningFlashSec - safeDt);

  const boss = findActiveFramingBoss(world);
  atmo.bossBlend += ((boss ? 1 : 0) - atmo.bossBlend) * (1 - Math.exp(-ATMOSPHERE_CONFIG.bossBlendLerpRate * safeDt));
  if (boss) {
    const bossKey = `${world.runtime.arenaBoss?.bossId ?? boss.bossName ?? boss.archetype}:${boss.id}`;
    if (!atmo.seenBossKeys.includes(bossKey)) {
      atmo.seenBossKeys.push(bossKey);
      atmo.bossRevealTargetId = boss.id;
      atmo.bossRevealToast = boss.bossName || 'JEFE DEL CRISOL';
      atmo.bossRevealToastTimer = 2.1;
      atmo.bossRevealTimer = atmo.reduceMotion ? 0 : ATMOSPHERE_CONFIG.bossRevealDurationSec;
    }
  }

  const resolved = resolveWeatherAndGrading(opts.sectorId, opts.subBiomeId, world.runtime.activeIncursionProfile, world.room.biomeId, Boolean(opts.isCorrupted));
  atmo.weatherKind = resolved.weatherKind;
  if (resolved.gradingId !== atmo.gradingId) {
    atmo.prevGradingId = atmo.gradingId;
    atmo.gradingId = resolved.gradingId;
    atmo.gradingCrossfadeRemainingSec = isCosmeticFeatureEnabled(atmo.budgetGuard.degradeTier, 'color_grading_crossfade') ? ATMOSPHERE_CONFIG.gradingCrossfadeSec : 0;
  } else if (atmo.gradingCrossfadeRemainingSec > 0) {
    atmo.gradingCrossfadeRemainingSec = Math.max(0, atmo.gradingCrossfadeRemainingSec - safeDt);
  }

  stepWeatherParticlePool(atmo, world, safeDt, opts);
  return atmo;
}

export function buildAtmosphereAndCameraSnapshot(atmo: AtmosphereRuntimeState, activeZoom: number): AtmosphereAndCameraSnapshot {
  return {
    zoom: +activeZoom.toFixed(3),
    lookAheadX: +atmo.lookAheadX.toFixed(2),
    lookAheadY: +atmo.lookAheadY.toFixed(2),
    wipeProgress: atmo.wipeRemainingSec > 0 ? +(1 - atmo.wipeRemainingSec / ATMOSPHERE_CONFIG.sectorWipeDurationSec).toFixed(3) : 0,
    wipeEdge: atmo.wipeEdge,
    wipeToast: atmo.wipeToast,
    bossRevealRemainingSec: +atmo.bossRevealTimer.toFixed(3),
    bossRevealToast: atmo.bossRevealToast,
    weatherKind: atmo.weatherKind,
    gradingId: atmo.gradingId,
    prevGradingId: atmo.prevGradingId,
    gradingBlend: atmo.gradingCrossfadeRemainingSec > 0 ? +(1 - atmo.gradingCrossfadeRemainingSec / ATMOSPHERE_CONFIG.gradingCrossfadeSec).toFixed(3) : 1,
    corruptionClarityTimer: +atmo.corruptionClarityTimer.toFixed(3),
    activeParticleCount: atmo.activeParticleCount,
    degradeTier: atmo.budgetGuard.degradeTier,
    reduceMotion: atmo.reduceMotion,
    cameraIntensity: +atmo.cameraIntensity.toFixed(2),
  };
}
