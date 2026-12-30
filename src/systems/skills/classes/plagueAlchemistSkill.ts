/**
 * Plague Alchemist [Q] Active Skill: Alambique Volátil.
 * Supports Apothecary, Blight, and Mutagen `active_mod` / `keystone` flags.
 */
import { TRADE_HEX } from '../../../data/visualPalette';
import {
  clampClassSkillTarget,
  emitClassAbilityUsed,
  pushClassZone,
  resolveAimTarget,
  type ClassSkillExecutor,
} from './classSkillShared';
import { plantTool } from '../tradeTools';

export const executePlagueAlchemistSkill: ClassSkillExecutor = ({
  world,
  player,
  mods,
  elemScale,
  aimWorldX,
  aimWorldY,
}) => {
  const center = resolveAimTarget(world, player, 280, aimWorldX, aimWorldY);
  const points = mods.flags.has('q_alchemist_triple_flask')
    ? [
        center,
        clampClassSkillTarget(
          world,
          center.x + Math.cos(player.aimAngle + 0.7) * 84,
          center.y + Math.sin(player.aimAngle + 0.7) * 84,
        ),
        clampClassSkillTarget(
          world,
          center.x + Math.cos(player.aimAngle - 0.7) * 84,
          center.y + Math.sin(player.aimAngle - 0.7) * 84,
        ),
      ]
    : [center];

  const radius = 145;
  const dmg = Math.round(44 * elemScale);

  for (const pt of points) {
    world.spawnShockwave(pt.x, pt.y, radius, TRADE_HEX.plague_alchemist, 0.34);
    world.spawnParticles(pt.x, pt.y, TRADE_HEX.plague_alchemist, 18, 240, [2.4, 4.8]);
    pushClassZone(world, {
      kind: 'alchemist_cloud',
      ownerSlot: player.slot,
      x: pt.x,
      y: pt.y,
      radius,
      timer: 4.0,
      maxTimer: 4.0,
      color: TRADE_HEX.plague_alchemist,
      secondaryColor: '#2ea893',
      damage: 14,
      flags: [...mods.flags],
      tickAccum: 0,
    });

    for (const e of world.enemies) {
      if (e.dying) continue;
      if (Math.hypot(e.x - pt.x, e.y - pt.y) <= radius + e.radius) {
        const hadStatus = e.freezeTimer > 0 || (e.burnTimer ?? 0) > 0 || e.poisonTimer > 0;
        e.poisonTimer = Math.max(e.poisonTimer, 4.5);
        e.fractureTimer = Math.max(e.fractureTimer ?? 0, 3.2);
        world.damageEnemy(e, dmg, 0, 0, false);
        if (mods.flags.has('q_alchemist_detonate_all') && hadStatus) {
          world.triggerElementalReaction(e, e.freezeTimer > 0 ? 'thermal_shock' : 'acid_burst');
        }
      }
    }

    // Co-op Apothecary ally panacea / cleanse
    for (const ally of world.playersInCircle(pt.x, pt.y, radius + 24)) {
      if (mods.flags.has('alchemist_cleanse_pulse')) {
        ally.freezeTimer = 0;
        ally.poisonTimer = 0;
      }
      if (mods.flags.has('q_alchemist_panacea')) {
        ally.classShieldCharges = Math.min(2, (ally.classShieldCharges ?? 0) + 1);
      }
    }
  }

  plantTool(world, player, 'lime', center.x, center.y);
  emitClassAbilityUsed(world, center.x, center.y, 0);
};
