import { ARENA_CONFIG } from '../../../core/config';
import type { EnemyEntity } from '../../../core/types';
import type { World } from '../../../core/World';
import type { BossArchetypeConfig, BossAttackKind } from '../../../data/bosses';
import {
  createBossPatternModule,
  spawnBossBeam,
  spawnBossMortarCapped,
  spawnBossOrb,
  type BossAttackHandler,
} from './bossPatternShared';
import {
  onOlmedoAttackCue,
  placeOlmedoPredictiveSigilRune,
  predictPlayerDodgeTarget,
} from './olmedoNarrativeAI';

export type SigilOracleAttack = Extract<BossAttackKind, `oracle_${string}`>;

function fireOracleCrossWave(world: World, e: EnemyEntity, cfg: BossArchetypeConfig, step: number): void {
  const offset = step * 0.26;
  for (let arm = 0; arm < 8; arm++) {
    const a = offset + (arm * Math.PI) / 4;
    spawnBossOrb(
      world,
      e.x + Math.cos(a) * (e.radius + 8),
      e.y + Math.sin(a) * (e.radius + 8),
      a,
      285,
      6.5,
      2.6,
      arm % 2 === 0 ? cfg.sigilColor : cfg.accentColor,
    );
  }
}

function makeCornerBlinkHandler(explosive: boolean): BossAttackHandler {
  return {
    windup({ world, boss }) {
      boss.bossTelegraphKind = 'blink';
      const inset = ARENA_CONFIG.wallThickness + 135;
      const corners = [
        { x: inset, y: inset },
        { x: world.room.width - inset, y: inset },
        { x: inset, y: world.room.height - inset },
        { x: world.room.width - inset, y: world.room.height - inset },
      ];
      const farCorners = corners.filter((c) => Math.hypot(c.x - boss.x, c.y - boss.y) > 220);
      const chosen = world.rngs.ai.pick(farCorners.length > 0 ? farCorners : corners);
      boss.blinkTargetX = chosen.x;
      boss.blinkTargetY = chosen.y;
      boss.telegraphDuration = explosive ? 0.48 : 0.66;
    },
    release({ world, boss, player, cfg }) {
      const startX = boss.x;
      const startY = boss.y;
      world.spawnParticles(startX, startY, cfg.sigilColor, 16, 210);
      if (explosive) {
        spawnBossMortarCapped(world, startX, startY, 76, 0.72, cfg.accentColor);
        spawnBossMortarCapped(
          world,
          (startX + boss.blinkTargetX) * 0.5,
          (startY + boss.blinkTargetY) * 0.5,
          66,
          0.88,
          cfg.sigilColor,
        );
      }
      boss.x = boss.blinkTargetX;
      boss.y = boss.blinkTargetY;
      boss.prevX = boss.x;
      boss.prevY = boss.y;
      world.spawnShockwave(boss.x, boss.y, 110, cfg.sigilColor, 0.3);
      placeOlmedoPredictiveSigilRune(world, boss, player, cfg);
      onOlmedoAttackCue(world, boss);
      const toPlayer = Math.atan2(player.y - boss.y, player.x - boss.x);
      for (let k = 0; k < 4; k++) {
        const a = toPlayer + (k * Math.PI) / 2;
        spawnBossOrb(
          world,
          boss.x + Math.cos(a) * (boss.radius + 8),
          boss.y + Math.sin(a) * (boss.radius + 8),
          a,
          330,
          7,
          2.5,
          cfg.sigilColor,
        );
      }
      world.bus.emit('enemyAttack', { enemyId: boss.id, archetype: 'boss', x: boss.x, y: boss.y, variant: 'blink' });
      boss.attackState = 'recovery';
      boss.attackTimer = explosive ? 0.38 : 0.52;
    },
  };
}

