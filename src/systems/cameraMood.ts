/**
 * Moment-Aware Camera Moods (`cameraMood.ts`, per `docs/design/SENSACION.md`):
 * - Exploration: medium zoom, gentle lead toward aim.
 * - Terror: closer and slower look-ahead (reveals what you hear gradually).
 * - Squad: medium, steady framing.
 * - Horde: wider framing so large waves read clearly.
 * - Breaking point: leans gently toward the wavering person/echo, or the truce, rather than the player.
 *
 * Iron rule: mood transitions are always gradual and NEVER advance while a dodgeable
 * attack is active (enemy windup, mortar/beam telegraph, or close incoming projectile).
 * Pure headless TypeScript (zero DOM, strictly deterministic).
 */
import type { Vec2 } from '../core/types';
import type { World } from '../core/World';
import { isEchoWavering } from './echoWavering';
import { getTruceFocus } from './truceState';
import { resolveRoomLightingMood } from '../renderer/layers/roomAtmosphere';

export type CameraMoodId = 'exploration' | 'terror' | 'squad' | 'horde' | 'breaking_point';

export interface CameraMoodTarget {
  readonly id: CameraMoodId;
  readonly zoomMult: number;
  readonly lookAheadWeight: number;
  readonly lookAheadRate: number;
  readonly focusX: number | null;
  readonly focusY: number | null;
  readonly focusPull: number;
}

export interface CameraMoodState {
  mood: CameraMoodId;
  zoomMult: number;
  lookAheadWeight: number;
  lookAheadRate: number;
  focusOffsetX: number;
  focusOffsetY: number;
  frozenByThreat: boolean;
}

export const CAMERA_MOOD_CONFIG = {
  transitionRate: 1.85,
  threatFreezeRadiusPx: 210,
  hordeEnemyThreshold: 12,
  terrorEnemyMax: 3,
} as const;

export function createCameraMoodState(): CameraMoodState {
  return {
    mood: 'exploration',
    zoomMult: 1.0,
    lookAheadWeight: 0.95,
    lookAheadRate: 8.0,
    focusOffsetX: 0,
    focusOffsetY: 0,
    frozenByThreat: false,
  };
}

export function resetCameraMoodState(state: CameraMoodState): void {
  state.mood = 'exploration';
  state.zoomMult = 1.0;
  state.lookAheadWeight = 0.95;
  state.lookAheadRate = 8.0;
  state.focusOffsetX = 0;
  state.focusOffsetY = 0;
  state.frozenByThreat = false;
}

/** True whenever an active threat requires dodging; camera mood must not shift mid-dodge. */
export function isDodgeableAttackActive(world: World): boolean {
  if (world.mortarTelegraphs.length > 0 || world.bossBeams.length > 0) return true;
  for (let i = 0; i < world.enemies.length; i++) {
    const e = world.enemies[i];
    if (!e.dying && (e.attackState === 'windup' || (e.verbState?.channelTimer ?? 0) > 0)) {
      return true;
    }
  }
  const me = world.getLocalPlayer();
  const rSq = CAMERA_MOOD_CONFIG.threatFreezeRadiusPx * CAMERA_MOOD_CONFIG.threatFreezeRadiusPx;
  let closeThreat = false;
  world.projectiles.forEachActive((p) => {
    if (closeThreat || p.owner !== 'enemy') return;
    const dx = p.x - me.x;
    const dy = p.y - me.y;
    if (dx * dx + dy * dy <= rSq) closeThreat = true;
  });
  return closeThreat;
}

function breakingPointAt(at: Vec2): CameraMoodTarget {
  return {
    id: 'breaking_point',
    zoomMult: 1.06,
    lookAheadWeight: 0.25,
    lookAheadRate: 4.5,
    focusX: at.x,
    focusY: at.y,
    focusPull: 0.34,
  };
}

