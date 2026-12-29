import { ARENA_CONFIG } from '../../../core/config';
import type { EnemyEntity, PlayerEntity } from '../../../core/types';
import type { World } from '../../../core/World';
import type { BossArchetypeConfig, BossAttackKind } from '../../../data/bosses';
import { FEEL } from '../../../data/feel';
import { setSeismicTargetWindup } from './bossPatternMoves';
import {
  createBossPatternModule,
  spawnBossOrb,
  type BossActiveContext,
  type BossAttackHandler,
  type BossReleaseContext,
} from './bossPatternShared';
import {
  advanceCentinelaRollCall,
  isCentinelaCrossfireDisabled,
  onCentinelaPhase1Attack,
} from './centinelaNarrativeAI';

export type IronWardenAttack = Extract<BossAttackKind, `warden_${string}`>;

/** Perimeter battery crossfire turrets — disabled in Phase 2 when `act1.gate.batteries` is active. */
export function fireCentinelaCrossfireTurrets(
  world: World,
  boss: EnemyEntity,
  player: PlayerEntity,
  cfg: BossArchetypeConfig,
): boolean {
  if (isCentinelaCrossfireDisabled(world)) return false;
  const margin = ARENA_CONFIG.wallThickness + 24;
  const leftX = margin;
  const rightX = Math.max(margin + 64, world.room.width - margin);
  const turretY = Math.max(margin, Math.min(world.room.height - margin, boss.y));
  const leftAngle = Math.atan2(player.y - turretY, player.x - leftX);
  const rightAngle = Math.atan2(player.y - turretY, player.x - rightX);
  spawnBossOrb(world, leftX, turretY, leftAngle, 310, 6, 2.6, cfg.sigilColor);
  spawnBossOrb(world, rightX, turretY, rightAngle, 310, 6, 2.6, cfg.sigilColor);
  return true;
}

function fireSeismicWave(world: World, e: EnemyEntity, cfg: BossArchetypeConfig, step: number): void {
  const count = 8 + step * 2;
  const speed = 240 + step * 55;
  const ringRadius = 115 + step * 52;
  const offset = step * 0.22;
  for (let k = 0; k < count; k++) {
    const a = offset + (k * Math.PI * 2) / count;
    spawnBossOrb(
      world,
      e.x + Math.cos(a) * (e.radius + 8),
      e.y + Math.sin(a) * (e.radius + 8),
      a,
      speed,
      7,
      2.5,
      step === 2 ? cfg.sigilColor : cfg.accentColor,
    );
  }
  world.spawnShockwave(e.x, e.y, ringRadius, step === 2 ? cfg.sigilColor : cfg.accentColor, 0.36);
}

function makeChargeHandler(
  windupDuration: number,
  activeDuration: number,
  speedMult: number,
  ringCount: number,
  recoveryDuration: number,
  isDoubleCharge: boolean,
): BossAttackHandler {
  return {
    windup({ boss }) {
      boss.bossTelegraphKind = 'charge';
      boss.telegraphDuration = windupDuration;
    },
    release({ world, boss, chillMult }: BossReleaseContext) {
      boss.attackState = 'active';
      boss.attackTimer = activeDuration;
      if (isDoubleCharge && boss.bossSubStep === 0) {
        boss.bossSubStep = 1;
      }
      boss.vx = Math.cos(boss.telegraphAngle) * boss.baseSpeed * speedMult * chillMult;
      boss.vy = Math.sin(boss.telegraphAngle) * boss.baseSpeed * speedMult * chillMult;
      boss.squashX = FEEL.squash.enemyLunge.x;
      boss.squashY = FEEL.squash.enemyLunge.y;
      boss.reflexWindowTimer = 0.55;
      boss.feintTimestampMs = world.roomElapsedTime * 1000;
      if (boss.bossPhase === 1) {
        onCentinelaPhase1Attack(world, boss);
      } else if (boss.bossPhase === 3) {
        advanceCentinelaRollCall(world, boss);
      }
      world.bus.emit('enemyAttack', { enemyId: boss.id, archetype: 'boss', x: boss.x, y: boss.y, variant: 'charge' });
    },
    updateActive({ world, boss, player, cfg }: BossActiveContext) {
      if (world.rngs.vfx.chance(0.7)) {
        world.spawnParticles(boss.x, boss.y, cfg.sigilColor, 2, 120, [3, 5.5]);
      }
      if (boss.attackTimer <= 0) {
        for (let k = 0; k < ringCount; k++) {
          const a = (k * Math.PI * 2) / ringCount;
          spawnBossOrb(
            world,
            boss.x + Math.cos(a) * (boss.radius + 6),
            boss.y + Math.sin(a) * (boss.radius + 6),
            a,
            290,
            7,
            2.3,
            cfg.accentColor,
          );
        }
        world.spawnShockwave(boss.x, boss.y, 138, cfg.sigilColor, 0.35);
        world.bus.emit('enemyAttack', { enemyId: boss.id, archetype: 'boss', x: boss.x, y: boss.y, variant: 'slam' });
        if (isDoubleCharge && boss.bossSubStep > 0) {
          boss.bossSubStep = 0;
          boss.vx *= 0.2;
          boss.vy *= 0.2;
          boss.attackState = 'windup';
          boss.bossTelegraphKind = 'charge';
          boss.telegraphDuration = 0.34;
          boss.attackTimer = 0.34;
          boss.telegraphAngle = Math.atan2(player.y - boss.y, player.x - boss.x);
        } else {
          boss.attackState = 'recovery';
          boss.attackTimer = recoveryDuration;
        }
      }
    },
  };
}

