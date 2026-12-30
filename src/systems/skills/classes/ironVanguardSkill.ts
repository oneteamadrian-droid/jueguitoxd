/**
 * Iron Vanguard [Q] Active Skill: a blow on the ground, and a parapet.
 * Supports Bastion, Breaker, and Siege `active_mod` / `keystone` flags.
 */
import { TRADE_HEX } from '../../../data/visualPalette';
import {
  clampClassSkillTarget,
  emitClassAbilityUsed,
  type ClassSkillExecutor,
} from './classSkillShared';
import { plantTool, TOOL_RULES } from '../tradeTools';

export const executeIronVanguardSkill: ClassSkillExecutor = ({
  world,
  player,
  mods,
  overflowRadMult,
}) => {
  const radius = Math.round(190 * overflowRadMult);
  const dmg = Math.round(44 * (1 + mods.meleeDamagePct));
  player.aegisReflectTimer = mods.flags.has('q_vanguard_reflect') ? 0.75 : 0.45;
  player.classShieldCharges = Math.min(2, (player.classShieldCharges ?? 0) + 1);
  world.spawnShockwave(player.x, player.y, radius, TRADE_HEX.iron_vanguard, 0.36);
  world.spawnParticles(player.x, player.y, TRADE_HEX.iron_vanguard, 22, 300, [2.4, 5.2]);

  for (const e of world.enemies) {
    if (e.dying) continue;
    const dx = e.x - player.x;
    const dy = e.y - player.y;
    const dist = Math.hypot(dx, dy);
    if (dist <= radius + e.radius) {
      const nx = dist > 0.1 ? dx / dist : 0;
      const ny = dist > 0.1 ? dy / dist : -1;
      e.stunTimer = Math.max(e.stunTimer ?? 0, 1.1);
      e.fractureTimer = Math.max(e.fractureTimer ?? 0, 3.8);
      if (mods.flags.has('q_vanguard_molten_ring')) {
        e.shield = 0;
        e.burnTimer = Math.max(e.burnTimer ?? 0, 4.0);
      }
      world.damageEnemy(e, dmg, nx * 360, ny * 360, false);
    }
  }

  if (mods.flags.has('vanguard_ally_bulwark')) {
    for (const ally of world.playersInCircle(player.x, player.y, radius + 40)) {
      if (ally.slot !== player.slot) {
        ally.invulnTimer = Math.max(ally.invulnTimer, 0.6);
        ally.classShieldCharges = Math.min(2, (ally.classShieldCharges ?? 0) + 1);
      }
    }
  }

  if (mods.flags.has('q_vanguard_molten_ring') && world.statusZones.length < 10) {
    world.statusZones.push({
      id: world.allocId(),
      kind: 'fire',
      x: player.x,
      y: player.y,
      radius: 135,
      life: 3.8,
      maxLife: 3.8,
      dps: 26,
      tickAccum: 0,
      ownerSlot: player.slot,
    });
  }

  if (mods.flags.has('q_vanguard_siege_turret')) {
    const ownTurrets = world.turrets.filter((t) => t.ownerSlot === player.slot);
    if (ownTurrets.length < 2) {
      const pt = clampClassSkillTarget(
        world,
        player.x + Math.cos(player.aimAngle) * 52,
        player.y + Math.sin(player.aimAngle) * 52,
      );
      world.turrets.push({
        id: world.allocId(),
        ownerSlot: player.slot,
        weaponId: 'shotgun',
        x: pt.x,
        y: pt.y,
        aimAngle: player.aimAngle,
        life: 9.0 * (1 + mods.turretLifePct),
        maxLife: 9.0 * (1 + mods.turretLifePct),
        fireCooldown: 0.25,
        fireInterval: Math.max(0.28, 0.52 / (1 + mods.turretFireRatePct)),
        damage: 24,
        color: TRADE_HEX.iron_vanguard,
      });
    }
  }

  if (mods.flags.has('keystone_siege_salvo')) {
    const target =
      world.enemies.find(
        (e) => !e.dying && ((e.fractureTimer ?? 0) > 0 || (e.stunTimer ?? 0) > 0),
      ) ?? world.enemies.find((e) => !e.dying);
    if (target) {
      for (const t of world.turrets) {
        if (t.ownerSlot !== player.slot) continue;
        const ang = Math.atan2(target.y - t.y, target.x - t.x);
        world.spawnProjectile({
          owner: 'player',
          kind: 'rocket',
          x: t.x,
          y: t.y,
          vx: Math.cos(ang) * 540,
          vy: Math.sin(ang) * 540,
          radius: 7,
          damage: 44,
          splashRadius: 92,
          selfDamage: 0,
          maxLife: 1.4,
          pierceLeft: 0,
          relicGen: 1,
          color: '#f97316',
        });
      }
    }
  }

  const { ahead } = TOOL_RULES.parapet;
  const front = clampClassSkillTarget(world, player.x + Math.cos(player.aimAngle) * ahead, player.y + Math.sin(player.aimAngle) * ahead);
  plantTool(world, player, 'parapet', front.x, front.y, player.aimAngle);
  emitClassAbilityUsed(world, player.x, player.y, 1);
};
