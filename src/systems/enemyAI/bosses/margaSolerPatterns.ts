/**
 * Marga Soler, La Pretoriana (`marga_soler`), at the threshold of the last room. A soldier with a pike: every blow comes
 * from her body or from the floor she hits. No projectiles and no beams, so her fight is about distance and patience.
 */
import type { EnemyEntity, PlayerEntity } from '../../../core/types';
import type { World } from '../../../core/World';
import type { BossArchetypeConfig, BossAttackKind } from '../../../data/bosses';
import { releaseExtraDash, setPunishRecovery } from './bossPatternMoves';
import { createBossPatternModule, spawnBossMortarCapped } from './bossPatternShared';

export type MargaSolerAttack = Extract<BossAttackKind, `marga_${string}`>;

const CHAINED_THRUSTS = 3;
const THRUST_SEC = 0.34;
/** Between two thrusts she stops and aims again: the gap is the way out. */
const AIM_SEC = 0.42;

const angleTo = (e: EnemyEntity, p: PlayerEntity): number => Math.atan2(p.y - e.y, p.x - e.x);

function brake(e: EnemyEntity, k: number): void {
  e.vx *= k;
  e.vy *= k;
}

/** The point of the pike travels along an arc in front of her, one side to the other. */
function sweepFloor(world: World, e: EnemyEntity, cfg: BossArchetypeConfig, angle: number, dir: number, reach: number): void {
  for (let i = 0; i < 5; i++) {
    const a = angle + dir * (-0.9 + i * 0.45);
    spawnBossMortarCapped(world, e.x + Math.cos(a) * reach, e.y + Math.sin(a) * reach, 56, 0.62 + i * 0.12, cfg.accentColor);
  }
}

/** The butt of the pike against the floor: everything beside her, with room to have stepped back. */
function strikeAround(world: World, e: EnemyEntity, cfg: BossArchetypeConfig, count: number, reach: number, sec: number): void {
  for (let i = 0; i < count; i++) {
    const a = e.telegraphAngle + (i * Math.PI * 2) / count;
    spawnBossMortarCapped(world, e.x + Math.cos(a) * reach, e.y + Math.sin(a) * reach, 60, sec, cfg.accentColor);
  }
}

export const margaSolerPatterns = createBossPatternModule<MargaSolerAttack>({
  marga_pike_thrust: {
    windup({ boss }) {
      boss.bossTelegraphKind = 'charge';
      boss.telegraphDuration = 0.6;
    },
    release({ world, boss, chillMult }) {
      releaseExtraDash(world, boss, chillMult, THRUST_SEC, 4.6);
    },
    updateActive({ boss }) {
      if (boss.attackTimer > 0) return;
      brake(boss, 0.2);
      boss.attackState = 'recovery';
      boss.attackTimer = 0.72;
    },
  },
  marga_pike_butt: {
    windup({ boss }) {
      boss.bossTelegraphKind = 'ring';
      boss.telegraphDuration = 0.5;
    },
    release({ world, boss, cfg }) {
      strikeAround(world, boss, cfg, 6, 104, 0.6);
      world.bus.emit('enemyAttack', { enemyId: boss.id, archetype: 'boss', x: boss.x, y: boss.y, variant: 'slam' });
      boss.attackState = 'recovery';
      boss.attackTimer = 0.78;
    },
  },
  marga_door_sweep: {
    windup({ boss }) {
      boss.bossTelegraphKind = 'triangle';
      boss.telegraphDuration = 0.54;
    },
    release({ world, boss, player, cfg }) {
      sweepFloor(world, boss, cfg, angleTo(boss, player), boss.bossPatternIndex % 2 === 0 ? 1 : -1, 158);
      world.bus.emit('enemyAttack', { enemyId: boss.id, archetype: 'boss', x: boss.x, y: boss.y, variant: 'slam' });
      boss.attackState = 'recovery';
      boss.attackTimer = 0.95;
    },
  },
  marga_triple_thrust: {
    windup({ boss }) {
      boss.bossTelegraphKind = 'charge';
      boss.telegraphDuration = 0.6;
    },
    release({ world, boss, chillMult }) {
      releaseExtraDash(world, boss, chillMult, THRUST_SEC + AIM_SEC, 4.4);
      boss.bossSubStep = CHAINED_THRUSTS;
    },
    updateActive({ world, boss, player }) {
      if (boss.attackTimer <= AIM_SEC) {
        brake(boss, 0.6);
        boss.angle = angleTo(boss, player);
        boss.telegraphAngle = boss.angle;
      }
      if (boss.attackTimer > 0) return;
      const left = boss.bossSubStep - 1;
      if (left <= 0) {
        setPunishRecovery(world, boss, 1.0);
        return;
      }
      releaseExtraDash(world, boss, 1, THRUST_SEC + AIM_SEC, 4.4);
      boss.bossSubStep = left;
    },
  },
  marga_hold_the_door: {
    windup({ boss }) {
      boss.bossTelegraphKind = 'seismic';
      boss.blinkTargetX = boss.x;
      boss.blinkTargetY = boss.y;
      boss.telegraphDuration = 0.66;
    },
    release({ world, boss, cfg }) {
      // Two rings, near and then far: whoever ran at the first is standing on the second.
      strikeAround(world, boss, cfg, 5, 96, 0.55);
      strikeAround(world, boss, cfg, 7, 214, 1.0);
      world.bus.emit('enemyAttack', { enemyId: boss.id, archetype: 'boss', x: boss.x, y: boss.y, variant: 'slam' });
      boss.attackState = 'recovery';
      boss.attackTimer = 1.1;
    },
  },
  marga_last_order: {
    windup({ boss }) {
      boss.bossTelegraphKind = 'charge';
      boss.telegraphDuration = 0.62;
    },
    release({ world, boss, chillMult }) {
      releaseExtraDash(world, boss, chillMult, 0.42, 4.9);
    },
    updateActive({ world, boss, player, cfg }) {
      if (boss.attackTimer > 0) return;
      brake(boss, 0.2);
      sweepFloor(world, boss, cfg, angleTo(boss, player), 1, 150);
      setPunishRecovery(world, boss, 1.15);
    },
  },
});
