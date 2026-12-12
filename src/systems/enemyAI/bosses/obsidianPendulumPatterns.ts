import type { BossAttackKind } from '../../../data/bosses';
import {
  releaseExtraDash,
  spawnSweepingSpokes,
  updateAlternatingSpiralActive,
  updateExtraDashActive,
} from './bossPatternMoves';
import {
  createBossPatternModule,
  spawnBossMortarCapped,
  spawnBossOrb,
  type BossAttackHandler,
} from './bossPatternShared';

export type ObsidianPendulumAttack = Extract<BossAttackKind, `pendulum_${string}`>;

function makeSweepHandler(
  spokes: number,
  orbCount: number,
  withScissors: boolean,
): BossAttackHandler {
  return {
    windup({ boss }) {
      boss.bossTelegraphKind = 'sigil_cross';
      boss.telegraphDuration = 0.54;
    },
    release({ world, boss, player, cfg }) {
      const toPlayer = Math.atan2(player.y - boss.y, player.x - boss.x);
      const dir = boss.bossPatternIndex % 2 === 0 ? 1 : -1;
      spawnSweepingSpokes(
        world,
        boss,
        spokes,
        toPlayer - 0.55 * dir,
        0.36 * dir,
        cfg.sigilColor,
        'Guillotina de Obsidiana',
        24,
        0.88,
      );
      if (withScissors) {
        spawnSweepingSpokes(
          world,
          boss,
          2,
          toPlayer + 0.55 * dir,
          -0.36 * dir,
          cfg.accentColor,
          'Tijera de Obsidiana',
          22,
          0.88,
        );
      }
      for (let k = 0; k < orbCount; k++) {
        if (k === 0) continue; // guaranteed dodge lane
        const a = toPlayer + (k * Math.PI * 2) / orbCount;
        spawnBossOrb(
          world,
          boss.x + Math.cos(a) * (boss.radius + 8),
          boss.y + Math.sin(a) * (boss.radius + 8),
          a,
          310,
          6.5,
          2.5,
          cfg.accentColor,
        );
      }
      world.bus.emit('enemyAttack', {
        enemyId: boss.id,
        archetype: 'boss',
        x: boss.x,
        y: boss.y,
        variant: 'sigil_beam',
      });
      boss.attackState = 'recovery';
      boss.attackTimer = 0.62;
    },
  };
}

function makeMetronomeHandler(isFinalChime: boolean): BossAttackHandler {
  return {
    windup({ boss }) {
      boss.bossTelegraphKind = 'finale';
      boss.telegraphDuration = 0.52;
    },
    release({ world, boss, player, cfg }) {
      const ringCount = isFinalChime ? 6 : 4;
      for (let i = 0; i < ringCount; i++) {
        const a = (i * Math.PI * 2) / ringCount + world.roomElapsedTime * 0.5;
        spawnBossMortarCapped(
          world,
          player.x + Math.cos(a) * 145,
          player.y + Math.sin(a) * 145,
          62,
          0.88 + (i % 2) * 0.24,
          cfg.accentColor,
        );
      }
      boss.attackState = 'active';
      boss.attackTimer = 0.66;
      boss.bossSubStep = 2;
      for (let k = 0; k < 8; k++) {
        const a = (k * Math.PI * 2) / 8;
        spawnBossOrb(
          world,
          boss.x + Math.cos(a) * (boss.radius + 8),
          boss.y + Math.sin(a) * (boss.radius + 8),
          a,
          275,
          7,
          2.5,
          cfg.sigilColor,
        );
      }
      world.bus.emit('enemyAttack', { enemyId: boss.id, archetype: 'boss', x: boss.x, y: boss.y, variant: 'slam' });
    },
    updateActive({ world, boss, cfg }) {
      updateAlternatingSpiralActive(world, boss, cfg, isFinalChime);
    },
  };
}

export const obsidianPendulumPatterns = createBossPatternModule<ObsidianPendulumAttack>({
  pendulum_sweep_arc: makeSweepHandler(1, 6, false),
  pendulum_guillotine_cross: makeSweepHandler(2, 6, true),
  pendulum_clockwork_cage: makeSweepHandler(4, 10, false),
  pendulum_metronome_rings: makeMetronomeHandler(false),
  pendulum_final_chime: makeMetronomeHandler(true),
  pendulum_phase_dash: {
    windup({ boss }) {
      boss.bossTelegraphKind = 'charge';
      boss.telegraphDuration = 0.56;
    },
    release({ world, boss, chillMult }) {
      releaseExtraDash(world, boss, chillMult, 0.44, 3.9);
    },
    updateActive({ world, boss, cfg }) {
      updateExtraDashActive(world, boss, cfg, 8, true);
    },
  },
});