/** Resolves the intended camera moment from live encounter state without mutating simulation. */
export function resolveCameraMoodTarget(world: World): CameraMoodTarget {
  // 1. Breaking point: a wavering named Echo holds the room's attention
  for (let i = 0; i < world.enemies.length; i++) {
    const e = world.enemies[i];
    if (!e.dying && isEchoWavering(e)) {
      return breakingPointAt(e);
    }
  }
  const truceFocus = getTruceFocus(world);
  if (truceFocus) return breakingPointAt(truceFocus);

  let living = 0;
  let hasBoss = false;
  for (let i = 0; i < world.enemies.length; i++) {
    const e = world.enemies[i];
    if (e.dying) continue;
    living += 1;
    if (e.isBoss) hasBoss = true;
  }

  if (living === 0 || world.room.isBonusRoom) {
    return {
      id: 'exploration',
      zoomMult: 1.0,
      lookAheadWeight: 0.95,
      lookAheadRate: 8.0,
      focusX: null,
      focusY: null,
      focusPull: 0,
    };
  }

  if (living >= CAMERA_MOOD_CONFIG.hordeEnemyThreshold || (hasBoss && living >= 6)) {
    return {
      id: 'horde',
      zoomMult: 0.92,
      lookAheadWeight: 0.62,
      lookAheadRate: 6.0,
      focusX: null,
      focusY: null,
      focusPull: 0,
    };
  }

  const lightingMood = resolveRoomLightingMood(world.room);
  const riftTouched = (world.runtime.crucible?.riftPressure ?? 0) > 0 || world.room.biomeId === 'void';
  if (!hasBoss && living <= CAMERA_MOOD_CONFIG.terrorEnemyMax && (lightingMood === 'dramatic' || riftTouched)) {
    return {
      id: 'terror',
      zoomMult: 1.05,
      lookAheadWeight: 0.52,
      lookAheadRate: 3.8,
      focusX: null,
      focusY: null,
      focusPull: 0,
    };
  }

  return {
    id: 'squad',
    zoomMult: 1.0,
    lookAheadWeight: 0.78,
    lookAheadRate: 7.0,
    focusX: null,
    focusY: null,
    focusPull: 0,
  };
}

/** Smoothly advances camera mood values; freezes during dodgeable attacks and flattens under reducedMotion. */
export function stepCameraMood(
  state: CameraMoodState,
  world: World,
  dtSec: number,
  isHub: boolean,
  reducedMotion: boolean,
): CameraMoodState {
  if (isHub || reducedMotion) {
    resetCameraMoodState(state);
    return state;
  }

  const frozen = isDodgeableAttackActive(world);
  state.frozenByThreat = frozen;
  if (frozen) return state;

  const target = resolveCameraMoodTarget(world);
  state.mood = target.id;
  const safeDt = Math.max(0, Math.min(0.1, Number.isFinite(dtSec) ? dtSec : 0));
  const blend = 1 - Math.exp(-CAMERA_MOOD_CONFIG.transitionRate * safeDt);

  state.zoomMult += (target.zoomMult - state.zoomMult) * blend;
  state.lookAheadWeight += (target.lookAheadWeight - state.lookAheadWeight) * blend;
  state.lookAheadRate += (target.lookAheadRate - state.lookAheadRate) * blend;

  const me = world.getLocalPlayer();
  const goalOffX = target.focusX !== null ? (target.focusX - me.x) * target.focusPull : 0;
  const goalOffY = target.focusY !== null ? (target.focusY - me.y) * target.focusPull : 0;
  state.focusOffsetX += (goalOffX - state.focusOffsetX) * blend;
  state.focusOffsetY += (goalOffY - state.focusOffsetY) * blend;
  if (Math.abs(state.focusOffsetX) < 0.05 && goalOffX === 0) state.focusOffsetX = 0;
  if (Math.abs(state.focusOffsetY) < 0.05 && goalOffY === 0) state.focusOffsetY = 0;

  return state;
}
