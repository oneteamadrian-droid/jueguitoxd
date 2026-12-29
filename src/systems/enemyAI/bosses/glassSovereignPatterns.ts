import type { BossAttackKind } from '../../../data/bosses';
import {
  releaseFlankBlink,
  setFlankBlinkWindup,
  updateAlternatingSpiralActive,
} from './bossPatternMoves';
import {
  createBossPatternModule,
  spawnBossBeam,
  spawnBossOrb,
  type BossAttackHandler,
} from './bossPatternShared';
import { mirrorPlayerHabitOnPattern } from './sovereignNarrativeAI';

export type GlassSovereignAttack = Extract<BossAttackKind, `glass_${string}`>;

function makePrismRayHandler(
  rays: number,
  telegraphKind: 'sigil_cross' | 'finale',
  windupDuration: number,
  sweepRate?: number,
): BossAttackHandler {
  return {
    windup({ boss }) {
      boss.bossTelegraphKind = telegraphKind;
      boss.telegraphDuration = windupDuration;
    },
    release({ world, boss, player, cfg }) {
      const toPlayer = Math.atan2(player.y - boss.y, player.x - boss.x);
      for (let i = 0; i < rays; i++) {
        const a = toPlayer + (i - (rays - 1) * 0.5) * 0.48;
        spawnBossBeam(world, {
          x1: boss.x,
          y1: boss.y,
          x2: boss.x + Math.cos(a) * 860,
          y2: boss.y + Math.sin(a) * 860,
          width: 20,
          timer: 1.02,
          damage: boss.isHeavyTelegraph ? 2 : 1,
          isHeavyTelegraph: boss.isHeavyTelegraph,
          color: i % 2 === 0 ? cfg.accentColor : cfg.sigilColor,
          sweepRate,
          originX: boss.x,
          originY: boss.y,
          label: 'Lanza Prismática',
        });
      }
      for (let k = -2; k <= 2; k++) {
        const a = toPlayer + k * 0.28;
        spawnBossOrb(
          world,
          boss.x + Math.cos(a) * (boss.radius + 8),
          boss.y + Math.sin(a) * (boss.radius + 8),
          a,
          385,
          6.5,
          2.4,
          cfg.sigilColor,
        );
      }
      mirrorPlayerHabitOnPattern(world, boss, player, cfg);
      world.bus.emit('enemyAttack', {
        enemyId: boss.id,
        archetype: 'boss',
        x: boss.x,
        y: boss.y,
        variant: 'sigil_beam',
      });
      boss.attackState = 'recovery';
      boss.attackTimer = 0.56;
    },
  };
}

function makeShardSpiralHandler(isCrown: boolean): BossAttackHandler {
  return {
    windup({ boss }) {
      boss.bossTelegraphKind = 'finale';
      boss.telegraphDuration = 0.52;
    },
    release({ world, boss, player, cfg }) {
      boss.attackState = 'active';
      boss.attackTimer = 0.68;
      boss.bossSubStep = 2;
      const spokes = isCrown ? 12 : 10;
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
      mirrorPlayerHabitOnPattern(world, boss, player, cfg);
      world.bus.emit('enemyAttack', { enemyId: boss.id, archetype: 'boss', x: boss.x, y: boss.y, variant: 'spiral' });
    },
    updateActive({ world, boss, cfg }) {
      updateAlternatingSpiralActive(world, boss, cfg, isCrown);
    },
  };
}

export const glassSovereignPatterns = createBossPatternModule<GlassSovereignAttack>({
  glass_prism_lance: makePrismRayHandler(2, 'sigil_cross', 0.54),
  glass_refraction_web: makePrismRayHandler(3, 'sigil_cross', 0.54),
  glass_kaleidoscope: makePrismRayHandler(3, 'finale', 0.52, 0.25),
  glass_mirror_blink: {
    windup({ world, boss, player }) {
      setFlankBlinkWindup(world, boss, player, 240);
    },
    release({ world, boss, player, cfg }) {
      releaseFlankBlink(world, boss, player, cfg, 'cryo');
      mirrorPlayerHabitOnPattern(world, boss, player, cfg);
    },
  },
  glass_shard_tempest: makeShardSpiralHandler(false),
  glass_shatter_crown: makeShardSpiralHandler(true),
});
