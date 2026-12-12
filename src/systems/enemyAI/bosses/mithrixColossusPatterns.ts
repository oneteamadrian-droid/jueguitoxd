import type { BossAttackKind } from '../../../data/bosses';
import {
  setPunishRecovery,
  setSeismicTargetWindup,
  spawnSweepingSpokes,
} from './bossPatternMoves';
import {
  createBossPatternModule,
  spawnBossAddCapped,
  spawnBossMortarCapped,
  spawnBossOrb,
  type BossAttackHandler,
} from './bossPatternShared';

export type MithrixColossusAttack = Extract<BossAttackKind, `colossus_${string}`>;

function makeHammerSlamHandler(isChain: boolean): BossAttackHandler {
  return {
    windup({ world, boss, player }) {
      setSeismicTargetWindup(world, boss, player, 82, 0.64);
    },
    release({ world, boss, cfg }) {
      boss.x = boss.blinkTargetX;
      boss.y = boss.blinkTargetY;
      boss.prevX = boss.x;
      boss.prevY = boss.y;
      boss.vx = 0;
      boss.vy = 0;
      world.spawnShockwave(boss.x, boss.y, 175, cfg.accentColor, 0.38);
      const spokes = isChain ? 12 : 8;
      for (let k = 0; k < spokes; k++) {
        const a = (k * Math.PI * 2) / spokes;
        spawnBossOrb(
          world,
          boss.x + Math.cos(a) * (boss.radius + 8),
          boss.y + Math.sin(a) * (boss.radius + 8),
          a,
          320,
          7.5,
          2.5,
          k % 2 === 0 ? cfg.accentColor : cfg.sigilColor,
        );
      }
      world.bus.emit('enemyAttack', { enemyId: boss.id, archetype: 'boss', x: boss.x, y: boss.y, variant: 'slam' });
      if (isChain) {
        setPunishRecovery(world, boss, 1.0);
      } else {
        boss.attackState = 'recovery';
        boss.attackTimer = 0.56;
      }
    },
  };
}

function makePizzaWallsHandler(withVortex: boolean): BossAttackHandler {
  return {
    windup({ boss }) {
      boss.bossTelegraphKind = withVortex ? 'finale' : 'sigil_cross';
      boss.telegraphDuration = withVortex ? 0.52 : 0.54;
    },
    release({ world, boss, player, cfg }) {
      const toPlayer = Math.atan2(player.y - boss.y, player.x - boss.x);
      // Iconic RoR2 Mithrix sweeping rotational walls with clear wide safe wedges
      const dir = world.rngs.ai.chance(0.5) ? 1 : -1;
      spawnSweepingSpokes(
        world,
        boss,
        4,
        toPlayer + Math.PI * 0.25,
        0.34 * dir,
        cfg.sigilColor,
        'Muro Lunar Giratorio',
        28,
        1.05,
      );
      if (withVortex) {
        spawnBossMortarCapped(world, player.x, player.y, 72, 0.92, cfg.accentColor);
      }
      world.spawnShockwave(boss.x, boss.y, 160, cfg.sigilColor, 0.36);
      world.bus.emit('enemyAttack', { enemyId: boss.id, archetype: 'boss', x: boss.x, y: boss.y, variant: 'collapse' });
      boss.attackState = 'recovery';
      boss.attackTimer = 0.72;
    },
  };
}

export const mithrixColossusPatterns = createBossPatternModule<MithrixColossusAttack>({
  colossus_hammer_slam: makeHammerSlamHandler(false),
  colossus_hammer_chain: makeHammerSlamHandler(true),
  colossus_lunar_needles: {
    windup({ boss }) {
      boss.bossTelegraphKind = 'finale';
      boss.telegraphDuration = 0.52;
    },
    release({ world, boss, player, cfg }) {
      const toPlayer = Math.atan2(player.y - boss.y, player.x - boss.x);
      for (let k = -3; k <= 3; k++) {
        const a = toPlayer + k * 0.12;
        spawnBossOrb(
          world,
          boss.x + Math.cos(a) * (boss.radius + 8),
          boss.y + Math.sin(a) * (boss.radius + 8),
          a,
          490 - Math.abs(k) * 28,
          6,
          2.2,
          cfg.accentColor,
        );
      }
      world.bus.emit('enemyAttack', { enemyId: boss.id, archetype: 'boss', x: boss.x, y: boss.y, variant: 'volley' });
      boss.attackState = 'recovery';
      boss.attackTimer = 0.48;
    },
  },
  colossus_pizza_walls: makePizzaWallsHandler(false),
  colossus_lunar_vortex: makePizzaWallsHandler(true),
  colossus_orbital_adds: {
    windup({ boss }) {
      boss.bossTelegraphKind = 'finale';
      boss.telegraphDuration = 0.52;
    },
    release({ world, boss, cfg }) {
      spawnBossAddCapped(world, 'blinker', boss.x - 115, boss.y + 15, 0.58);
      spawnBossAddCapped(world, 'sniper', boss.x + 115, boss.y + 15, 0.58);
      for (let k = 0; k < 8; k++) {
        const a = (k * Math.PI * 2) / 8;
        spawnBossOrb(
          world,
          boss.x + Math.cos(a) * (boss.radius + 8),
          boss.y + Math.sin(a) * (boss.radius + 8),
          a,
          310,
          7,
          2.5,
          cfg.accentColor,
        );
      }
      world.bus.emit('enemyAttack', { enemyId: boss.id, archetype: 'boss', x: boss.x, y: boss.y, variant: 'summon' });
      boss.attackState = 'recovery';
      boss.attackTimer = 0.6;
    },
  },
});
