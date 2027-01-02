/**
 * Systemic Weather Pool, Sub-Biome Grading Resolution & Frame-Budget Auto-Degrade Guard:
 * - Zero-alloc pre-allocated ring buffer (72 PC / 28 mobile / 0 low-quality, opacity <= 0.35).
 * - +15% Vapor Conductor radius in humid sub-biomes (`sunken_aqueduct`, `flooded_catacomb_entry`, `tide_pit`).
 * - Foundry embers pull toward player weapon at >=70% trigger heat or `thermal_pressure`.
 * - Obsidian ash / rift spores scale with Rift Pressure (0-5) & clear for 3.5s on T3 interrupt / purification.
 * - Frame-budget guard: >20ms for 2s auto-degrades in strict order; <=20ms for 5s restores step-by-step.
 */
import { RAIN_ROOFS } from '../data/corrosiveRain';
import { DESCENT_ROOM_IDS } from '../data/descent';
import type { World } from '../core/World';

export type WeatherKind = 'none' | 'humid_drizzle' | 'foundry_embers' | 'obsidian_ash' | 'bastion_dust' | 'voltaic_storm' | 'corrosive_rain';
export type SubBiomeGradingId = 'bastion' | 'foundry' | 'crown' | 'voltaic';
export type DegradeStepId = 'weather_particles' | 'color_grading_crossfade' | 'light_aware_shadows' | 'heat_shimmer';

export const DEGRADE_ORDER: readonly DegradeStepId[] = [
  'weather_particles',
  'color_grading_crossfade',
  'light_aware_shadows',
  'heat_shimmer',
] as const;

export const WEATHER_BUDGET_CONFIG = {
  weatherPoolCapPc: 72,
  weatherPoolCapMobile: 28,
  weatherMaxOpacity: 0.35,
  humidVaporRadiusBonus: 0.15,
  corruptionClaritySec: 3.5,
  gradingCrossfadeSec: 0.6,
  cosmeticBudgetPcMs: 1.5,
  cosmeticBudgetMobileMs: 2.5,
  frameOverBudgetMs: 20,
  degradeHoldSec: 2.0,
  restoreHoldSec: 5.0,
} as const;

export const HUMID_SECTOR_IDS = new Set<string>(['sunken_aqueduct', 'flooded_catacomb_entry', 'tide_pit']);
export const FOUNDRY_SECTOR_IDS = new Set<string>(['foundry_watch', 'slag_crossroads', ...DESCENT_ROOM_IDS]);
export const OBSIDIAN_SECTOR_IDS = new Set<string>(['obsidian_bridge', 'crucible_sanctum', 'architect_forge_arena']);
export const VOLTAIC_STORM_SECTOR_IDS = new Set<string>([
  'sanctum_threshold',
  'capacitor_nave',
  'phase_cloister',
  'relay_overlook',
  'static_promenade',
  'clockwork_vault_entry',
  'resonator_causeway',
  'sovereign_spire_arena',
  'clockwork_vault',
]);
export const VOLTAIC_STORM_INTERVAL_SEC = 9.0 as const;
export const VOLTAIC_STORM_TELEGRAPH_SEC = 0.7 as const;

export interface WeatherParticleSlot {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  alpha: number;
  phase: number;
  life: number;
  maxLife: number;
}

export interface FrameBudgetGuardState {
  overBudgetSec: number;
  stableSec: number;
  degradeTier: number;
  lastCosmeticMs: number;
  lastFrameMs: number;
}

/** Deterministic local counter-based PRNG in [0, 1). */
export function nextCosmeticUnit(state: { prngCounter: number }): number {
  state.prngCounter = (state.prngCounter + 1) >>> 0;
  let x = (state.prngCounter * 0x9e3779b1) >>> 0;
  x ^= x >>> 16;
  x = Math.imul(x, 0x85ebca6b) >>> 0;
  x ^= x >>> 13;
  x = Math.imul(x, 0xc2b2ae35) >>> 0;
  x ^= x >>> 16;
  return (x >>> 0) / 4294967296;
}

