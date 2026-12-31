/**
 * Global Anti-Static Pressure System & Observable Habit Counterplay.
 * Replaces the legacy 45px radius anchor with a 2.2s sliding-window real net displacement tracker
 * (135px Stage 1 -> 160px Stage 2 -> 185px Stage 3+) that defeats <130px circular micro-strafing.
 * Scales across 3 tactical punishment levels independently per player (safe for 1-4p co-op).
 * Pure headless simulation (SeededRng only, zero DOM).
 */
import { isLineAsleep } from '../descentState';
import { ARENA_CONFIG } from '../../core/config';
import type { PlayerEntity } from '../../core/types';
import type { World } from '../../core/World';
import { HEAVY_TELEGRAPH_PALETTE } from './stageEscalation';

export const ANTI_STATIC_CONFIG = {
  windowSec: 2.2,
  sampleIntervalSec: 0.08,
  stage1MinDispPx: 135,
  stage2MinDispPx: 160,
  stage3MinDispPx: 185,
  microStrafeRejectPx: 130,
  level1Threshold: 0.45,
  level2Threshold: 0.75,
  level3Threshold: 1.0,
  level1MaxLeadSec: 0.48,
  level1CooldownMult: 0.72,
  level2StrikeCooldownSec: 3.1,
  level3StrikeCooldownSec: 3.3,
  hostileZoneDurationSec: 3.5,
  spatialTelegraphSec: 0.8,
} as const;

export type AntiStaticTier = 0 | 1 | 2 | 3;

export function getRequiredDisplacementForStage(stageNumber: number): number {
  if (stageNumber >= 3) return ANTI_STATIC_CONFIG.stage3MinDispPx;
  if (stageNumber === 2) return ANTI_STATIC_CONFIG.stage2MinDispPx;
  return ANTI_STATIC_CONFIG.stage1MinDispPx;
}

export function getAntiStaticTier(player: PlayerEntity, stageNumber = 1): AntiStaticTier {
  const p = player.pressureLevel ?? 0;
  if (p >= ANTI_STATIC_CONFIG.level3Threshold && stageNumber >= 2) return 3;
  if (p >= ANTI_STATIC_CONFIG.level2Threshold) return 2;
  if (p >= ANTI_STATIC_CONFIG.level1Threshold) return 1;
  return 0;
}

export function resetAntiStaticState(player: PlayerEntity): void {
  player.displacementHistory = [];
  player.pressureLevel = 0;
  player.lockOnProgress = 0;
  player.shieldRegenBlockedTimer = 0;
  player.antiStaticStrikeCd = 0;
  player.sustainedFireSec = 0;
  player.coverLingerSec = 0;
  player.sameSpotShotCount = 0;
}

/**
 * Computes real net displacement AND spatial bounding diameter over the sliding 2.2s window.
 * Micro-strafing in circles < 130px produces both low net displacement and low bounding span,
 * so it NEVER resets anti-static pressure.
 */
export function computeWindowDisplacement(player: PlayerEntity): {
  netDisp: number;
  spanPx: number;
  windowAge: number;
} {
  const hist = player.displacementHistory;
  if (!hist || hist.length < 2) {
    return { netDisp: 0, spanPx: 0, windowAge: 0 };
  }
  const oldest = hist[0];
  const newest = hist[hist.length - 1];
  const netDisp = Math.hypot(newest.x - oldest.x, newest.y - oldest.y);
  let minX = oldest.x;
  let maxX = oldest.x;
  let minY = oldest.y;
  let maxY = oldest.y;
  for (let i = 1; i < hist.length; i++) {
    const pt = hist[i];
    if (pt.x < minX) minX = pt.x;
    if (pt.x > maxX) maxX = pt.x;
    if (pt.y < minY) minY = pt.y;
    if (pt.y > maxY) maxY = pt.y;
  }
  const spanPx = Math.hypot(maxX - minX, maxY - minY);
  return { netDisp, spanPx, windowAge: newest.t - oldest.t };
}

/** Updates observable firing/pocket habit telemetry (no inventory/stat spying). */
export function recordPlayerShotHabit(player: PlayerEntity, x: number, y: number): void {
  player.sustainedFireSec = Math.min(4.0, (player.sustainedFireSec ?? 0) + 0.38);
  const lx = player.lastShotOriginX;
  const ly = player.lastShotOriginY;
  if (lx !== undefined && ly !== undefined && Math.hypot(x - lx, y - ly) < 55) {
    player.sameSpotShotCount = Math.min(8, (player.sameSpotShotCount ?? 0) + 1);
    if (player.sameSpotShotCount >= 3) {
      player.pressureLevel = Math.min(1.0, (player.pressureLevel ?? 0) + 0.045);
    }
  } else {
    player.sameSpotShotCount = 1;
    player.lastShotOriginX = x;
    player.lastShotOriginY = y;
  }
}