export const sigilOraclePatterns = createBossPatternModule<SigilOracleAttack>({
  oracle_corner_blink: makeCornerBlinkHandler(false),
  oracle_explosive_blink: makeCornerBlinkHandler(true),
  oracle_cross_burst: {
    windup({ boss }) {
      boss.bossTelegraphKind = 'sigil_cross';
      boss.telegraphDuration = 0.54;
    },
    release({ world, boss, player, cfg }) {
      const diag = boss.bossPatternIndex % 2 === 1 ? Math.PI * 0.25 : 0;
      for (let arm = 0; arm < 4; arm++) {
        const a = diag + (arm * Math.PI) / 2;
        for (let tier = 0; tier < 3; tier++) {
          spawnBossOrb(
            world,
            boss.x + Math.cos(a) * (boss.radius + 8),
            boss.y + Math.sin(a) * (boss.radius + 8),
            a,
            240 + tier * 75,
            6.5,
            2.7,
            tier === 2 ? cfg.sigilColor : cfg.accentColor,
          );
        }
      }
      placeOlmedoPredictiveSigilRune(world, boss, player, cfg);
      onOlmedoAttackCue(world, boss);
      world.bus.emit('enemyAttack', { enemyId: boss.id, archetype: 'boss', x: boss.x, y: boss.y, variant: 'cross' });
      boss.attackState = 'recovery';
      boss.attackTimer = 0.54;
    },
  },
  oracle_sigil_beams: {
    windup({ boss }) {
      boss.bossTelegraphKind = 'sigil_cross';
      boss.telegraphDuration = 0.54;
    },
    release({ world, boss, player, cfg }) {
      const diagonal = world.rngs.ai.chance(0.5);
      const base = diagonal ? Math.PI * 0.25 : 0;
      const sweep = (world.rngs.ai.chance(0.5) ? 1 : -1) * 0.22;
      const len = 820;
      for (let i = 0; i < 2; i++) {
        const a = base + i * Math.PI * 0.5;
        spawnBossBeam(world, {
          x1: boss.x - Math.cos(a) * len,
          y1: boss.y - Math.sin(a) * len,
          x2: boss.x + Math.cos(a) * len,
          y2: boss.y + Math.sin(a) * len,
          width: 26,
          timer: 1.04,
          damage: boss.isHeavyTelegraph ? 2 : 1,
          isHeavyTelegraph: boss.isHeavyTelegraph,
          color: cfg.sigilColor,
          sweepRate: sweep,
          originX: boss.x,
          originY: boss.y,
          label: 'Haz Sigilista del Oráculo',
        });
      }
      placeOlmedoPredictiveSigilRune(world, boss, player, cfg);
      onOlmedoAttackCue(world, boss);
      world.spawnShockwave(boss.x, boss.y, 125, cfg.sigilColor, 0.34);
      world.bus.emit('enemyAttack', {
        enemyId: boss.id,
        archetype: 'boss',
        x: boss.x,
        y: boss.y,
        variant: 'sigil_beam',
      });
      boss.attackState = 'recovery';
      boss.attackTimer = 0.65;
    },
  },
  oracle_mortar_ring: {
    windup({ boss }) {
      boss.bossTelegraphKind = 'ring';
      boss.telegraphDuration = 0.56;
    },
    release({ world, boss, player, cfg }) {
      const predicted = predictPlayerDodgeTarget(world, boss, player);
      spawnBossMortarCapped(world, predicted.x, predicted.y, 64, 1.05, cfg.sigilColor);
      const count = 4;
      const base = world.rngs.ai.range(0, Math.PI * 2);
      for (let i = 0; i < count; i++) {
        const a = base + (i * Math.PI * 2) / count;
        spawnBossMortarCapped(
          world,
          predicted.x + Math.cos(a) * 130,
          predicted.y + Math.sin(a) * 130,
          58,
          1.15,
          cfg.accentColor,
        );
      }
      onOlmedoAttackCue(world, boss);
      world.bus.emit('enemyAttack', {
        enemyId: boss.id,
        archetype: 'boss',
        x: boss.x,
        y: boss.y,
        variant: 'mortar_ring',
      });
      boss.attackState = 'recovery';
      boss.attackTimer = 0.55;
    },
  },
  oracle_rotating_cross: {
    windup({ boss }) {
      boss.bossTelegraphKind = 'sigil_cross';
      boss.telegraphDuration = 0.54;
    },
    release({ world, boss, player, cfg }) {
      boss.attackState = 'active';
      boss.attackTimer = 0.72;
      boss.bossSubStep = 2;
      fireOracleCrossWave(world, boss, cfg, 0);
      placeOlmedoPredictiveSigilRune(world, boss, player, cfg);
      onOlmedoAttackCue(world, boss);
      const len = 760;
      for (let i = 0; i < 2; i++) {
        const a = Math.PI * 0.25 + i * Math.PI * 0.5;
        spawnBossBeam(world, {
          x1: boss.x - Math.cos(a) * len,
          y1: boss.y - Math.sin(a) * len,
          x2: boss.x + Math.cos(a) * len,
          y2: boss.y + Math.sin(a) * len,
          width: 22,
          timer: 1.04,
          damage: boss.isHeavyTelegraph ? 2 : 1,
          isHeavyTelegraph: boss.isHeavyTelegraph,
          color: cfg.sigilColor,
          label: 'Cruz Sigilista',
        });
      }
      world.bus.emit('enemyAttack', { enemyId: boss.id, archetype: 'boss', x: boss.x, y: boss.y, variant: 'cross' });
    },
    updateActive({ world, boss, cfg }) {
      boss.vx *= 0.86;
      boss.vy *= 0.86;
      if (boss.bossSubStep === 2 && boss.attackTimer <= 0.48) {
        boss.bossSubStep = 1;
        fireOracleCrossWave(world, boss, cfg, 1);
      } else if (boss.bossSubStep === 1 && boss.attackTimer <= 0.24) {
        boss.bossSubStep = 0;
        fireOracleCrossWave(world, boss, cfg, 2);
      }
      if (boss.attackTimer <= 0) {
        boss.attackState = 'recovery';
        boss.attackTimer = 0.52;
      }
    },
  },
});
