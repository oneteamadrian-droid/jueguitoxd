import type { EnemyEntity } from '../../../core/types';
import type { World } from '../../../core/World';
import type { BossArchetypeConfig, BossAttackKind } from '../../../data/bosses';
import {
  createBossPatternModule,
  spawnBossAddCapped,
  spawnBossMortarCapped,
  spawnBossOrb,
  spawnBossPoisonPool,
  type BossAttackHandler,
} from './bossPatternShared';

export type NecroticHiveAttack = Extract<BossAttackKind, `hive_${string}`>;

function fireHiveSpiralWave(world: World, e: EnemyEntity, cfg: BossArchetypeConfig, step: number): void {
  const offset = step * 0.32 + world.roomElapsedTime * 0.9;
  for (let k = 0; k < 10; k++) {
    const a = offset + (k * Math.PI * 2) / 10;
    spawnBossOrb(
      world,
      e.x + Math.cos(a) * (e.radius + 8),
      e.y + Math.sin(a) * (e.radius + 8),
      a,
      265 + step * 20,
      7,
      2.6,
      step % 2 === 0 ? cfg.accentColor : cfg.sigilColor,
    );
  }
}

function makeHiveSummonHandler(isVolatile: boolean): BossAttackHandler {
  return {
    windup({ boss }) {
      boss.bossTelegraphKind = 'summon';
      boss.telegraphDuration = 0.62;
    },
    release({ world, boss, cfg }) {
      const spawnedA = spawnBossAddCapped(
        world,
        'swarmer',
        boss.x - 105,
        boss.y + 18,
        isVolatile ? 0.6 : 0.68,
        isVolatile ? 'voltaic' : undefined,
      );
      const spawnedB = spawnBossAddCapped(
        world,
        isVolatile ? 'zigzag' : 'swarmer',
        boss.x + 105,
        boss.y + 18,
        isVolatile ? 0.55 : 0.68,
        isVolatile ? 'voltaic' : undefined,
      );
      if (!spawnedA && !spawnedB) {
        for (let k = 0; k < 8; k++) {
          const a = (k * Math.PI * 2) / 8;
          spawnBossOrb(
            world,
            boss.x + Math.cos(a) * (boss.radius + 8),
            boss.y + Math.sin(a) * (boss.radius + 8),
            a,
            275,
            7,
            2.4,
            cfg.accentColor,
          );
        }
      }
      world.spawnShockwave(boss.x, boss.y, 130, cfg.accentColor, 0.36);
      world.bus.emit('enemyAttack', { enemyId: boss.id, archetype: 'boss', x: boss.x, y: boss.y, variant: 'summon' });
      boss.attackState = 'recovery';
      boss.attackTimer = 0.6;
    },
  };
}

