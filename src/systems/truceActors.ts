/** What every part of the truce does with the soldiers it holds: how they walk, speak, are let go and die quietly. */
import type { EnemyEntity, Vec2 } from '../core/types';
import type { World } from '../core/World';
import { resolveCircleVsRect } from '../core/world/worldGeometry';
import { TRUCE_RULES as RULES } from '../data/truce';
import { getPalette } from '../data/visualPalette';
import { tryLeaveBeatingCorpse } from './corpseRising';
import { releaseAttackToken } from './enemyAI/enemyAITactics';
import { distance, isTruceHeld, TRUCE_EPSILON, type TruceRunState } from './truceState';

/** `clock` has reached `at`, forgiving the rounding of many small steps. */
export const reached = (clock: number, at: number): boolean => clock >= at - TRUCE_EPSILON;

/** A voice in the room. */
export function say(world: World, over: Vec2, text: string, seconds: number): void {
  world.spawnFloatingText(over.x, over.y - RULES.textOffsetY, text, getPalette(world.room.biomeId).ui, 'voice', 1.0, 0, seconds);
}

export function lookAt(e: EnemyEntity, at: Vec2): void {
  if (!e.truceHold) return;
  e.truceHold.faceX = at.x;
  e.truceHold.faceY = at.y;
}

export function moveTowards(e: EnemyEntity, to: Vec2, speed: number, dt: number): void {
  const left = distance(e, to);
  if (left < TRUCE_EPSILON) return;
  const step = Math.min(left, speed * dt);
  const ux = (to.x - e.x) / left;
  const uy = (to.y - e.y) / left;
  e.vx = ux * speed;
  e.vy = uy * speed;
  e.x = step === left ? to.x : e.x + ux * step;
  e.y = step === left ? to.y : e.y + uy * step;
}

export function collideWithRoom(world: World, e: Vec2 & { radius: number }): void {
  for (const rect of world.room.wallBlocks) resolveCircleVsRect(e, rect);
  for (const rect of world.room.obstacles) resolveCircleVsRect(e, rect);
}

export function release(e: EnemyEntity): void {
  delete e.truceHold;
  e.attackCooldown = Math.max(e.attackCooldown, RULES.releaseCooldownSec);
}

/** Everybody fights again. */
export function releaseAll(world: World, t: TruceRunState): void {
  for (const e of world.enemies) {
    if (isTruceHeld(e)) release(e);
    delete e.truceGrab;
  }
  t.phase = 'done';
}

/** A soldier dies in the arms of a Levantado: no score, no loot and no kill hooks. His body beats like any other. */
export function dieQuietly(world: World, e: EnemyEntity): void {
  delete e.truceHold;
  tryLeaveBeatingCorpse(world, e);
  releaseAttackToken(world, e);
  e.hp = 0;
  e.dying = true;
  e.deathTimer = e.maxDeathTimer;
}
