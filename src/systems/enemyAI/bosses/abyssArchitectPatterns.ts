import type { EnemyEntity } from '../../../core/types';
import type { World } from '../../../core/World';
import type { BossArchetypeConfig, BossAttackKind } from '../../../data/bosses';
import { FEEL } from '../../../data/feel';
import {
  createBossPatternModule,
  spawnBossAddCapped,
  spawnBossBeam,
  spawnBossMortarCapped,
  spawnBossOrb,
  type BossAttackHandler,
} from './bossPatternShared';
import { onVossPatternRelease } from './vossNarrativeAI';

export type AbyssArchitectAttack = Extract<BossAttackKind, `architect_${string}`>;

function fireArchitectSpiralWave(
  world: World,
  e: EnemyEntity,
  cfg: BossArchetypeConfig,
  spokes: number,
  offset: number,
  speed: number,
): void {
  for (let k = 0; k < spokes; k++) {
    // Leave two clean opposite dodge corridors when dense
    if (spokes >= 12 && (k === 0 || k === 6)) continue;
    const a = offset + (k * Math.PI * 2) / spokes;
    spawnBossOrb(
      world,
      e.x + Math.cos(a) * (e.radius + 8),
      e.y + Math.sin(a) * (e.radius + 8),
      a,
      speed,
      7,
      2.8,
      k % 2 === 0 ? cfg.accentColor : cfg.sigilColor,
    );
  }
}

function makeSpiralHandler(isFinale: boolean): BossAttackHandler {
  return {
    windup({ boss }) {
      boss.bossTelegraphKind = 'ring';
      boss.telegraphDuration = 0.56;
    },
    release({ world, boss, player, cfg }) {
      boss.attackState = 'active';
      boss.attackTimer = isFinale ? 0.56 : 0.52;
      boss.bossSubStep = 1;
      fireArchitectSpiralWave(
        world,
        boss,
        cfg,
        isFinale ? 12 : 10,
        world.roomElapsedTime * (isFinale ? 1.3 : 1.1),
        isFinale ? 295 : 285,
      );
      onVossPatternRelease(world, boss, player, cfg);
      world.bus.emit('enemyAttack', { enemyId: boss.id, archetype: 'boss', x: boss.x, y: boss.y, variant: 'spiral' });
    },
    updateActive({ world, boss, cfg }) {
      boss.vx *= 0.86;
      boss.vy *= 0.86;
      if (boss.bossSubStep === 1 && boss.attackTimer <= 0.26) {
        boss.bossSubStep = 0;
        fireArchitectSpiralWave(world, boss, cfg, isFinale ? 12 : 10, -world.roomElapsedTime * 1.15 + 0.28, 285);
      }
      if (boss.attackTimer <= 0) {
        boss.attackState = 'recovery';
        boss.attackTimer = isFinale ? 0.34 : 0.52;
      }
    },
  };
}