/** Resolves weather particle pool cap for PC (72), mobile (28), low quality (0), or degraded budget (0). */
export function getWeatherParticleCap(isMobile: boolean, lowQuality: boolean, degradeTier = 0): number {
  if (lowQuality || degradeTier >= 1) return 0;
  return isMobile ? WEATHER_BUDGET_CONFIG.weatherPoolCapMobile : WEATHER_BUDGET_CONFIG.weatherPoolCapPc;
}

/** Returns +15% Vapor Conductor radius multiplier in humid sub-biomes (`sunken_aqueduct`, `flooded_catacomb_entry`, `tide_pit`). */
export function getWeatherVaporConductorRadiusMultiplier(
  sectorId?: string | null,
  activeIncursionProfile?: string | null,
): number {
  if ((sectorId && HUMID_SECTOR_IDS.has(sectorId)) || (activeIncursionProfile && HUMID_SECTOR_IDS.has(activeIncursionProfile))) {
    return 1 + WEATHER_BUDGET_CONFIG.humidVaporRadiusBonus;
  }
  return 1;
}

export function resolveWeatherAndGrading(
  sectorId?: string | null,
  subBiomeId?: string | null,
  activeIncursionProfile?: string | null,
  biomeId?: string | null,
  isCorrupted = false,
): { weatherKind: WeatherKind; gradingId: SubBiomeGradingId } {
  // It hurts, so it is drawn by its own layer and no budget takes it away (`corrosiveRainLayer.ts`).
  if (sectorId && RAIN_ROOFS[sectorId]) return { weatherKind: 'corrosive_rain', gradingId: 'bastion' };
  let gradingId: SubBiomeGradingId = 'bastion';
  const isVoltaic =
    subBiomeId === 'capacitor_galleries' ||
    subBiomeId === 'sovereign_spire' ||
    (sectorId && VOLTAIC_STORM_SECTOR_IDS.has(sectorId)) ||
    (activeIncursionProfile && VOLTAIC_STORM_SECTOR_IDS.has(activeIncursionProfile));
  if (isVoltaic && !isCorrupted) {
    return { weatherKind: 'voltaic_storm', gradingId: 'voltaic' };
  }
  if (isCorrupted || subBiomeId === 'crucible_crown' || (sectorId && OBSIDIAN_SECTOR_IDS.has(sectorId)) || biomeId === 'void') {
    gradingId = 'crown';
  } else if (subBiomeId === 'slag_workshops' || (sectorId && FOUNDRY_SECTOR_IDS.has(sectorId)) || biomeId === 'lava') {
    gradingId = 'foundry';
  }
  if (isCorrupted || (sectorId && OBSIDIAN_SECTOR_IDS.has(sectorId))) return { weatherKind: 'obsidian_ash', gradingId: 'crown' };
  if ((sectorId && HUMID_SECTOR_IDS.has(sectorId)) || (activeIncursionProfile && HUMID_SECTOR_IDS.has(activeIncursionProfile))) {
    return { weatherKind: 'humid_drizzle', gradingId };
  }
  if (sectorId && FOUNDRY_SECTOR_IDS.has(sectorId)) return { weatherKind: 'foundry_embers', gradingId: 'foundry' };
  if (biomeId === 'void') return { weatherKind: 'obsidian_ash', gradingId: 'crown' };
  if (biomeId === 'lava') return { weatherKind: 'foundry_embers', gradingId: 'foundry' };
  if (biomeId === 'ice') return { weatherKind: 'humid_drizzle', gradingId: 'bastion' };
  return { weatherKind: 'bastion_dust', gradingId };
}

export function createFrameBudgetGuardState(): FrameBudgetGuardState {
  return { overBudgetSec: 0, stableSec: 0, degradeTier: 0, lastCosmeticMs: 0, lastFrameMs: 16.6 };
}

