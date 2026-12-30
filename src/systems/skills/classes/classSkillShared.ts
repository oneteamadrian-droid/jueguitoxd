/**
 * Shared contract and deterministic primitives for Active Class Skill [Q] executors.
 * Headless-safe (zero DOM dependencies).
 */
import { ARENA_CONFIG } from '../../../core/config';
import type { ClassSkillModifiers } from '../../../core/rpg/rpgClasses';
import type { ClassSkillZoneEntity, EnemyEntity, PlayerEntity } from '../../../core/types';
import type { World } from '../../../core/World';

/** Four people with their skill and their tool out. */
export const MAX_CLASS_ZONES = 14;

export interface ClassSkillContext {
  readonly world: World;
  readonly player: PlayerEntity;
  readonly mods: ClassSkillModifiers;
  readonly cooldown: number;
  readonly elemScale: number;
  readonly overflowRadMult: number;
  readonly aimWorldX?: number;
  readonly aimWorldY?: number;
}

export type ClassSkillExecutor = (ctx: ClassSkillContext) => void;

export function clampClassSkillTarget(
  world: World,
  x: number,
  y: number,
): { x: number; y: number } {
  const m = ARENA_CONFIG.wallThickness + 28;
  return {
    x: Math.max(m, Math.min(world.room.width - m, x)),
    y: Math.max(m, Math.min(world.room.height - m, y)),
  };
}

export function pushClassZone(
  world: World,
  zone: Omit<ClassSkillZoneEntity, 'id'>,
): ClassSkillZoneEntity {
  if (world.classSkillZones.length >= MAX_CLASS_ZONES) {
    world.classSkillZones.shift();
  }
  const ent: ClassSkillZoneEntity = { id: world.allocId(), ...zone };
  world.classSkillZones.push(ent);
  return ent;
}

export function resolveAimTarget(
  world: World,
  player: PlayerEntity,
  maxRange: number,
  aimX?: number,
  aimY?: number,
): { x: number; y: number } {
  let tx =
    aimX !== undefined && Number.isFinite(aimX)
      ? aimX
      : player.x + Math.cos(player.aimAngle) * Math.min(180, maxRange);
  let ty =
    aimY !== undefined && Number.isFinite(aimY)
      ? aimY
      : player.y + Math.sin(player.aimAngle) * Math.min(180, maxRange);
  const dx = tx - player.x;
  const dy = ty - player.y;
  const dist = Math.hypot(dx, dy);
  if (dist > maxRange) {
    tx = player.x + (dx / dist) * maxRange;
    ty = player.y + (dy / dist) * maxRange;
  }
  return clampClassSkillTarget(world, tx, ty);
}

export function findHighestHpLivingEnemy(world: World): EnemyEntity | null {
  let target: EnemyEntity | null = null;
  for (const e of world.enemies) {
    if (!e.dying && (!target || e.hp > target.hp)) {
      target = e;
    }
  }
  return target;
}

export function emitClassAbilityUsed(
  world: World,
  x: number,
  y: number,
  converted: number,
): void {
  world.bus.emit('abilityUsed', { x, y, converted });
}
