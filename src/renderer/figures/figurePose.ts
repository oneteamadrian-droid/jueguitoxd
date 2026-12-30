/**
 * Poses of the painted characters: which one an entity is in, how many frames each has, and the numbers a figure
 * needs to draw it. Pure: poses read the simulation timers and never change them.
 */
import { FEEL } from '../../data/feel';
import type { EnemyEntity } from '../../core/types';

/** `strike` is the instant after a charge; `limp` is walking while hurt; `rest` is a Name that leaves in peace; `kneel` is a boss
 * without a piece or somebody maimed, down on one knee. */
export type FigurePose = 'idle' | 'move' | 'charge' | 'strike' | 'hit' | 'hurt' | 'kneel' | 'limp' | 'fall' | 'rest';

interface PoseTiming {
  readonly frames: number;
  /** Length of a loop; 0 means that the frame follows a progress from 0 to 1. */
  readonly loopSec: number;
}

/** `docs/art/VISUAL_BIBLE.md`, section 7. */
export const POSE_TIMING: Readonly<Record<FigurePose, PoseTiming>> = {
  idle: { frames: 4, loopSec: 0.8 },
  move: { frames: 6, loopSec: 0.5 },
  charge: { frames: 4, loopSec: 0 },
  strike: { frames: 1, loopSec: 0 },
  hit: { frames: 2, loopSec: 0 },
  hurt: { frames: 4, loopSec: 0.8 },
  kneel: { frames: 2, loopSec: 1 },
  limp: { frames: 6, loopSec: 0.6 },
  fall: { frames: 6, loopSec: 0 },
  rest: { frames: 6, loopSec: 0 },
};

export const HURT_HP_RATIO = 0.35;

export interface PoseState {
  readonly pose: FigurePose;
  /** Seconds for the looping poses, progress 0 to 1 for the others. */
  readonly clock: number;
}

const clamp01 = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);

export function walkPose(moving: boolean, hurt: boolean): FigurePose {
  if (hurt) return moving ? 'limp' : 'hurt';
  return moving ? 'move' : 'idle';
}

/** What the body of an enemy is doing. A charge wins over a hit: the warning must never disappear. */
export function resolveEnemyPose(e: EnemyEntity, clock: number): PoseState {
  if (e.dying) return { pose: 'fall', clock: 1 - clamp01(e.deathTimer / Math.max(0.01, e.maxDeathTimer)) };
  const channel = e.verbState?.channelTimer ?? 0;
  if (channel > 0) return { pose: 'charge', clock: 1 - clamp01(channel / Math.max(0.01, e.verbState?.channelDuration ?? channel)) };
  if (e.attackState === 'windup') return { pose: 'charge', clock: 1 - clamp01(e.attackTimer / Math.max(0.01, e.telegraphDuration)) };
  if (e.attackState === 'active') return { pose: 'strike', clock: 0 };
  if (e.hitFlashTimer > 0) return { pose: 'hit', clock: 1 - clamp01(e.hitFlashTimer / FEEL.hitFlash.enemySec) };
  // The same pack is one bake: the offset only keeps it out of step.
  const own = clock + e.id * 0.37;
  return { pose: walkPose(Math.hypot(e.vx, e.vy) > 22, e.hp <= e.maxHp * HURT_HP_RATIO), clock: own };
}

/** Numbers of one frame. Lengths in world px, angles in radians, the rest from 0 to 1 unless noted. */
export interface Motion {
  readonly pose: FigurePose;
  /** Phase of the loop or progress of the pose. */
  readonly t: number;
  /** -1 to 1. Chest of the living and cloth of everyone. */
  readonly breath: number;
  /** Step phase in radians; `stride` scales it and is 0 when standing. */
  readonly step: number;
  readonly stride: number;
  /** Body lift of the step. */
  readonly bob: number;
  readonly crouch: number;
  /** Forward is positive. */
  readonly lean: number;
  readonly wind: number;
  readonly strike: number;
  readonly recoil: number;
  readonly hurt: number;
  /** Down on one knee. Only the bosses and the maimed do it. */
  readonly kneel: number;
  readonly fall: number;
  /** Jump of a damaged recording, -1 to 1: 0 on most frames. Only the Noise uses it. */
  readonly twitch: number;
}

const TWITCH = [0, 0, 1, 0] as const;

export function motionOf(pose: FigurePose, t: number): Motion {
  const wave = Math.sin(t * Math.PI * 2);
  const moving = pose === 'move' || pose === 'limp';
  const hurt = pose === 'hurt' || pose === 'limp' || pose === 'kneel' ? 1 : 0;
  // The last frame of a fall is the body already down.
  const fall = pose === 'fall' || pose === 'rest' ? 1 - (1 - clamp01(t * 1.2)) ** 2 : 0;
  const wind = pose === 'charge' ? clamp01(0.25 + t) : 0;
  const strike = pose === 'strike' ? 1 : 0;
  const recoil = pose === 'hit' ? 1 - t * 0.7 : 0;
  return {
    pose,
    t,
    breath: moving ? 0 : wave,
    step: t * Math.PI * 2,
    stride: moving ? 1 - hurt * 0.3 : 0,
    bob: moving ? Math.abs(Math.cos(t * Math.PI * 2)) * 2.4 : 0,
    crouch: hurt * 6.5 + wind * 4 + recoil * 1.5,
    lean: (moving ? 0.12 : 0) + hurt * 0.26 - wind * 0.2 + strike * 0.24 - recoil * 0.22,
    wind,
    strike,
    recoil,
    hurt,
    kneel: pose === 'kneel' ? 1 : 0,
    fall,
    twitch: pose === 'idle' || pose === 'hurt' ? TWITCH[Math.floor(t * 4) % 4] * (hurt ? -1.4 : 1) : 0,
  };
}

/** Foot of a walking leg relative to its hip line: `side` 0 is the near leg, 1 the far one. */
export function footOf(m: Motion, side: 0 | 1, reach = 6, lift = 4): readonly [number, number] {
  const phase = m.step + side * Math.PI;
  return [Math.cos(phase) * reach * m.stride, -Math.max(0, Math.sin(phase)) * lift * m.stride];
}

/** Middle joint of a two-bone limb. `bend` 1 or -1 picks the side the knee or the elbow goes to. */
export function jointOf(ax: number, ay: number, bx: number, by: number, upper: number, lower: number, bend: number): readonly [number, number] {
  const dx = bx - ax;
  const dy = by - ay;
  const d = Math.max(0.01, Math.min(upper + lower - 0.01, Math.hypot(dx, dy)));
  const along = (upper * upper - lower * lower + d * d) / (2 * d);
  const off = Math.sqrt(Math.max(0, upper * upper - along * along)) * bend;
  const ux = dx / (Math.hypot(dx, dy) || 1);
  const uy = dy / (Math.hypot(dx, dy) || 1);
  return [ax + ux * along - uy * off, ay + uy * along + ux * off];
}