export const abyssArchitectPatterns = createBossPatternModule<AbyssArchitectAttack>({
  architect_ordered_spiral: makeSpiralHandler(false),
  architect_finale_spiral: makeSpiralHandler(true),
  architect_perimeter_mortars: {
    windup({ boss }) {
      boss.bossTelegraphKind = 'ring';
      boss.telegraphDuration = 0.56;
    },
    release({ world, boss, player, cfg }) {
      const baseAng = boss.telegraphAngle + Math.PI * 0.5;
      for (let s = -1.5; s <= 1.5; s += 1) {
        const mx = player.x + Math.cos(baseAng) * s * 105;
        const my = player.y + Math.sin(baseAng) * s * 105;
        spawnBossMortarCapped(world, mx, my, 62, 1.05, cfg.sigilColor);
      }
      for (let k = 0; k < 4; k++) {
        const a = boss.telegraphAngle + (k - 1.5) * 0.24;
        spawnBossOrb(
          world,
          boss.x + Math.cos(a) * (boss.radius + 8),
          boss.y + Math.sin(a) * (boss.radius + 8),
          a,
          350,
          7,
          2.4,
          cfg.accentColor,
        );
      }
      onVossPatternRelease(world, boss, player, cfg);
      world.bus.emit('enemyAttack', {
        enemyId: boss.id,
        archetype: 'boss',
        x: boss.x,
        y: boss.y,
        variant: 'mortar_line',
      });
      boss.attackState = 'recovery';
      boss.attackTimer = 0.56;
    },
  },
  architect_rotating_collapse: {
    windup({ boss }) {
      boss.bossTelegraphKind = 'ring';
      boss.telegraphDuration = 0.56;
    },
    release({ world, boss, player, cfg }) {
      const baseAngle = world.rngs.ai.chance(0.5) ? 0 : Math.PI * 0.25;
      const len = 760;
      for (let i = 0; i < 2; i++) {
        const a = baseAngle + i * Math.PI * 0.5;
        spawnBossBeam(world, {
          x1: boss.x - Math.cos(a) * len,
          y1: boss.y - Math.sin(a) * len,
          x2: boss.x + Math.cos(a) * len,
          y2: boss.y + Math.sin(a) * len,
          width: 24,
          timer: 1.05,
          damage: boss.isHeavyTelegraph ? 2 : 1,
          isHeavyTelegraph: boss.isHeavyTelegraph,
          color: cfg.sigilColor,
          sweepRate: 0.24,
          originX: boss.x,
          originY: boss.y,
          label: 'Colapso Geométrico',
        });
      }
      for (let m = 0; m < 3; m++) {
        const a = baseAngle + (m * Math.PI * 2) / 3 + world.roomElapsedTime * 0.6;
        spawnBossMortarCapped(
          world,
          player.x + Math.cos(a) * 145,
          player.y + Math.sin(a) * 145,
          64,
          1.1,
          cfg.accentColor,
        );
      }
      onVossPatternRelease(world, boss, player, cfg);
      world.bus.emit('enemyAttack', { enemyId: boss.id, archetype: 'boss', x: boss.x, y: boss.y, variant: 'collapse' });
      boss.attackState = 'recovery';
      boss.attackTimer = 0.62;
    },
  },
  architect_sigil_sentinels: {
    windup({ boss }) {
      boss.bossTelegraphKind = 'summon';
      boss.telegraphDuration = 0.62;
    },
    release({ world, boss, player, cfg }) {
      const s1 = spawnBossAddCapped(world, 'sniper', boss.x - 125, boss.y, 0.58);
      const s2 = spawnBossAddCapped(world, 'feinter', boss.x + 125, boss.y, 0.58);
      const spokes = s1 || s2 ? 8 : 12;
      for (let k = 0; k < spokes; k++) {
        const a = (k * Math.PI * 2) / spokes + Math.PI / 8;
        spawnBossOrb(
          world,
          boss.x + Math.cos(a) * (boss.radius + 8),
          boss.y + Math.sin(a) * (boss.radius + 8),
          a,
          295,
          7,
          2.6,
          cfg.accentColor,
        );
      }
      world.spawnShockwave(boss.x, boss.y, 150, cfg.sigilColor, 0.36);
      onVossPatternRelease(world, boss, player, cfg);
      world.bus.emit('enemyAttack', { enemyId: boss.id, archetype: 'boss', x: boss.x, y: boss.y, variant: 'summon' });
      boss.attackState = 'recovery';
      boss.attackTimer = 0.62;
    },
  },
  architect_finale_triple_impact: {
    windup({ boss }) {
      boss.bossTelegraphKind = 'finale';
      boss.telegraphDuration = 0.52;
    },
    release({ world, boss, player, cfg }) {
      for (let s = 0; s < 3; s++) {
        const lead = 0.14 * s;
        spawnBossMortarCapped(
          world,
          player.x + player.vx * lead + world.rngs.ai.range(-38, 38),
          player.y + player.vy * lead + world.rngs.ai.range(-38, 38),
          66,
          1.04 + s * 0.2,
          cfg.accentColor,
          undefined,
          s === 0 && boss.isHeavyTelegraph,
        );
      }
      for (let k = 0; k < 6; k++) {
        const a = boss.telegraphAngle + (k - 2.5) * 0.26;
        spawnBossOrb(
          world,
          boss.x + Math.cos(a) * (boss.radius + 8),
          boss.y + Math.sin(a) * (boss.radius + 8),
          a,
          340,
          6.5,
          2.3,
          cfg.sigilColor,
        );
      }
      onVossPatternRelease(world, boss, player, cfg);
      world.bus.emit('enemyAttack', { enemyId: boss.id, archetype: 'boss', x: boss.x, y: boss.y, variant: 'slam' });
      boss.attackState = 'recovery';
      boss.attackTimer = 0.38;
    },
  },
  architect_finale_sigil_burst: {
    windup({ boss }) {
      boss.bossTelegraphKind = 'finale';
      boss.telegraphDuration = 0.52;
    },
    release({ world, boss, player, cfg }) {
      // Compás 3: Total Sigil Discharge followed by a clear Punish Window
      const len = 800;
      for (let i = 0; i < 4; i++) {
        const a = (i * Math.PI) / 4;
        spawnBossBeam(world, {
          x1: boss.x - Math.cos(a) * len,
          y1: boss.y - Math.sin(a) * len,
          x2: boss.x + Math.cos(a) * len,
          y2: boss.y + Math.sin(a) * len,
          width: 22,
          timer: 1.05,
          damage: boss.isHeavyTelegraph ? 2 : 1,
          isHeavyTelegraph: boss.isHeavyTelegraph,
          color: i % 2 === 0 ? cfg.accentColor : cfg.sigilColor,
          label: 'Descarga de Sigilo Total',
        });
      }
      fireArchitectSpiralWave(world, boss, cfg, 10, Math.PI / 10, 260);
      world.spawnShockwave(boss.x, boss.y, 185, cfg.sigilColor, 0.42);
      world.spawnFloatingText(boss.x, boss.y - boss.radius - 18, 'VENTANA DE CASTIGO', '#fde047', 'callout', 1.12);
      boss.reflexWindowTimer = 1.15;
      boss.feintTimestampMs = world.roomElapsedTime * 1000;
      boss.squashX = FEEL.squash.enemyFire.x;
      boss.squashY = FEEL.squash.enemyFire.y;
      onVossPatternRelease(world, boss, player, cfg);
      world.bus.emit('enemyAttack', { enemyId: boss.id, archetype: 'boss', x: boss.x, y: boss.y, variant: 'finale' });
      boss.attackState = 'recovery';
      boss.attackTimer = 1.15;
    },
  },
});
