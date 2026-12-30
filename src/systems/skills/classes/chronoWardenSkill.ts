/**
 * Chrono Warden [Q] Active Skill: Cúpula de Éxtasis.
 * Supports Stasis, Orbital, and Rift `active_mod` / `keystone` flags.
 */
import { TRADE_HEX } from '../../../data/visualPalette';
import {
  emitClassAbilityUsed,
  findHighestHpLivingEnemy,
  pushClassZone,
  resolveAimTarget,
  type ClassSkillExecutor,
} from './classSkillShared';
import { plantTool } from '../tradeTools';

export const executeChronoWardenSkill: ClassSkillExecutor = ({
  world,
  player,
  mods,
  elemScale,
  aimWorldX,
  aimWorldY,
}) => {
  const pt = resolveAimTarget(world, player, 280, aimWorldX, aimWorldY);
  const radius = 165;
  const dmg = Math.round(38 * elemScale);
  world.spawnShockwave(pt.x, pt.y, radius, TRADE_HEX.chrono_warden, 0.36);

  pushClassZone(world, {
    kind: 'stasis_dome',
    ownerSlot: player.slot,
    x: pt.x,
    y: pt.y,
    radius,
    timer: 2.6,
    maxTimer: 2.6,
    color: TRADE_HEX.chrono_warden,
    secondaryColor: '#fde047',
    damage: dmg,
    flags: [...mods.flags],
    accumDamage: 0,
    tickAccum: 0,
  });

  if (mods.flags.has('chrono_orbital_blades')) {
    player.classOrbitalTimer = 5.0;
  }

  let converted = 0;
  if (mods.flags.has('q_chrono_bullet_convert')) {
    world.projectiles.forEachActive((proj) => {
      if (proj.owner !== 'enemy') return;
      if (Math.hypot(proj.x - pt.x, proj.y - pt.y) <= radius + proj.radius) {
        world.projectiles.release(proj);
        if (converted < 6) {
          converted += 1;
          const a = (converted * Math.PI) / 3;
          world.spawnProjectile({
            owner: 'player',
            kind: 'stinger',
            x: proj.x,
            y: proj.y,
            vx: Math.cos(a) * 760,
            vy: Math.sin(a) * 760,
            radius: 5,
            damage: 28,
            manaRefund: 0,
            maxLife: 0.75,
            pierceLeft: 0,
            relicGen: 1,
            color: TRADE_HEX.chrono_warden,
          });
        }
      }
    });
  }

  if (mods.flags.has('q_chrono_chakram_fan')) {
    for (let k = 0; k < 4; k++) {
      const a = player.aimAngle + (k - 1.5) * 0.28;
      world.spawnProjectile({
        owner: 'player',
        kind: 'chakram',
        x: player.x,
        y: player.y,
        vx: Math.cos(a) * 720,
        vy: Math.sin(a) * 720,
        radius: 9,
        damage: 34,
        manaRefund: 0,
        maxLife: 1.05,
        pierceLeft: 3,
        bouncesLeft: 2,
        relicGen: 1,
        color: '#fde047',
      });
    }
  }

  if (mods.flags.has('q_chrono_rift_pulses')) {
    const target = findHighestHpLivingEnemy(world);
    if (target) {
      const baseAng = Math.atan2(target.y - pt.y, target.x - pt.x);
      for (const d of [-0.16, 0, 0.16]) {
        world.spawnProjectile({
          owner: 'player',
          kind: 'stinger',
          x: pt.x,
          y: pt.y,
          vx: Math.cos(baseAng + d) * 780,
          vy: Math.sin(baseAng + d) * 780,
          radius: 5.5,
          damage: 26,
          manaRefund: 0,
          maxLife: 0.9,
          pierceLeft: 1,
          relicGen: 1,
          color: '#a855f7',
        });
      }
    }
  }

  for (const e of world.enemies) {
    if (!e.dying && Math.hypot(e.x - pt.x, e.y - pt.y) <= radius + e.radius) {
      e.freezeTimer = Math.max(e.freezeTimer, 2.6);
      e.markTimer = Math.max(e.markTimer ?? 0, 4.0);
      world.damageEnemy(e, dmg, 0, 0, false);
    }
  }

  plantTool(world, player, 'charge', pt.x, pt.y);
  emitClassAbilityUsed(world, pt.x, pt.y, converted);
};
