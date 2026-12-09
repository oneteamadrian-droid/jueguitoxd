import type { BossAttackKind } from '../../../data/bosses';
import {
  setPunishRecovery,
  updateAlternatingSpiralActive,
} from './bossPatternMoves';
import {
  createBossPatternModule,
  spawnBossAddCapped,
  spawnBossBeam,
  spawnBossMortarCapped,
  spawnBossOrb,
  spawnBossPoisonPool,
  type BossAttackHandler,
} from './bossPatternShared';

export type BlightMatriarchAttack = Extract<BossAttackKind, `matriarch_${string}`>;

function makeContinuumHandler(isDeluge: boolean): BossAttackHandler {
  return {
    windup({ boss }) {
      boss.bossTelegraphKind = 'finale';
      boss.telegraphDuration = 0.52;
    },
    release({ world, boss, player, cfg }) {
      const toPlayer = Math.atan2(player.y - boss.y, player.x - boss.x);
      const count = isDeluge ? 14 : 10;
      for (let k = 0; k < count; k++) {
        if (k % 5 === 2) continue; // sinusoidal safe gaps
        const a = toPlayer + (k - count * 0.5) * 0.18;
        const spd = 250 + Math.sin(k * 0.9) * 75;
        spawnBossOrb(
          world,
          boss.x + Math.cos(a) * (boss.radius + 8),
          boss.y + Math.sin(a) * (boss.radius + 8),
          a,
          spd,
          7,
          2.8,
          k % 2 === 0 ? cfg.accentColor : cfg.sigilColor,
        );
      }
      if (isDeluge) {
        spawnBossPoisonPool(world, player.x, player.y, 70, 3.6);
      }
      world.bus.emit('enemyAttack', { enemyId: boss.id, archetype: 'boss', x: boss.x, y: boss.y, variant: 'spores' });
      boss.attackState = 'recovery';
      boss.attackTimer = 0.54;
    },
  };
}

function makeBrimstoneCrossHandler(isChoir: boolean): BossAttackHandler {
  return {
    windup({ boss }) {
      boss.bossTelegraphKind = isChoir ? 'finale' : 'sigil_cross';
      boss.telegraphDuration = isChoir ? 0.52 : 0.54;
    },
    release({ world, boss, cfg }) {
      const base = boss.bossPatternIndex % 2 === 0 ? 0 : Math.PI * 0.25;
      const len = 840;
      for (let i = 0; i < 2; i++) {
        const a = base + i * Math.PI * 0.5;
        spawnBossBeam(world, {
          x1: boss.x - Math.cos(a) * len,
          y1: boss.y - Math.sin(a) * len,
          x2: boss.x + Math.cos(a) * len,
          y2: boss.y + Math.sin(a) * len,
          width: 30,
          timer: 1.04,
          damage: boss.isHeavyTelegraph ? 2 : 1,
          isHeavyTelegraph: boss.isHeavyTelegraph,
          color: cfg.sigilColor,
          label: 'Cruz de Azufre Aetherial',
        });
      }
      for (let k = 0; k < 10; k++) {
        const a = base + Math.PI / 10 + (k * Math.PI * 2) / 10;
        spawnBossOrb(
          world,
          boss.x + Math.cos(a) * (boss.radius + 8),
          boss.y + Math.sin(a) * (boss.radius + 8),
          a,
          280,
          7,
          2.6,
          cfg.accentColor,
        );
      }
      world.bus.emit('enemyAttack', { enemyId: boss.id, archetype: 'boss', x: boss.x, y: boss.y, variant: 'finale' });
      if (isChoir) {
        setPunishRecovery(world, boss, 1.05);
      } else {
        boss.attackState = 'recovery';
        boss.attackTimer = 0.62;
      }
    },
  };
}

export const blightMatriarchPatterns = createBossPatternModule<BlightMatriarchAttack>({
  matriarch_continuum_wave: makeContinuumHandler(false),
  matriarch_aether_deluge: makeContinuumHandler(true),
  matriarch_brood_burst: {
    windup({ boss }) {
      boss.bossTelegraphKind = 'finale';
      boss.telegraphDuration = 0.52;
    },
    release({ world, boss, player, cfg }) {
      spawnBossAddCapped(world, 'swarmer', boss.x - 115, boss.y + 15, 0.58);
      spawnBossAddCapped(world, 'zigzag', boss.x + 115, boss.y + 15, 0.58);
      for (let i = 0; i < 3; i++) {
        spawnBossMortarCapped(
          world,
          player.x + world.rngs.ai.range(-130, 130),
          player.y + world.rngs.ai.range(-130, 130),
          62,
          0.95 + i * 0.14,
          cfg.accentColor,
          'poison',
        );
      }
      world.bus.emit('enemyAttack', { enemyId: boss.id, archetype: 'boss', x: boss.x, y: boss.y, variant: 'summon' });
      boss.attackState = 'recovery';
      boss.attackTimer = 0.6;
    },
  },
  matriarch_brimstone_cross: makeBrimstoneCrossHandler(false),
  matriarch_abyssal_choir: makeBrimstoneCrossHandler(true),
  matriarch_spiral_tears: {
    windup({ boss }) {
      boss.bossTelegraphKind = 'finale';
      boss.telegraphDuration = 0.52;
    },
    release({ world, boss, cfg }) {
      boss.attackState = 'active';
      boss.attackTimer = 0.68;
      boss.bossSubStep = 2;
      const spokes = 10;
      for (let k = 0; k < spokes; k++) {
        if (k === 0 || k === 6) continue;
        const a = world.roomElapsedTime * 1.1 + (k * Math.PI * 2) / spokes;
        spawnBossOrb(
          world,
          boss.x + Math.cos(a) * (boss.radius + 8),
          boss.y + Math.sin(a) * (boss.radius + 8),
          a,
          305,
          6.5,
          2.6,
          k % 2 === 0 ? cfg.accentColor : cfg.sigilColor,
        );
      }
      world.bus.emit('enemyAttack', { enemyId: boss.id, archetype: 'boss', x: boss.x, y: boss.y, variant: 'spiral' });
    },
    updateActive({ world, boss, cfg }) {
      updateAlternatingSpiralActive(world, boss, cfg, false);
    },
  },
});