/**
 * Updates a player's sliding-window displacement history, 3-level anti-static pressure,
 * regenerative shield block timer, and triggers Level 2 / Level 3 spatial punishments.
 */
export function updateAntiStaticForPlayer(
  world: World,
  player: PlayerEntity,
  dt: number,
  allowSpatialPunishment: boolean,
): void {
  if ((player.critManaRefundIcdTimer ?? 0) > 0) {
    player.critManaRefundIcdTimer = Math.max(0, (player.critManaRefundIcdTimer ?? 0) - dt);
  }
  if ((player.shieldRegenBlockedTimer ?? 0) > 0) {
    player.shieldRegenBlockedTimer = Math.max(0, (player.shieldRegenBlockedTimer ?? 0) - dt);
  }
  if ((player.antiStaticStrikeCd ?? 0) > 0) {
    player.antiStaticStrikeCd = Math.max(0, (player.antiStaticStrikeCd ?? 0) - dt);
  }
  if ((player.sustainedFireSec ?? 0) > 0) {
    player.sustainedFireSec = Math.max(0, (player.sustainedFireSec ?? 0) - dt * 0.72);
  }

  if (player.hp <= 0 || isLineAsleep(world)) {
    resetAntiStaticState(player);
    return;
  }

  const now = world.roomElapsedTime;
  const hist = (player.displacementHistory ??= []);
  const lastSample = hist.length > 0 ? hist[hist.length - 1] : null;
  if (!lastSample || now - lastSample.t >= ANTI_STATIC_CONFIG.sampleIntervalSec || now < lastSample.t) {
    if (lastSample && now < lastSample.t) {
      hist.length = 0;
    }
    hist.push({ t: now, x: player.x, y: player.y });
  } else {
    // Keep newest coordinates current without bloating array
    lastSample.x = player.x;
    lastSample.y = player.y;
  }

  const cutoff = now - ANTI_STATIC_CONFIG.windowSec;
  while (hist.length > 2 && hist[0].t < cutoff) {
    hist.shift();
  }

  const stage = Math.max(1, world.room.floorNumber);
  const reqDisp = getRequiredDisplacementForStage(stage);
  const { netDisp, spanPx, windowAge } = computeWindowDisplacement(player);

  // Genuine relocation requires either net displacement >= reqDisp OR sweeping beyond micro-strafe span
  const genuinelyRelocated =
    netDisp >= reqDisp || (spanPx >= reqDisp * 1.15 && netDisp >= ANTI_STATIC_CONFIG.microStrafeRejectPx * 0.78);

  // Check if player is hugging cover obstacles closely
  let nearObstacle = false;
  for (let i = 0; i < world.room.obstacles.length; i++) {
    const ob = world.room.obstacles[i];
    const cx = Math.max(ob.x, Math.min(player.x, ob.x + ob.w));
    const cy = Math.max(ob.y, Math.min(player.y, ob.y + ob.h));
    if (Math.hypot(player.x - cx, player.y - cy) <= player.radius + 32) {
      nearObstacle = true;
      break;
    }
  }
  player.coverLingerSec = nearObstacle && !genuinelyRelocated
    ? Math.min(5, (player.coverLingerSec ?? 0) + dt)
    : Math.max(0, (player.coverLingerSec ?? 0) - dt * 1.5);

  if (genuinelyRelocated) {
    player.pressureLevel = Math.max(0, (player.pressureLevel ?? 0) - dt * 0.62);
  } else if (windowAge >= 0.75 || hist.length >= 10) {
    const confinementRatio = Math.max(0, 1 - netDisp / Math.max(1, reqDisp));
    const coverAccel = (player.coverLingerSec ?? 0) > 1.6 ? 1.22 : 1.0;
    const rampRate = (0.32 + confinementRatio * 0.24) * coverAccel;
    player.pressureLevel = Math.min(1.0, (player.pressureLevel ?? 0) + rampRate * dt);
  }

  // Smooth diegetic reticle lock-on progress
  player.lockOnProgress = +(player.pressureLevel ?? 0).toFixed(3);

  // Level 1 (>= 0.45): pause regenerative shield recovery immediately
  if ((player.pressureLevel ?? 0) >= ANTI_STATIC_CONFIG.level1Threshold) {
    player.shieldRegenBlockedTimer = Math.max(player.shieldRegenBlockedTimer ?? 0, 0.35);
  }

  if (!allowSpatialPunishment || world.livingEnemyCount() <= 0) return;

  const tier = getAntiStaticTier(player, stage);
  if ((tier === 2 || tier === 3) && (player.antiStaticStrikeCd ?? 0) <= 0) {
    triggerAntiStaticSpatialPunishment(world, player, tier);
  }
}

