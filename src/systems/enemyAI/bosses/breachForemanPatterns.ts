/**
 * Act 1 Bastión Stage 1-3 Guardian (`breach_foreman` — Capataz de Brecha).
 * Heavy industrial gate-siege patterns: hydraulic battering-ram charges, twin slag volleys,
 * staggered piston slams, shrapnel rings, and a sweeping gate-cutter beam.
 */
import type { EnemyEntity } from '../../../core/types';
import type { World } from '../../../core/World';
import type { BossArchetypeConfig, BossAttackKind } from '../../../data/bosses';
import {
  releaseExtraDash,
  setPunishRecovery,
  setSeismicTargetWindup,
  spawnSweepingSpokes,
  updateAlternatingSpiralActive,
  updateExtraDashActive,
} from './bossPatternMoves';
import {
  createBossPatternModule,
  spawnBossMortarCapped,
  spawnBossOrb,
} from './bossPatternShared';

export type BreachForemanAttack = Extract<BossAttackKind, `breach_${string}`>;

function firePistonShockwave(world: World, e: EnemyEntity, cfg: BossArchetypeConfig, step: number): void {
  const count = 8 + step * 2;
  const speed = 250 + step * 45;
  const offset = step * 0.25;
  for (let k = 0; k < count; k++) {
    const a = offset + (k * Math.PI * 2) / count;
    spawnBossOrb(
      world,
      e.x + Math.cos(a) * (e.radius + 8),
      e.y + Math.sin(a) * (e.radius + 8),
      a,
      speed,
      7,
      2.4,
      step === 1 ? cfg.sigilColor : cfg.accentColor,
    );
  }
  world.spawnShockwave(e.x, e.y, 120 + step * 48, step === 1 ? cfg.sigilColor : cfg.accentColor, 0.34);
}

