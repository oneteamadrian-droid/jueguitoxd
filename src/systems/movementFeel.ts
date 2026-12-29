/**
 * Weighty Movement Feel (`movementFeel.ts`):
 * Pure deterministic locomotion inertia, boot-plant braking, dash landing settle,
 * and dash chain exertion tracking. Never alters base moveSpeed, dashCooldown, or saves.
 */
import type { PlayerEntity } from '../core/types';
import type { World } from '../core/World';
import { getVfxRng } from '../core/world/worldVfx';
import { FIGURE_HEX } from '../data/visualPalette';

export const MOVEMENT_FEEL = {
  /** Crisp launch traction so control never feels sluggish. */
  accelRate: 16.5,
  /** Grounded half-step braking inertia when releasing movement keys. */
  brakeRate: 11.2,
  /** Quick boot-bite when reversing direction at speed. */
  turnBrakeRate: 14.0,
  /** Speed threshold above which sharp stops or reversals kick concrete dust. */
  skidDustSpeedPx: 145,
  /** Brief tactile settle after a dash finishes (visual squash + skid dust). */
  dashLandSec: 0.09,
  /** Consecutive dashes inside this window build exertion (0..3). */
  dashChainWindowSec: 2.6,
  /** 3rd consecutive dash extends cooldown to punish dash-spam while 1st and 2nd stay snappy. */
  thirdDashCooldownMult: 1.55,
  /** Brief exposed recovery window after the 3rd consecutive dash. */
  thirdDashExposedSec: 0.55,
  /** Brief movement drag while recovering from 3rd-dash exposure. */
  thirdDashRecoverySpeedMult: 0.76,
  /** Stamina/MP fatigue cost paid on the 3rd consecutive dash (never blocks the dash). */
  thirdDashFatigueMana: 10,
  /** Walk distance (px) between subtle grounded footstep dust puffs. */
  stepDustStridePx: 68,
} as const;

export interface MovementFeelRuntime {
  dashChain: number;
  dashChainDecaySec: number;
  dashLandTimer: number;
  /** Remaining exposed recovery seconds after a 3rd consecutive dash. */
  dashExposedTimer: number;
  /** Readable exposed-recovery flag for `heroGaugeLayer.ts` and HUD. */
  dashExposed: boolean;
  wasDashing: boolean;
  stepDustAccum: number;
  skidDustCooldown: number;
  bracedAim: boolean;
}

export function createMovementFeelRuntime(): MovementFeelRuntime {
  return {
    dashChain: 0,
    dashChainDecaySec: 0,
    dashLandTimer: 0,
    dashExposedTimer: 0,
    dashExposed: false,
    wasDashing: false,
    stepDustAccum: 0,
    skidDustCooldown: 0,
    bracedAim: false,
  };
}

export function getMovementFeelRuntime(world: World, slot: number): MovementFeelRuntime {
  let rt = world.runtime.movementFeelBySlot[slot];
  if (!rt) {
    rt = createMovementFeelRuntime();
    world.runtime.movementFeelBySlot[slot] = rt;
  }
  return rt;
}

export interface InertiaStepResult {
  readonly vx: number;
  readonly vy: number;
  readonly brakingSkid: boolean;
}

/**
 * Pure asymmetric acceleration / braking step:
 * Responsive start-up, grounded half-step deceleration, and direction-reversal bite.
 */
export function stepMovementInertia(
  vx: number,
  vy: number,
  targetVx: number,
  targetVy: number,
  dt: number,
): InertiaStepResult {
  const safeDt = Math.max(0, dt);
  const curSpeed = Math.hypot(vx, vy);
  const targetSpeed = Math.hypot(targetVx, targetVy);
  const stopping = targetSpeed < 8;
  const reversing =
    !stopping &&
    curSpeed > MOVEMENT_FEEL.skidDustSpeedPx &&
    (vx * targetVx + vy * targetVy) / (curSpeed * targetSpeed) < -0.25;

  const rate = stopping
    ? MOVEMENT_FEEL.brakeRate
    : reversing
      ? MOVEMENT_FEEL.turnBrakeRate
      : MOVEMENT_FEEL.accelRate;
  const blend = 1 - Math.exp(-rate * safeDt);
  let nextVx = vx + (targetVx - vx) * blend;
  let nextVy = vy + (targetVy - vy) * blend;

  if (stopping && Math.hypot(nextVx, nextVy) < 4) {
    nextVx = 0;
    nextVy = 0;
  }

  const brakingSkid = (stopping && curSpeed > MOVEMENT_FEEL.skidDustSpeedPx) || reversing;
  return { vx: nextVx, vy: nextVy, brakingSkid };
}

