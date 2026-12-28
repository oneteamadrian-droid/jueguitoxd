import { ARENA_CONFIG } from '../../../core/config';
import { pointInsideObstacles } from '../../../core/room/roomGeometry';
import type {
  BossBeamTelegraph,
  EliteAffixId,
  EnemyArchetype,
  EnemyEntity,
  PlayerEntity,
} from '../../../core/types';
import type { World } from '../../../core/World';
import { findSafeArenaPosition } from '../../../core/world/worldGeometry';
import type { BossArchetypeConfig, BossAttackKind } from '../../../data/bosses';
import { ENCOUNTER_CONSTANTS } from '../../../data/encounters';
import { createEnemy } from '../../../entities/Enemy';
import {
  applyBossHeavyWindupIfSignature,
  HEAVY_TELEGRAPH_FLOORS,
  HEAVY_TELEGRAPH_PALETTE,
} from '../stageEscalation';

export const MAX_BOSS_BEAMS = 12;
export const MAX_BOSS_MORTARS = 12;
export const MAX_BOSS_STATUS_ZONES = 8;

export interface BossWindupContext {
  readonly world: World;
  readonly boss: EnemyEntity;
  readonly player: PlayerEntity;
  readonly cfg: BossArchetypeConfig;
  readonly attack: BossAttackKind;
  readonly angleToPlayer: number;
}

export interface BossReleaseContext {
  readonly world: World;
  readonly boss: EnemyEntity;
  readonly player: PlayerEntity;
  readonly cfg: BossArchetypeConfig;
  readonly attack: BossAttackKind;
  readonly chillMult: number;
}

export interface BossActiveContext {
  readonly world: World;
  readonly boss: EnemyEntity;
  readonly player: PlayerEntity;
  readonly cfg: BossArchetypeConfig;
  readonly attack: BossAttackKind;
  readonly dt: number;
}

export interface BossAttackHandler {
  readonly windup: (ctx: BossWindupContext) => void;
  readonly release: (ctx: BossReleaseContext) => void;
  readonly updateActive?: (ctx: BossActiveContext) => void;
}

export interface BossPatternModule {
  readonly windup: (ctx: BossWindupContext) => void;
  readonly release: (ctx: BossReleaseContext) => void;
  readonly updateActive: (ctx: BossActiveContext) => void;
}

export function defaultUpdateBossActive(e: EnemyEntity): void {
  e.vx *= 0.86;
  e.vy *= 0.86;
  if (e.attackTimer <= 0) {
    e.attackState = 'recovery';
    e.attackTimer = 0.5;
  }
}

export function createBossPatternModule<A extends BossAttackKind>(
  handlers: Readonly<Record<A, BossAttackHandler>>,
): BossPatternModule {
  const table = handlers as Readonly<Partial<Record<BossAttackKind, BossAttackHandler>>>;
  return Object.freeze({
    windup(ctx: BossWindupContext): void {
      table[ctx.attack]?.windup(ctx);
    },
    release(ctx: BossReleaseContext): void {
      table[ctx.attack]?.release(ctx);
    },
    updateActive(ctx: BossActiveContext): void {
      const handler = table[ctx.attack];
      if (handler?.updateActive) {
        handler.updateActive(ctx);
      } else {
        defaultUpdateBossActive(ctx.boss);
      }
    },
  });
}

/** Finalizes boss windup timer, applies Phase 2/3 heavy 2-HP fairness floors, and emits telegraph event. */
export function finalizeBossWindup(world: World, e: EnemyEntity, attack: BossAttackKind): void {
  applyBossHeavyWindupIfSignature(world, e, attack);
  e.attackTimer = e.telegraphDuration;
  world.bus.emit('enemyTelegraph', {
    enemyId: e.id,
    archetype: 'boss',
    x: e.x,
    y: e.y,
    isHeavy: e.isHeavyTelegraph,
  });
}

export function clampArenaPos(
  world: World,
  x: number,
  y: number,
  margin = ARENA_CONFIG.wallThickness + 56,
): { x: number; y: number } {
  const cx = Math.max(margin, Math.min(world.room.width - margin, x));
  const cy = Math.max(margin, Math.min(world.room.height - margin, y));
  const solids = [...world.room.wallBlocks, ...world.room.obstacles];
  if (solids.length > 0 && pointInsideObstacles(cx, cy, 24, solids)) {
    return findSafeArenaPosition(world.room, cx, cy, 28, {
      x: world.room.width * 0.5,
      y: world.room.height * 0.5,
    });
  }
  return { x: cx, y: cy };
}