export const ironWardenPatterns = createBossPatternModule<IronWardenAttack>({
  warden_charge: makeChargeHandler(0.68, 0.42, 3.7, 6, 0.58, false),
  warden_double_charge: makeChargeHandler(0.56, 0.42, 4.05, 8, 0.58, true),
  warden_frenzy_charge: makeChargeHandler(0.46, 0.4, 4.35, 8, 0.42, false),
  warden_fan: {
    windup({ boss }) {
      boss.bossTelegraphKind = 'ring';
      boss.telegraphDuration = 0.56;
    },
    release({ world, boss, player, cfg }) {
      // 2 paired 3-shot volleys with a clear central dodge corridor
      for (const offset of [-0.52, -0.34, -0.16, 0.16, 0.34, 0.52]) {
        const a = boss.telegraphAngle + offset;
        spawnBossOrb(
          world,
          boss.x + Math.cos(a) * (boss.radius + 8),
          boss.y + Math.sin(a) * (boss.radius + 8),
          a,
          385,
          7,
          2.4,
          cfg.accentColor,
        );
      }
      if (boss.bossPhase === 1) onCentinelaPhase1Attack(world, boss);
      fireCentinelaCrossfireTurrets(world, boss, player, cfg);
      world.spawnParticles(boss.x, boss.y, cfg.accentColor, 14, 210);
      world.bus.emit('enemyAttack', { enemyId: boss.id, archetype: 'boss', x: boss.x, y: boss.y, variant: 'volley' });
      boss.attackState = 'recovery';
      boss.attackTimer = 0.54;
    },
  },
  warden_spin_ring: {
    windup({ boss }) {
      boss.bossTelegraphKind = 'ring';
      boss.telegraphDuration = 0.56;
    },
    release({ world, boss, player, cfg }) {
      boss.attackState = 'active';
      boss.attackTimer = 0.48;
      boss.bossSubStep = 1;
      const base = world.roomElapsedTime * 1.4;
      for (let k = 0; k < 10; k++) {
        const a = base + (k * Math.PI * 2) / 10;
        spawnBossOrb(
          world,
          boss.x + Math.cos(a) * (boss.radius + 8),
          boss.y + Math.sin(a) * (boss.radius + 8),
          a,
          285,
          7,
          2.7,
          cfg.accentColor,
        );
      }
      fireCentinelaCrossfireTurrets(world, boss, player, cfg);
      world.bus.emit('enemyAttack', { enemyId: boss.id, archetype: 'boss', x: boss.x, y: boss.y, variant: 'spiral' });
    },
    updateActive({ world, boss, cfg }) {
      boss.vx *= 0.86;
      boss.vy *= 0.86;
      if (boss.bossSubStep === 1 && boss.attackTimer <= 0.24) {
        boss.bossSubStep = 0;
        const base = -world.roomElapsedTime * 1.4 + Math.PI / 10;
        for (let k = 0; k < 10; k++) {
          const a = base + (k * Math.PI * 2) / 10;
          spawnBossOrb(
            world,
            boss.x + Math.cos(a) * (boss.radius + 8),
            boss.y + Math.sin(a) * (boss.radius + 8),
            a,
            275,
            7,
            2.7,
            cfg.sigilColor,
          );
        }
      }
      if (boss.attackTimer <= 0) {
        boss.attackState = 'recovery';
        boss.attackTimer = 0.5;
      }
    },
  },
  warden_seismic_leap: {
    windup({ world, boss, player }) {
      setSeismicTargetWindup(world, boss, player, 76, 0.72);
    },
    release({ world, boss, cfg }) {
      world.spawnParticles(boss.x, boss.y, cfg.accentColor, 16, 220);
      boss.x = boss.blinkTargetX;
      boss.y = boss.blinkTargetY;
      boss.prevX = boss.x;
      boss.prevY = boss.y;
      boss.vx = 0;
      boss.vy = 0;
      boss.attackState = 'active';
      boss.attackTimer = 0.66;
      boss.bossSubStep = 2; // 2 more staggered concentric shockwaves to go after wave 0
      fireSeismicWave(world, boss, cfg, 0);
      if (boss.bossPhase === 3) advanceCentinelaRollCall(world, boss);
      world.bus.emit('enemyAttack', { enemyId: boss.id, archetype: 'boss', x: boss.x, y: boss.y, variant: 'slam' });
    },
    updateActive({ world, boss, cfg }) {
      boss.vx *= 0.86;
      boss.vy *= 0.86;
      if (boss.bossSubStep === 2 && boss.attackTimer <= 0.44) {
        boss.bossSubStep = 1;
        fireSeismicWave(world, boss, cfg, 1);
      } else if (boss.bossSubStep === 1 && boss.attackTimer <= 0.22) {
        boss.bossSubStep = 0;
        fireSeismicWave(world, boss, cfg, 2);
      }
      if (boss.attackTimer <= 0) {
        boss.attackState = 'recovery';
        boss.attackTimer = 0.56;
      }
    },
  },
});
