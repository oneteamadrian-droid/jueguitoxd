/**
 * Abyss Stalker [Q] Active Skill: Paso de Cuchilla.
 * Supports Shadow, Executioner, and Hematic `active_mod` / `keystone` flags.
 */
import { HEAL_HEX, PLAYER_SLASH_HEX, TRADE_HEX } from '../../../data/visualPalette';
import { tryConsumeRoomCombatHeal } from '../../../core/combat/combatCaps';
import { clampEntityToArena } from '../../../core/World';
import { isLevantado } from '../../corpseRising';
import {
  clampClassSkillTarget,
  emitClassAbilityUsed,
  pushClassZone,
  type ClassSkillExecutor,
} from './classSkillShared';
import { plantTool } from '../tradeTools';

export const executeAbyssStalkerSkill: ClassSkillExecutor = ({
  world,
  player,
  mods,
  cooldown,
}) => {
  const startX = player.x;
  const startY = player.y;
  const dist = 225;
  const rawEnd = clampClassSkillTarget(
    world,
    startX + Math.cos(player.aimAngle) * dist,
    startY + Math.sin(player.aimAngle) * dist,
  );
  player.x = rawEnd.x;
  player.y = rawEnd.y;
  clampEntityToArena(player, world.room);
  player.invulnTimer = Math.max(player.invulnTimer, 0.3);
  player.predatorBuffTimer = 2.6;

  const dmg = Math.round(52 * (1 + mods.damagePct));
  world.spawnBeamFlash(startX, startY, player.x, player.y, TRADE_HEX.abyss_stalker, 11, 0.22);
  world.spawnSlashEffect(player.x, player.y, player.aimAngle, 92, Math.PI * 0.9, TRADE_HEX.abyss_stalker);

  let hitMarkedOrKilled = false;
  let bleedingHits = 0;
  const dx = player.x - startX;
  const dy = player.y - startY;
  const lenSq = Math.max(1, dx * dx + dy * dy);

  for (const e of world.enemies) {
    if (e.dying) continue;
    const t = Math.max(0, Math.min(1, ((e.x - startX) * dx + (e.y - startY) * dy) / lenSq));
    const nx = startX + t * dx;
    const ny = startY + t * dy;
    if (Math.hypot(e.x - nx, e.y - ny) <= e.radius + 46) {
      const wasMarked = (e.markTimer ?? 0) > 0;
      const wasBleeding = (e.bleedTimer ?? 0) > 0;
      if (wasBleeding) bleedingHits += e.isBoss ? 2 : 1;
      e.bleedTimer = Math.max(e.bleedTimer ?? 0, 4.2);
      e.markTimer = Math.max(e.markTimer ?? 0, 4.5);
      const res = world.damageEnemy(e, dmg, 0, 0, true);
      if (wasMarked || (res.killed && !isLevantado(e))) hitMarkedOrKilled = true;
    }
  }

  // Delayed slashing echo at midpoint
  pushClassZone(world, {
    kind: 'blade_echo',
    ownerSlot: player.slot,
    x: (startX + player.x) * 0.5,
    y: (startY + player.y) * 0.5,
    radius: 96,
    timer: 0.35,
    maxTimer: 0.35,
    color: TRADE_HEX.abyss_stalker,
    secondaryColor: '#d92638',
    damage: Math.round(dmg * 0.7),
    flags: [...mods.flags],
  });

  if (mods.flags.has('q_stalker_reset_blade') && hitMarkedOrKilled) {
    player.classSkillCooldownTimer = +(cooldown * 0.55).toFixed(2);
    player.dashCooldownTimer = 0;
    world.spawnFloatingText(player.x, player.y - 54, '¡ECO INCESANTE!', TRADE_HEX.abyss_stalker, 'callout', 1.0);
  }

  if (mods.flags.has('q_stalker_pierce_lance')) {
    world.spawnProjectile({
      owner: 'player',
      kind: 'bolt',
      x: player.x,
      y: player.y,
      vx: Math.cos(player.aimAngle) * 1120,
      vy: Math.sin(player.aimAngle) * 1120,
      radius: 6,
      damage: Math.round(dmg * 1.1),
      manaRefund: 8,
      maxLife: 0.9,
      pierceLeft: 5,
      relicGen: 1,
      color: '#fde047',
    });
  }

  if (
    mods.flags.has('q_stalker_blood_reap') &&
    bleedingHits >= 2 &&
    (player.bloodReapCdTimer ?? 0) <= 0 &&
    tryConsumeRoomCombatHeal(world, player, 1, '+1 HP (COSECHA)', HEAL_HEX) > 0
  ) {
    player.bloodReapCdTimer = 10.0;
  }

  if (mods.flags.has('keystone_echo_chain')) {
    for (const e of world.enemies) {
      if (!e.dying && (e.markTimer ?? 0) > 0 && Math.hypot(e.x - player.x, e.y - player.y) <= 260) {
        world.spawnBeamFlash(player.x, player.y, e.x, e.y, PLAYER_SLASH_HEX, 4, 0.16);
        world.damageEnemy(e, Math.round(dmg * 0.65), 0, 0, true);
      }
    }
  }

  plantTool(world, player, 'snare', startX, startY);
  emitClassAbilityUsed(world, player.x, player.y, 0);
};