export const breachForemanPatterns = createBossPatternModule<BreachForemanAttack>({
  breach_ram_charge: {
    windup({ boss }) {
      boss.bossTelegraphKind = 'charge';
      boss.telegraphDuration = 0.62;
    },
    release({ world, boss, chillMult }) {
      releaseExtraDash(world, boss, chillMult, 0.42, 3.6);
    },
    updateActive({ world, boss, cfg }) {
      updateExtraDashActive(world, boss, cfg, 6, false);
    },
  },
  breach_slag_volley: {
    windup({ boss }) {
      boss.bossTelegraphKind = 'ring';
      boss.telegraphDuration = 0.56;
    },
    release({ world, boss, player, cfg }) {
      // Paired 3-bolt slag volleys with a central dodge lane + 2 flanking mortar shells
      for (const offset of [-0.48, -0.31, -0.14, 0.14, 0.31, 0.48]) {
        const a = boss.telegraphAngle + offset;
        spawnBossOrb(
          world,
          boss.x + Math.cos(a) * (boss.radius + 8),
          boss.y + Math.sin(a) * (boss.radius + 8),
          a,
          365,
          7,
          2.3,
          cfg.accentColor,
        );
      }
      const toPlayer = Math.atan2(player.y - boss.y, player.x - boss.x);
      for (const side of [-1, 1]) {
        const flank = toPlayer + side * 0.72;
        spawnBossMortarCapped(
          world,
          player.x + Math.cos(flank) * 125,
          player.y + Math.sin(flank) * 125,
          58,
          0.92,
          cfg.sigilColor,
        );
      }
      world.spawnParticles(boss.x, boss.y, cfg.accentColor, 12, 200);
      world.bus.emit('enemyAttack', { enemyId: boss.id, archetype: 'boss', x: boss.x, y: boss.y, variant: 'volley' });
      boss.attackState = 'recovery';
      boss.attackTimer = 0.54;
    },
  },
  breach_piston_slam: {
    windup({ world, boss, player }) {
      setSeismicTargetWindup(world, boss, player, 76, 0.68);
    },
    release({ world, boss, cfg }) {
      world.spawnParticles(boss.x, boss.y, cfg.accentColor, 14, 210);
      boss.x = boss.blinkTargetX;
      boss.y = boss.blinkTargetY;
      boss.prevX = boss.x;
      boss.prevY = boss.y;
      boss.vx = 0;
      boss.vy = 0;
      boss.attackState = 'active';
      boss.attackTimer = 0.48;
      boss.bossSubStep = 1;
      firePistonShockwave(world, boss, cfg, 0);
      world.bus.emit('enemyAttack', { enemyId: boss.id, archetype: 'boss', x: boss.x, y: boss.y, variant: 'slam' });
    },
    updateActive({ world, boss, cfg }) {
      boss.vx *= 0.86;
      boss.vy *= 0.86;
      if (boss.bossSubStep === 1 && boss.attackTimer <= 0.24) {
        boss.bossSubStep = 0;
        firePistonShockwave(world, boss, cfg, 1);
      }
      if (boss.attackTimer <= 0) {
        boss.attackState = 'recovery';
        boss.attackTimer = 0.52;
      }
    },
  },
  breach_shrapnel_barrage: {
    windup({ boss }) {
      boss.bossTelegraphKind = 'ring';
      boss.telegraphDuration = 0.54;
    },
    release({ world, boss, cfg }) {
      boss.attackState = 'active';
      boss.attackTimer = 0.64;
      boss.bossSubStep = 2;
      for (let k = 0; k < 8; k++) {
        if (k === 0 || k === 4) continue;
        const a = boss.telegraphAngle + (k * Math.PI * 2) / 8;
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
      world.bus.emit('enemyAttack', { enemyId: boss.id, archetype: 'boss', x: boss.x, y: boss.y, variant: 'spiral' });
    },
    updateActive({ world, boss, cfg }) {
      updateAlternatingSpiralActive(world, boss, cfg, false);
    },
  },
  breach_gate_sweep: {
    windup({ boss }) {
      boss.bossTelegraphKind = 'sigil_cross';
      boss.telegraphDuration = 0.56;
    },
    release({ world, boss, player, cfg }) {
      const toPlayer = Math.atan2(player.y - boss.y, player.x - boss.x);
      const dir = boss.bossPatternIndex % 2 === 0 ? 1 : -1;
      spawnSweepingSpokes(
        world,
        boss,
        2,
        toPlayer - 0.45 * dir,
        0.34 * dir,
        cfg.sigilColor,
        'Corte de Compuerta',
        22,
        0.86,
      );
      for (const offset of [-0.36, 0, 0.36]) {
        const a = toPlayer + offset;
        spawnBossOrb(
          world,
          boss.x + Math.cos(a) * (boss.radius + 8),
          boss.y + Math.sin(a) * (boss.radius + 8),
          a,
          340,
          7,
          2.4,
          cfg.accentColor,
        );
      }
      world.bus.emit('enemyAttack', { enemyId: boss.id, archetype: 'boss', x: boss.x, y: boss.y, variant: 'sigil_beam' });
      boss.attackState = 'recovery';
      boss.attackTimer = 0.6;
    },
  },
  breach_seismic_breach: {
    windup({ boss }) {
      boss.bossTelegraphKind = 'finale';
      boss.telegraphDuration = 0.56;
    },
    release({ world, boss, player, cfg, chillMult }) {
      releaseExtraDash(world, boss, chillMult, 0.4, 3.95);
      for (let i = 0; i < 4; i++) {
        const a = (i * Math.PI) / 2 + world.roomElapsedTime * 0.4;
        spawnBossMortarCapped(
          world,
          player.x + Math.cos(a) * 140,
          player.y + Math.sin(a) * 140,
          62,
          0.95,
          cfg.accentColor,
        );
      }
    },
    updateActive({ world, boss, cfg }) {
      if (world.rngs.vfx.chance(0.6)) {
        world.spawnParticles(boss.x, boss.y, cfg.sigilColor, 2, 130, [2.8, 5.2]);
      }
      if (boss.attackTimer <= 0) {
        firePistonShockwave(world, boss, cfg, 1);
        setPunishRecovery(world, boss, 0.95);
      }
    },
  },
});