/** Pure Frame-Budget Auto-Degrade Guard: >20ms for 2.0s degrades one tier; <=20ms for 5.0s restores one tier. */
export function stepFrameBudgetGuard(guard: FrameBudgetGuardState, frameMs: number, dtSec: number): FrameBudgetGuardState {
  const dt = Math.max(0, Number.isFinite(dtSec) ? dtSec : 0);
  const ms = Number.isFinite(frameMs) ? Math.max(0, frameMs) : 16.6;
  guard.lastFrameMs = ms;
  if (ms > WEATHER_BUDGET_CONFIG.frameOverBudgetMs) {
    guard.stableSec = 0;
    guard.overBudgetSec += dt;
    while (guard.overBudgetSec >= WEATHER_BUDGET_CONFIG.degradeHoldSec && guard.degradeTier < DEGRADE_ORDER.length) {
      guard.overBudgetSec -= WEATHER_BUDGET_CONFIG.degradeHoldSec;
      guard.degradeTier += 1;
    }
  } else {
    guard.overBudgetSec = 0;
    if (guard.degradeTier > 0) {
      guard.stableSec += dt;
      while (guard.stableSec >= WEATHER_BUDGET_CONFIG.restoreHoldSec && guard.degradeTier > 0) {
        guard.stableSec -= WEATHER_BUDGET_CONFIG.restoreHoldSec;
        guard.degradeTier -= 1;
      }
    } else {
      guard.stableSec = 0;
    }
  }
  return guard;
}

/** Syncs `guard.degradeTier` from a host adaptive quality controller so the two guards never fight. */
export function syncFrameBudgetDegradeTier(
  guard: FrameBudgetGuardState,
  tier: number,
  frameMs: number,
): FrameBudgetGuardState {
  const cleanTier = Number.isFinite(tier) ? Math.max(0, Math.min(DEGRADE_ORDER.length, Math.round(tier))) : 0;
  guard.degradeTier = cleanTier;
  guard.overBudgetSec = 0;
  guard.stableSec = 0;
  guard.lastFrameMs = Number.isFinite(frameMs) ? Math.max(0, frameMs) : 16.6;
  return guard;
}

export function isCosmeticFeatureEnabled(degradeTier: number, feature: DegradeStepId): boolean {
  const idx = DEGRADE_ORDER.indexOf(feature);
  return idx < 0 || degradeTier <= idx;
}

export function createWeatherPool(): WeatherParticleSlot[] {
  const pool: WeatherParticleSlot[] = [];
  for (let i = 0; i < WEATHER_BUDGET_CONFIG.weatherPoolCapPc; i++) {
    pool.push({ active: false, x: 0, y: 0, vx: 0, vy: 0, size: 2, alpha: 0, phase: 0, life: 0, maxLife: 1 });
  }
  return pool;
}