/** Records dash launch exertion for tactile chain pacing (1 & 2 snappy -> 3rd exposed recovery). */
export function recordDashLaunchFeel(world: World, player: PlayerEntity): MovementFeelRuntime {
  const rt = getMovementFeelRuntime(world, player.slot);
  rt.dashChain = Math.min(3, rt.dashChain + 1);
  rt.dashChainDecaySec = MOVEMENT_FEEL.dashChainWindowSec;
  rt.wasDashing = true;
  if (rt.dashChain >= 3) {
    rt.dashExposedTimer = MOVEMENT_FEEL.thirdDashExposedSec;
    rt.dashExposed = true;
  }
  return rt;
}

/** Advances tactile landing settle, boot-skid dust, 3rd-dash exposure recovery, and exertion decay. */
export function stepPlayerWeightFeedback(
  world: World,
  player: PlayerEntity,
  movedDist: number,
  brakingSkid: boolean,
  dt: number,
): void {
  const rt = getMovementFeelRuntime(world, player.slot);
  if (rt.skidDustCooldown > 0) rt.skidDustCooldown = Math.max(0, rt.skidDustCooldown - dt);
  if (rt.dashLandTimer > 0) rt.dashLandTimer = Math.max(0, rt.dashLandTimer - dt);
  if (player.dashTimer <= 0 && rt.dashExposedTimer > 0) {
    rt.dashExposedTimer = Math.max(0, rt.dashExposedTimer - dt);
  }
  rt.dashExposed = rt.dashExposedTimer > 0;
  if (rt.dashChainDecaySec > 0) {
    rt.dashChainDecaySec = Math.max(0, rt.dashChainDecaySec - dt);
    if (rt.dashChainDecaySec <= 0) rt.dashChain = 0;
  }

  // Detect exact dash finish for grounded landing settle & boot dust
  if (rt.wasDashing && player.dashTimer <= 0) {
    rt.wasDashing = false;
    rt.dashLandTimer = MOVEMENT_FEEL.dashLandSec;
    player.squashX = 1.14;
    player.squashY = 0.88;
    player.scaleX = player.squashX;
    player.scaleY = player.squashY;
    world.spawnDirectionalParticles(
      player.x,
      player.y + player.radius * 0.72,
      -player.dashDirX,
      -player.dashDirY,
      FIGURE_HEX.noiseRim,
      rt.dashChain >= 3 ? 6 : 4,
      95,
      0.7,
    );
  } else if (player.dashTimer > 0) {
    rt.wasDashing = true;
  }

  rt.bracedAim = player.trackingActive || (Math.hypot(player.vx, player.vy) < 35 && player.dashTimer <= 0);

  if (brakingSkid && rt.skidDustCooldown <= 0 && player.dashTimer <= 0) {
    rt.skidDustCooldown = 0.18;
    world.spawnDirectionalParticles(
      player.x,
      player.y + player.radius * 0.72,
      player.vx,
      player.vy,
      FIGURE_HEX.noiseRim,
      3,
      64,
      0.55,
    );
  }

  // Rhythmic grounded footstep dust puffs
  if (player.dashTimer <= 0 && movedDist > 0.5) {
    rt.stepDustAccum += movedDist;
    if (rt.stepDustAccum >= MOVEMENT_FEEL.stepDustStridePx) {
      rt.stepDustAccum -= MOVEMENT_FEEL.stepDustStridePx;
      const rng = getVfxRng(world);
      if (rng.chance(0.65)) {
        world.spawnParticles(player.x, player.y + player.radius * 0.74, FIGURE_HEX.noiseRim, 1, 32, [1.5, 2.5]);
      }
    }
  }
}