export const necroticHivePatterns = createBossPatternModule<NecroticHiveAttack>({
  hive_spore_arc: {
    windup({ boss }) {
      boss.bossTelegraphKind = 'spores';
      boss.telegraphDuration = 0.56;
    },
    release({ world, boss, cfg }) {
      for (let k = -2; k <= 2; k++) {
        const a = boss.telegraphAngle + k * 0.22;
        spawnBossOrb(
          world,
          boss.x + Math.cos(a) * (boss.radius + 8),
          boss.y + Math.sin(a) * (boss.radius + 8),
          a,
          280,
          7.5,
          2.5,
          cfg.accentColor,
        );
      }
      for (const dist of [135, 240]) {
        const jitter = world.rngs.ai.range(-0.35, 0.35);
        spawnBossPoisonPool(
          world,
          boss.x + Math.cos(boss.telegraphAngle + jitter) * dist,
          boss.y + Math.sin(boss.telegraphAngle + jitter) * dist,
          64,
          3.4,
        );
      }
      world.bus.emit('enemyAttack', { enemyId: boss.id, archetype: 'boss', x: boss.x, y: boss.y, variant: 'spores' });
      boss.attackState = 'recovery';
      boss.attackTimer = 0.52;
    },
  },
  hive_summon_swarm: makeHiveSummonHandler(false),
  hive_volatile_nodes: makeHiveSummonHandler(true),
  hive_toxic_rain: {
    windup({ boss }) {
      boss.bossTelegraphKind = 'ring';
      boss.telegraphDuration = 0.56;
    },
    release({ world, boss, player, cfg }) {
      for (let s = 0; s < 4; s++) {
        const rx = player.x + world.rngs.ai.range(-170, 170);
        const ry = player.y + world.rngs.ai.range(-150, 150);
        spawnBossMortarCapped(
          world,
          rx,
          ry,
          64,
          1.04 + s * 0.14,
          cfg.accentColor,
          'poison',
          s === 0 && boss.isHeavyTelegraph,
        );
      }
      world.bus.emit('enemyAttack', {
        enemyId: boss.id,
        archetype: 'boss',
        x: boss.x,
        y: boss.y,
        variant: 'toxic_rain',
      });
      boss.attackState = 'recovery';
      boss.attackTimer = 0.58;
    },
  },
  hive_toxic_spiral: {
    windup({ boss }) {
      boss.bossTelegraphKind = 'spores';
      boss.telegraphDuration = 0.56;
    },
    release({ world, boss, cfg }) {
      boss.attackState = 'active';
      boss.attackTimer = 0.68;
      boss.bossSubStep = 2;
      fireHiveSpiralWave(world, boss, cfg, 0);
      world.spawnShockwave(boss.x, boss.y, 135, cfg.accentColor, 0.34);
      world.bus.emit('enemyAttack', { enemyId: boss.id, archetype: 'boss', x: boss.x, y: boss.y, variant: 'spiral' });
    },
    updateActive({ world, boss, cfg }) {
      boss.vx *= 0.86;
      boss.vy *= 0.86;
      if (boss.bossSubStep === 2 && boss.attackTimer <= 0.44) {
        boss.bossSubStep = 1;
        fireHiveSpiralWave(world, boss, cfg, 1);
      } else if (boss.bossSubStep === 1 && boss.attackTimer <= 0.22) {
        boss.bossSubStep = 0;
        fireHiveSpiralWave(world, boss, cfg, 2);
      }
      if (boss.attackTimer <= 0) {
        boss.attackState = 'recovery';
        boss.attackTimer = 0.5;
      }
    },
  },
  hive_splitting_spores: {
    windup({ boss }) {
      boss.bossTelegraphKind = 'spores';
      boss.telegraphDuration = 0.56;
    },
    release({ world, boss, player, cfg }) {
      // Fires 4 splitting triads (lead core + 2 angled daughter spores) + toxic mortar
      for (let k = 0; k < 4; k++) {
        const base = boss.telegraphAngle + (k - 1.5) * 0.36;
        spawnBossOrb(
          world,
          boss.x + Math.cos(base) * (boss.radius + 8),
          boss.y + Math.sin(base) * (boss.radius + 8),
          base,
          330,
          8,
          2.3,
          cfg.accentColor,
        );
        spawnBossOrb(
          world,
          boss.x + Math.cos(base - 0.14) * (boss.radius + 6),
          boss.y + Math.sin(base - 0.14) * (boss.radius + 6),
          base - 0.14,
          245,
          5.5,
          2.5,
          cfg.sigilColor,
        );
        spawnBossOrb(
          world,
          boss.x + Math.cos(base + 0.14) * (boss.radius + 6),
          boss.y + Math.sin(base + 0.14) * (boss.radius + 6),
          base + 0.14,
          245,
          5.5,
          2.5,
          cfg.sigilColor,
        );
      }
      spawnBossMortarCapped(
        world,
        player.x + world.rngs.ai.range(-90, 90),
        player.y + world.rngs.ai.range(-90, 90),
        62,
        1.05,
        cfg.accentColor,
        'poison',
      );
      world.bus.emit('enemyAttack', { enemyId: boss.id, archetype: 'boss', x: boss.x, y: boss.y, variant: 'spores' });
      boss.attackState = 'recovery';
      boss.attackTimer = 0.5;
    },
  },
});
