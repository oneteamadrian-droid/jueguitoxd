import type { BossAttackKind } from '../../../data/bosses';
import {
  releaseExtraDash,
  setPunishRecovery,
  setSeismicTargetWindup,
  spawnSweepingSpokes,
  updateExtraDashActive,
} from './bossPatternMoves';
import {
  createBossPatternModule,
  spawnBossMortarCapped,
  spawnBossOrb,
  type BossAttackHandler,
} from './bossPatternShared';
import { onAdaPatternRelease } from './adaNarrativeAI';

export type CinderSeraphAttack = Extract<BossAttackKind, `seraph_${string}`>;

function makeWingBarrageHandler(withEclipse: boolean): BossAttackHandler {
  return {
    windup({ boss }) {
      boss.bossTelegraphKind = 'finale';
      boss.telegraphDuration = 0.52;
    },
    release({ world, boss, player, cfg }) {
      const toPlayer = Math.atan2(player.y - boss.y, player.x - boss.x);
      for (const wing of [-0.55, 0.55]) {
        for (let k = 0; k < 4; k++) {
          const a = toPlayer + wing + (k - 1.5) * 0.14;
          spawnBossOrb(
            world,
            boss.x + Math.cos(a) * (boss.radius + 10),
            boss.y + Math.sin(a) * (boss.radius + 10),
            a,
            355 + k * 25,
            7,
            2.4,
            cfg.accentColor,
          );
        }
      }
      if (withEclipse) {
        spawnSweepingSpokes(world, boss, 3, toPlayer + 0.5, 0.28, cfg.sigilColor, 'Eclipse de Brasas', 24, 0.9);
      }
      onAdaPatternRelease(world, boss);
      world.bus.emit('enemyAttack', { enemyId: boss.id, archetype: 'boss', x: boss.x, y: boss.y, variant: 'volley' });
      boss.attackState = 'recovery';
      boss.attackTimer = 0.54;
    },
  };
}

export const cinderSeraphPatterns = createBossPatternModule<CinderSeraphAttack>({
  seraph_wing_barrage: makeWingBarrageHandler(false),
  seraph_solar_halo: makeWingBarrageHandler(false),
  seraph_eclipse_burn: makeWingBarrageHandler(true),
  seraph_cinder_dive: {
    windup({ boss }) {
      boss.bossTelegraphKind = 'charge';
      boss.telegraphDuration = 0.56;
    },
    release({ world, boss, chillMult }) {
      onAdaPatternRelease(world, boss);
      releaseExtraDash(world, boss, chillMult, 0.44, 3.9);
    },
    updateActive({ world, boss, cfg }) {
      updateExtraDashActive(world, boss, cfg, 8, true, 'fire');
    },
  },
  seraph_pyre_pillars: {
    windup({ boss }) {
      boss.bossTelegraphKind = 'finale';
      boss.telegraphDuration = 0.52;
    },
    release({ world, boss, player, cfg }) {
      const toPlayer = Math.atan2(player.y - boss.y, player.x - boss.x);
      for (let i = 0; i < 4; i++) {
        const a = toPlayer + (i * Math.PI * 2) / 4;
        spawnBossMortarCapped(
          world,
          player.x + Math.cos(a) * 130,
          player.y + Math.sin(a) * 130,
          68,
          0.92 + i * 0.14,
          cfg.accentColor,
          'fire',
        );
      }
      onAdaPatternRelease(world, boss);
      world.bus.emit('enemyAttack', {
        enemyId: boss.id,
        archetype: 'boss',
        x: boss.x,
        y: boss.y,
        variant: 'mortar_ring',
      });
      boss.attackState = 'recovery';
      boss.attackTimer = 0.52;
    },
  },
  seraph_ash_descent: {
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
      for (let k = 0; k < 8; k++) {
        const a = (k * Math.PI * 2) / 8;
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
      spawnBossMortarCapped(world, boss.x, boss.y, 82, 1.04, cfg.accentColor, 'fire', boss.isHeavyTelegraph);
      onAdaPatternRelease(world, boss);
      world.bus.emit('enemyAttack', { enemyId: boss.id, archetype: 'boss', x: boss.x, y: boss.y, variant: 'slam' });
      setPunishRecovery(world, boss, 1.0);
    },
  },
});
