/**
 * Sigil Acolyte [Q] Active Skill: Sello de Convergencia.
 * Supports Pyro, Cryo, and Volt `active_mod` / `keystone` flags.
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

export const executeSigilAcolyteSkill: ClassSkillExecutor = ({
  world,
  player,
  mods,
  elemScale,
  overflowRadMult,
  aimWorldX,
  aimWorldY,
}) => {
  const pt = resolveAimTarget(world, player, 280, aimWorldX, aimWorldY);
  const radius = Math.round(135 * overflowRadMult);
  const dmg = Math.round(56 * elemScale);
  const flagArr = [...mods.flags];

  pushClassZone(world, {
    kind: 'convergence_seal',
    ownerSlot: player.slot,
    x: pt.x,
    y: pt.y,
    radius,
    timer: 0.45,
    maxTimer: 0.45,
    color: TRADE_HEX.sigil_acolyte,
    secondaryColor: '#38bdf8',
    damage: dmg,
    flags: flagArr,
  });

  if (mods.flags.has('q_acolyte_double_pyre')) {
    const pt2 = clampClassSkillTarget(
      world,
      pt.x + Math.cos(player.aimAngle + 1.2) * 78,
      pt.y + Math.sin(player.aimAngle + 1.2) * 78,
    );
    pushClassZone(world, {
      kind: 'pyre_seal',
      ownerSlot: player.slot,
      x: pt2.x,
      y: pt2.y,
      radius: Math.round(radius * 0.88),
      timer: 0.55,
      maxTimer: 0.55,
      color: '#f97316',
      secondaryColor: '#fde047',
      damage: Math.round(dmg * 0.85),
      flags: flagArr,
    });
  }

  world.spawnParticles(pt.x, pt.y, TRADE_HEX.sigil_acolyte, 16, 180, [2.2, 4.4]);
  plantTool(world, player, 'beacon', pt.x, pt.y);
  emitClassAbilityUsed(world, pt.x, pt.y, 0);
};
