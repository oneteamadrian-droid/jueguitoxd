import type { BossAttackKind } from '../../../data/bosses';
import {
  releaseExtraDash,
  releaseFlankBlink,
  setFlankBlinkWindup,
  setPunishRecovery,
  spawnSweepingSpokes,
  updateExtraDashActive,
} from './bossPatternMoves';
import {
  createBossPatternModule,
  spawnBossMortarCapped,
} from './bossPatternShared';

export type AshenTyrantAttack = Extract<BossAttackKind, `tyrant_${string}`>;

export const ashenTyrantPatterns = createBossPatternModule<AshenTyrantAttack>({
  tyrant_spear_thrust: {
    windup({ boss }) {
      boss.bossTelegraphKind = 'charge';
      boss.telegraphDuration = 0.5;
    },
    release({ world, boss, chillMult }) {
      releaseExtraDash(world, boss, chillMult, 0.36, 4.4);
    },
    updateActive({ world, boss, cfg }) {
      updateExtraDashActive(world, boss, cfg, 8, false);
    },
  },
  tyrant_crimson_spin: {
    windup({ boss }) {
      boss.bossTelegraphKind = 'charge';
      boss.telegraphDuration = 0.56;
    },
    release({ world, boss, chillMult }) {
      releaseExtraDash(world, boss, chillMult, 0.44, 3.9);
    },
    updateActive({ world, boss, cfg }) {
      updateExtraDashActive(world, boss, cfg, 12, false);
    },
  },
  tyrant_cast_skulls: {
    windup({ boss }) {
      boss.bossTelegraphKind = 'finale';
      boss.telegraphDuration = 0.52;
    },
    release({ world, boss, player, cfg }) {
      const toPlayer = Math.atan2(player.y - boss.y, player.x - boss.x);
      for (let i = 0; i < 3; i++) {
        const a = toPlayer + (i * Math.PI * 2) / 3;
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
  tyrant_hellfire_beams: {
    windup({ boss }) {
      boss.bossTelegraphKind = 'sigil_cross';
      boss.telegraphDuration = 0.54;
    },
    release({ world, boss, player, cfg }) {
      const toPlayer = Math.atan2(player.y - boss.y, player.x - boss.x);
      spawnSweepingSpokes(world, boss, 3, toPlayer + 0.35, 0.3, cfg.accentColor, 'Haces del Inframundo', 24, 0.95);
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
  },
  tyrant_shadow_ambush: {
    windup({ world, boss, player }) {
      setFlankBlinkWindup(world, boss, player, 140);
    },
    release({ world, boss, player, cfg }) {
      releaseFlankBlink(world, boss, player, cfg, 'fire');
    },
  },
  tyrant_underworld_fury: {
    windup({ boss }) {
      boss.bossTelegraphKind = 'finale';
      boss.telegraphDuration = 0.52;
    },
    release({ world, boss, player, cfg }) {
      const toPlayer = Math.atan2(player.y - boss.y, player.x - boss.x);
      spawnSweepingSpokes(world, boss, 4, toPlayer + 0.35, 0.3, cfg.accentColor, 'Haces del Inframundo', 24, 0.95);
      for (let i = 0; i < 3; i++) {
        spawnBossMortarCapped(
          world,
          player.x + world.rngs.ai.range(-120, 120),
          player.y + world.rngs.ai.range(-120, 120),
          66,
          0.85 + i * 0.18,
          cfg.sigilColor,
          'fire',
        );
      }
      world.bus.emit('enemyAttack', { enemyId: boss.id, archetype: 'boss', x: boss.x, y: boss.y, variant: 'finale' });
      setPunishRecovery(world, boss, 1.05);
    },
  },
});
