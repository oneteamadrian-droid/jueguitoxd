import { ARENA_CONFIG } from '../../../core/config';
import type { BossAttackKind } from '../../../data/bosses';
import { hasBossLost } from '../../bossBreaking';
import {
  clampArenaPos,
  createBossPatternModule,
  spawnBossBeam,
  spawnBossMortarCapped,
  spawnBossOrb,
} from './bossPatternShared';

export type VoltaicJudgeAttack = Extract<BossAttackKind, `judge_${string}`>;

export const voltaicJudgePatterns = createBossPatternModule<VoltaicJudgeAttack>({
  judge_shield_pulse: {
    windup({ boss }) {
      boss.bossTelegraphKind = 'ring';
      boss.telegraphDuration = 0.56;
    },
    release({ world, boss, cfg }) {
      // Without the plate this is the only attack of the first phase left: refilling twice as often, nobody would get through.
      if (boss.maxShield > 0 && !hasBossLost(boss, 'drained')) {
        boss.shield = Math.min(boss.maxShield, boss.shield + Math.round(boss.maxShield * 0.35));
        boss.shieldFlashTimer = 0.25;
      }
      const spokes = 8;
      const base = boss.telegraphAngle;
      for (let k = 0; k < spokes; k++) {
        const a = base + (k * Math.PI * 2) / spokes;
        spawnBossOrb(
          world,
          boss.x + Math.cos(a) * (boss.radius + 8),
          boss.y + Math.sin(a) * (boss.radius + 8),
          a,
          285,
          6.5,
          2.5,
          cfg.accentColor,
        );
      }
      world.spawnShockwave(boss.x, boss.y, 130, cfg.accentColor, 0.34);
      world.bus.emit('enemyAttack', {
        enemyId: boss.id,
        archetype: 'boss',
        x: boss.x,
        y: boss.y,
        variant: 'shield_pulse',
      });
      boss.attackState = 'recovery';
      boss.attackTimer = 0.48;
    },
  },
  judge_sniper_bolts: {
    windup({ boss }) {
      boss.bossTelegraphKind = 'sniper';
      boss.telegraphDuration = 0.68;
    },
    release({ world, boss, cfg }) {
      for (const delta of [-0.09, 0, 0.09]) {
        const a = boss.telegraphAngle + delta;
        spawnBossOrb(
          world,
          boss.x + Math.cos(a) * (boss.radius + 10),
          boss.y + Math.sin(a) * (boss.radius + 10),
          a,
          540,
          6.5,
          2.1,
          '#e0f2fe',
        );
      }
      world.spawnBeamFlash(
        boss.x,
        boss.y,
        boss.x + Math.cos(boss.telegraphAngle) * 420,
        boss.y + Math.sin(boss.telegraphAngle) * 420,
        cfg.accentColor,
        4.2,
        0.16,
      );
      world.bus.emit('enemyAttack', { enemyId: boss.id, archetype: 'boss', x: boss.x, y: boss.y, variant: 'volley' });
      boss.attackState = 'recovery';
      boss.attackTimer = 0.48;
    },
  },
  judge_lightning_grid: {
    windup({ boss }) {
      boss.bossTelegraphKind = 'grid';
      boss.telegraphDuration = 0.48;
    },
    release({ world, boss, player, cfg }) {
      const wall = ARENA_CONFIG.wallThickness + 24;
      const w = world.room.width;
      const h = world.room.height;
      const offset = world.rngs.ai.range(-48, 48);
      const yLines = [Math.max(wall + 90, player.y - 120 + offset), Math.min(h - wall - 90, player.y + 120 + offset)];
      const xLines = [Math.max(wall + 110, player.x - 165), Math.min(w - wall - 110, player.x + 165)];
      for (const ly of yLines) {
        spawnBossBeam(world, {
          x1: wall,
          y1: ly,
          x2: w - wall,
          y2: ly,
          width: 22,
          timer: 1.04,
          damage: boss.isHeavyTelegraph ? 2 : 1,
          isHeavyTelegraph: boss.isHeavyTelegraph,
          color: cfg.accentColor,
          label: 'Rejilla Voltaica',
        });
      }
      for (const lx of xLines) {
        spawnBossBeam(world, {
          x1: lx,
          y1: wall,
          x2: lx,
          y2: h - wall,
          width: 22,
          timer: 1.04,
          damage: boss.isHeavyTelegraph ? 2 : 1,
          isHeavyTelegraph: boss.isHeavyTelegraph,
          color: cfg.sigilColor,
          label: 'Rejilla Voltaica',
        });
      }
      world.spawnShockwave(boss.x, boss.y, 120, cfg.accentColor, 0.3);
      world.bus.emit('enemyAttack', {
        enemyId: boss.id,
        archetype: 'boss',
        x: boss.x,
        y: boss.y,
        variant: 'lightning_grid',
      });
      boss.attackState = 'recovery';
      boss.attackTimer = 0.65;
    },
  },
  judge_delayed_arcs: {
    windup({ boss }) {
      boss.bossTelegraphKind = 'sniper';
      boss.telegraphDuration = 0.54;
    },
    release({ world, boss, player, cfg }) {
      const wall = ARENA_CONFIG.wallThickness + 24;
      const target = clampArenaPos(world, player.x, player.y, wall + 40);
      spawnBossMortarCapped(world, target.x, target.y, 68, 0.78, cfg.accentColor);
      spawnBossMortarCapped(world, target.x + player.vx * 0.25, target.y + player.vy * 0.25, 62, 0.96, cfg.sigilColor);
      world.chainArcs.push({
        x1: boss.x,
        y1: boss.y,
        x2: target.x,
        y2: target.y,
        life: 0.24,
        maxLife: 0.24,
        color: cfg.accentColor,
        width: 3.4,
      });
      for (const d of [-0.18, 0, 0.18]) {
        const a = boss.telegraphAngle + d;
        spawnBossOrb(
          world,
          boss.x + Math.cos(a) * (boss.radius + 8),
          boss.y + Math.sin(a) * (boss.radius + 8),
          a,
          420,
          6.5,
          2.2,
          cfg.accentColor,
        );
      }
      world.bus.emit('enemyAttack', { enemyId: boss.id, archetype: 'boss', x: boss.x, y: boss.y, variant: 'volley' });
      boss.attackState = 'recovery';
      boss.attackTimer = 0.46;
    },
  },
  judge_triangle_strike: {
    windup({ boss }) {
      boss.bossTelegraphKind = 'triangle';
      boss.telegraphDuration = 0.46;
    },
    release({ world, boss, player }) {
      const wall = ARENA_CONFIG.wallThickness + 24;
      const rot = world.rngs.ai.range(0, Math.PI * 2);
      const rad = 165;
      const pts = [0, 1, 2].map((idx) => {
        const a = rot + (idx * Math.PI * 2) / 3;
        return clampArenaPos(world, player.x + Math.cos(a) * rad, player.y + Math.sin(a) * rad, wall + 30);
      });
      for (let i = 0; i < 3; i++) {
        const pA = pts[i];
        const pB = pts[(i + 1) % 3];
        spawnBossBeam(world, {
          x1: pA.x,
          y1: pA.y,
          x2: pB.x,
          y2: pB.y,
          width: 22,
          timer: 1.04,
          damage: boss.isHeavyTelegraph ? 2 : 1,
          isHeavyTelegraph: boss.isHeavyTelegraph,
          color: '#22d3ee',
          label: 'Triángulo Voltaico',
        });
      }
      world.spawnParticles(boss.x, boss.y, '#22d3ee', 18, 230);
      world.bus.emit('enemyAttack', {
        enemyId: boss.id,
        archetype: 'boss',
        x: boss.x,
        y: boss.y,
        variant: 'triangle_strike',
      });
      boss.attackState = 'recovery';
      boss.attackTimer = 0.52;
    },
  },
  judge_overcharge_fan: {
    windup({ boss }) {
      boss.bossTelegraphKind = 'ring';
      boss.telegraphDuration = 0.56;
    },
    release({ world, boss }) {
      const count = 7;
      const half = (count - 1) * 0.5;
      for (let k = 0; k < count; k++) {
        const a = boss.telegraphAngle + (k - half) * 0.16;
        spawnBossOrb(
          world,
          boss.x + Math.cos(a) * (boss.radius + 10),
          boss.y + Math.sin(a) * (boss.radius + 10),
          a,
          480,
          6.5,
          2.1,
          '#22d3ee',
        );
      }
      world.spawnParticles(boss.x, boss.y, '#22d3ee', 16, 250);
      world.bus.emit('enemyAttack', { enemyId: boss.id, archetype: 'boss', x: boss.x, y: boss.y, variant: 'volley' });
      boss.attackState = 'recovery';
      boss.attackTimer = 0.38;
    },
  },
});