/**
 * Triggers Level 2 (single precision mortar or short purge laser leaving a 3.5s hostile zone)
 * or Level 3 (coordinated twin scissor punishment cutting lateral escape while leaving a dash corridor).
 */
export function triggerAntiStaticSpatialPunishment(
  world: World,
  player: PlayerEntity,
  tier: 2 | 3,
): void {
  const wall = ARENA_CONFIG.wallThickness + 46;
  const clampX = (v: number): number => Math.max(wall, Math.min(world.room.width - wall, v));
  const clampY = (v: number): number => Math.max(wall, Math.min(world.room.height - wall, v));
  const px = clampX(player.x);
  const py = clampY(player.y);

  if (tier === 3) {
    // Twin scissor punishment perpendicular to player facing/movement, leaving forward/back dash escape
    const axis = Math.hypot(player.vx, player.vy) > 25 ? Math.atan2(player.vy, player.vx) : player.aimAngle;
    const perp = axis + Math.PI * 0.5;
    const offA = { x: clampX(px + Math.cos(perp) * 76), y: clampY(py + Math.sin(perp) * 76) };
    const offB = { x: clampX(px - Math.cos(perp) * 76), y: clampY(py - Math.sin(perp) * 76) };

    world.spawnMortarTelegraph(
      offA.x,
      offA.y,
      62,
      ANTI_STATIC_CONFIG.spatialTelegraphSec,
      1,
      HEAVY_TELEGRAPH_PALETTE.crimson,
      'fire',
      false,
    );
    world.spawnMortarTelegraph(
      offB.x,
      offB.y,
      62,
      ANTI_STATIC_CONFIG.spatialTelegraphSec + 0.16,
      1,
      HEAVY_TELEGRAPH_PALETTE.gold,
      'fire',
      false,
    );
    world.spawnFloatingText(px, py - 42, '⌖ FIJACIÓN CRÍTICA · ¡MUÉVETE!', HEAVY_TELEGRAPH_PALETTE.crimson, 'warning', 1.06);
    player.antiStaticStrikeCd = ANTI_STATIC_CONFIG.level3StrikeCooldownSec;
    return;
  }

  // Level 2: alternate precision mortar OR short sweeping laser bar leaving 3.5s fire zone
  if (world.rngs.ai.chance(0.55)) {
    world.spawnMortarTelegraph(
      px,
      py,
      66,
      ANTI_STATIC_CONFIG.spatialTelegraphSec,
      1,
      '#f97316',
      'fire',
      false,
    );
  } else {
    const ang = player.aimAngle + Math.PI * 0.5;
    const halfLen = 145;
    if (world.bossBeams.length < 12) {
      world.bossBeams.push({
        id: world.allocId(),
        x1: clampX(px - Math.cos(ang) * halfLen),
        y1: clampY(py - Math.sin(ang) * halfLen),
        x2: clampX(px + Math.cos(ang) * halfLen),
        y2: clampY(py + Math.sin(ang) * halfLen),
        width: 22,
        timer: ANTI_STATIC_CONFIG.spatialTelegraphSec,
        maxTimer: ANTI_STATIC_CONFIG.spatialTelegraphSec,
        damage: 1,
        color: HEAVY_TELEGRAPH_PALETTE.gold,
        label: 'Barrido Anti-Estático',
        spawnZoneKind: 'fire',
      });
    }
  }
  world.spawnFloatingText(px, py - 38, '⌖ POSICIÓN FIJADA', '#fbbf24', 'warning', 0.96);
  player.antiStaticStrikeCd = ANTI_STATIC_CONFIG.level2StrikeCooldownSec;
}

/** Returns predictive lead time cap (0.15s base -> up to 0.48s at Level 1+). */
export function getAntiStaticLeadSec(player: PlayerEntity): number {
  const p = player.pressureLevel ?? 0;
  if (p >= ANTI_STATIC_CONFIG.level1Threshold) {
    return ANTI_STATIC_CONFIG.level1MaxLeadSec;
  }
  return +(0.14 + (p / ANTI_STATIC_CONFIG.level1Threshold) * 0.24).toFixed(3);
}

/** Returns enemy attack cooldown tightening factor (1.0 -> 0.72 at Level 1+). */
export function getAntiStaticCadenceMult(player: PlayerEntity): number {
  const p = player.pressureLevel ?? 0;
  if (p >= ANTI_STATIC_CONFIG.level1Threshold) {
    return ANTI_STATIC_CONFIG.level1CooldownMult;
  }
  return +(1 - (p / ANTI_STATIC_CONFIG.level1Threshold) * (1 - ANTI_STATIC_CONFIG.level1CooldownMult)).toFixed(3);
}