export function countNonBossLivingAdds(world: World): number {
  let count = 0;
  for (let i = 0; i < world.enemies.length; i++) {
    const en = world.enemies[i];
    if (!en.dying && !en.isBoss) count += 1;
  }
  return count;
}

export function spawnBossOrb(
  world: World,
  x: number,
  y: number,
  angle: number,
  speed: number,
  radius: number,
  maxLife: number,
  color: string,
): void {
  world.spawnProjectile({
    owner: 'enemy',
    kind: 'boss_orb',
    x,
    y,
    vx: Math.cos(angle) * speed,
    vy: Math.sin(angle) * speed,
    radius,
    damage: 1,
    maxLife,
    pierceLeft: 0,
    color,
    fromBoss: true,
  });
}

export function spawnBossBeam(
  world: World,
  params: Omit<BossBeamTelegraph, 'id' | 'maxTimer'>,
): void {
  if (world.bossBeams.length >= MAX_BOSS_BEAMS) {
    world.bossBeams.shift();
  }
  const heavy = Boolean(params.isHeavyTelegraph || params.damage >= 2);
  const timer = heavy ? Math.max(HEAVY_TELEGRAPH_FLOORS.aoeImpactSec, params.timer) : params.timer;
  world.bossBeams.push({
    id: world.allocId(),
    ...params,
    timer,
    maxTimer: timer,
    damage: heavy ? 2 : params.damage,
    color: heavy ? HEAVY_TELEGRAPH_PALETTE.crimson : params.color,
    isHeavyTelegraph: heavy,
    fromBoss: true,
  });
}

export function spawnBossMortarCapped(
  world: World,
  x: number,
  y: number,
  radius: number,
  duration: number,
  color: string,
  spawnZoneKind?: 'cryo' | 'poison' | 'fire',
  heavy = false,
): void {
  if (world.mortarTelegraphs.length >= MAX_BOSS_MORTARS) return;
  const pt = clampArenaPos(world, x, y, ARENA_CONFIG.wallThickness + 44);
  const finalDur = heavy ? Math.max(HEAVY_TELEGRAPH_FLOORS.aoeImpactSec, duration) : duration;
  world.mortarTelegraphs.push({
    id: world.allocId(),
    x: pt.x,
    y: pt.y,
    radius,
    timer: finalDur,
    maxTimer: finalDur,
    damage: heavy ? 2 : 1,
    color: heavy ? HEAVY_TELEGRAPH_PALETTE.crimson : color,
    spawnZoneKind,
    isHeavyTelegraph: heavy,
    fromBoss: true,
  });
}

export function spawnBossPoisonPool(
  world: World,
  x: number,
  y: number,
  radius: number,
  life: number,
): void {
  if (world.statusZones.length >= MAX_BOSS_STATUS_ZONES) {
    world.statusZones.shift();
  }
  const pt = clampArenaPos(world, x, y, ARENA_CONFIG.wallThickness + 42);
  world.statusZones.push({
    id: world.allocId(),
    kind: 'poison',
    x: pt.x,
    y: pt.y,
    radius,
    life,
    maxLife: life,
  });
}

export function spawnBossAddCapped(
  world: World,
  archetype: Exclude<EnemyArchetype, 'boss'>,
  x: number,
  y: number,
  hpMult = 0.65,
  eliteAffix?: EliteAffixId,
): boolean {
  if (
    countNonBossLivingAdds(world) >= ENCOUNTER_CONSTANTS.maxBossAddsAlive ||
    world.livingEnemyCount() >= ENCOUNTER_CONSTANTS.maxRoomEnemiesCap
  ) {
    return false;
  }
  const pt = clampArenaPos(world, x, y, ARENA_CONFIG.wallThickness + 52);
  const add = createEnemy(world.allocId(), archetype, pt, world.room.roomNumber, world.rngs.ai, {
    playerCount: world.playerCount,
    eliteAffix,
  });
  add.maxHp = Math.max(18, Math.round(add.maxHp * hpMult));
  add.hp = add.maxHp;
  add.shield = 0;
  add.maxShield = 0;
  world.enemies.push(add);
  world.spawnParticles(pt.x, pt.y, '#a3e635', 10, 150, [2, 4]);
  return true;
}