export function stepWeatherParticlePool(
  atmo: {
    weatherKind: WeatherKind;
    corruptionClarityTimer: number;
    riftPressure: number;
    reduceMotion: boolean;
    prngCounter: number;
    weatherPool: WeatherParticleSlot[];
    activeParticleCount: number;
    budgetGuard: FrameBudgetGuardState;
  },
  world: World,
  dt: number,
  opts: { isMobile: boolean; lowQuality: boolean; viewLeft: number; viewTop: number; viewWidth: number; viewHeight: number; thermalPullActive?: boolean },
): void {
  const cap = getWeatherParticleCap(opts.isMobile, opts.lowQuality, atmo.budgetGuard.degradeTier);
  const clarityMult = atmo.weatherKind === 'obsidian_ash' && atmo.corruptionClarityTimer > 0 ? 0.16 : 1;
  const targetCount = atmo.weatherKind === 'none' || atmo.weatherKind === 'corrosive_rain' ? 0 : Math.floor(cap * clarityMult);
  const pool = atmo.weatherPool;
  const local = world.getLocalPlayer();
  const pullToWeapon = atmo.weatherKind === 'foundry_embers' && Boolean(opts.thermalPullActive) && !atmo.reduceMotion;
  const riftSpeedMult = atmo.weatherKind === 'obsidian_ash' ? 1 + atmo.riftPressure * 0.18 : 1;
  const maxOp = WEATHER_BUDGET_CONFIG.weatherMaxOpacity;
  let activeCount = 0;

  for (let i = 0; i < pool.length; i++) {
    const p = pool[i];
    if (i >= targetCount) { p.active = false; continue; }
    if (!p.active || p.life <= 0) {
      p.active = true;
      p.x = opts.viewLeft + nextCosmeticUnit(atmo) * Math.max(320, opts.viewWidth);
      p.y = opts.viewTop + nextCosmeticUnit(atmo) * Math.max(240, opts.viewHeight);
      p.phase = nextCosmeticUnit(atmo) * Math.PI * 2;
      p.maxLife = 1.6 + nextCosmeticUnit(atmo) * 2.2;
      p.life = p.maxLife;
      if (atmo.weatherKind === 'humid_drizzle') {
        p.vx = -62 - nextCosmeticUnit(atmo) * 28;
        p.vy = 210 + nextCosmeticUnit(atmo) * 110;
        p.size = 1.1 + nextCosmeticUnit(atmo) * 1.1;
        p.alpha = 0.16 + nextCosmeticUnit(atmo) * 0.16;
      } else if (atmo.weatherKind === 'foundry_embers') {
        p.vx = (nextCosmeticUnit(atmo) - 0.5) * 34;
        p.vy = -34 - nextCosmeticUnit(atmo) * 44;
        p.size = 1.6 + nextCosmeticUnit(atmo) * 1.9;
        p.alpha = 0.2 + nextCosmeticUnit(atmo) * 0.15;
      } else if (atmo.weatherKind === 'obsidian_ash') {
        p.vx = (nextCosmeticUnit(atmo) - 0.35) * 48 * riftSpeedMult;
        p.vy = (18 + nextCosmeticUnit(atmo) * 36) * riftSpeedMult;
        p.size = 1.5 + nextCosmeticUnit(atmo) * 2.0;
        p.alpha = 0.18 + atmo.riftPressure * 0.03 + nextCosmeticUnit(atmo) * 0.08;
      } else if (atmo.weatherKind === 'voltaic_storm') {
        p.vx = (nextCosmeticUnit(atmo) - 0.5) * 95;
        p.vy = 140 + nextCosmeticUnit(atmo) * 90;
        p.size = 1.3 + nextCosmeticUnit(atmo) * 1.5;
        p.alpha = 0.18 + nextCosmeticUnit(atmo) * 0.14;
      } else {
        p.vx = (nextCosmeticUnit(atmo) - 0.5) * 18;
        p.vy = 10 + nextCosmeticUnit(atmo) * 16;
        p.size = 1.2 + nextCosmeticUnit(atmo) * 1.4;
        p.alpha = 0.1 + nextCosmeticUnit(atmo) * 0.12;
      }
      p.alpha = Math.min(maxOp, p.alpha);
    }
    if (!atmo.reduceMotion) {
      p.life -= dt;
      if (pullToWeapon && local.hp > 0) {
        const dx = local.x - p.x;
        const dy = local.y - p.y;
        const d = Math.hypot(dx, dy);
        if (d > 14 && d < 320) {
          const pull = (1 - d / 320) * 260 * dt;
          p.vx += (dx / d) * pull;
          p.vy += (dy / d) * pull;
        }
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.x < opts.viewLeft - 24) p.x = opts.viewLeft + opts.viewWidth + 16;
      else if (p.x > opts.viewLeft + opts.viewWidth + 24) p.x = opts.viewLeft - 16;
      if (p.y < opts.viewTop - 24) p.y = opts.viewTop + opts.viewHeight + 16;
      else if (p.y > opts.viewTop + opts.viewHeight + 24) p.y = opts.viewTop - 16;
    }
    activeCount += 1;
  }
  atmo.activeParticleCount = activeCount;
}
