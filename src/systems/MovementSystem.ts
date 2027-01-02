import { clampEntityToArena, resolveCircleVsCircle, resolveCircleVsRect, type World } from '../core/World';
import { tryOpenSecretWallAt } from '../core/world/balanceScaling';
import { getWorldTacticalProps, isSolidTacticalProp } from '../core/world/tacticalRoomProps';
import { getVfxRng } from '../core/world/worldVfx';
import { FEEL } from '../data/feel';
import type { PlayerInputSource } from '../engine/InputManager';
import { getEffectiveDashCooldown } from './RelicSystem';
import { getExpandedRelicStats, hasAnchorRule } from './relicExpandedHooks';
import { getBrineWadeFactor, holdAtSluice } from './brineFlight';
import { getTiredDashMult, getTiredSpeedMult, stepSeated } from './descentState';
import { onPlayerDashRelics } from './relicMobilityHooks';
import { onClassSkillPlayerDash } from './skills/skillCombatHooks';
import { onEquipmentPlayerDash, tickPlayerEquipmentTimers } from './rpg/equipmentCombatHooks';
import { onSynergyDash } from './synergyCombatHooks';
import { biteOfRain, isRainPoison, poisonRateOf } from './corrosiveRain';
import { resolveWorldRegionActorCollision } from './worldRegionCollision';
import { canPlayerCrawlWhileDowned, REVIVE_CRAWL_SPEED_MULT } from './coopSynergyAndRescue';
import { cancelMedkitChannel, getMedkitMoveSpeedMultiplier } from './medkitSystem';
import {
  getMovementFeelRuntime,
  MOVEMENT_FEEL,
  recordDashLaunchFeel,
  stepMovementInertia,
  stepPlayerWeightFeedback,
} from './movementFeel';
import { holdAtEnding } from './endings/endingRunner';

const DASH_DURATION = 0.14;

/**
 * Updates player locomotion, buffered dash with i-frames, elemental status effects
 * (cryo slow & venom exposure), squash-and-stretch recovery, and non-square arena collisions.
 */
export function updateMovementSystem(world: World, input: PlayerInputSource, dt: number): void {
  const player = world.player;
  const vfxRng = getVfxRng(world);
  player.prevX = player.x;
  player.prevY = player.y;

  // Timers
  if (player.invulnTimer > 0) player.invulnTimer = Math.max(0, player.invulnTimer - dt);
  if (player.dashCooldownTimer > 0) player.dashCooldownTimer = Math.max(0, player.dashCooldownTimer - dt);
  if ((player.rpgPostDashCritTimer ?? 0) > 0) {
    player.rpgPostDashCritTimer = Math.max(0, (player.rpgPostDashCritTimer ?? 0) - dt);
  }
  if (player.freezeTimer > 0) player.freezeTimer = Math.max(0, player.freezeTimer - dt);
  tickPlayerEquipmentTimers(world, player, dt);
  if (player.poisonTimer > 0) {
    const isRain = isRainPoison(world, player);
    player.poisonExposure += dt * poisonRateOf(world, player);
    player.poisonTimer = Math.max(0, player.poisonTimer - dt);
    if (vfxRng.chance(0.22)) {
      world.spawnParticles(player.x, player.y, '#84cc16', 1, 55, [2, 3.5]);
    }
    if (player.poisonExposure >= 1.45) {
      if (!isRain) {
        player.poisonExposure = 0;
        world.damagePlayer(1, 'Nube Tóxica');
      } else if (biteOfRain(world)) player.poisonExposure = 0;
    }
  } else if (player.poisonExposure > 0) {
    player.poisonExposure = Math.max(0, player.poisonExposure - dt * 0.6);
  }

  // Delayed trailing damage bar
  if (player.trailHp > player.hp) {
    player.trailHp = Math.max(player.hp, player.trailHp - dt * 2.4);
  } else {
    player.trailHp = player.hp;
  }

  // Keep legacy scaleX/scaleY mirrors synchronized with visual squash state
  player.scaleX = player.squashX;
  player.scaleY = player.squashY;

  // Combo decay if player stops landing hits
  // The combo is shared by the whole squad: only the lead player's pass decays it (once per tick).
  const visorColor = (player.slot === world.localSlot ? world.appearance : player.appearance).visorColor;
  const isLeadPlayer = world.players.length <= 1 || player === world.players[0];
  if (!isLeadPlayer) {
    // no-op
  } else if (world.comboDecayTimer > 0) {
    world.comboDecayTimer = Math.max(0, world.comboDecayTimer - dt);
  } else if (world.combo > 1.0) {
    world.combo = Math.max(1.0, +(world.combo - dt * 0.65).toFixed(2));
  }

  if (player.hp <= 0) {
    if (canPlayerCrawlWhileDowned(world, player)) {
      const snapDown = input.getSnapshot();
      const crawlSpeed = player.stats.moveSpeed * REVIVE_CRAWL_SPEED_MULT;
      player.vx = snapDown.moveX * crawlSpeed;
      player.vy = snapDown.moveY * crawlSpeed;
      player.x += player.vx * dt;
      player.y += player.vy * dt;
      resolveWorldRegionActorCollision(world, player, false);
      clampEntityToArena(player, world.room);
      return;
    }
    player.vx *= 0.85;
    player.vy *= 0.85;
    return;
  }

  const snap = input.getSnapshot();
  const dashDisabled = hasAnchorRule(player, 'no_dash_double_shot');

  // Aim orientation toward virtual twin-stick or world pointer
  if (snap.virtualAimActive) {
    player.aimAngle = snap.virtualAimAngle;
  } else if (snap.pointer.inside) {
    player.aimAngle = Math.atan2(snap.pointer.worldY - player.y, snap.pointer.worldX - player.x);
  }

  if (stepSeated(world, player, Math.hypot(snap.moveX, snap.moveY) > 0.2 || snap.interactHeld === true, dt)) {
    input.consumeDashBuffer();
    return;
  }

  // Trigger buffered Dash (disabled if holding Anchor relic Fortaleza Gemela)
  if (!dashDisabled && player.dashTimer <= 0 && player.dashCooldownTimer <= 0 && input.consumeDashBuffer()) {
    const hasMove = Math.abs(snap.moveX) > 0.01 || Math.abs(snap.moveY) > 0.01;
    player.dashDirX = hasMove ? snap.moveX : Math.cos(player.aimAngle);
    player.dashDirY = hasMove ? snap.moveY : Math.sin(player.aimAngle);
    player.dashTimer = DASH_DURATION;
    const baseDashCd = getEffectiveDashCooldown(player) * getTiredDashMult(world, player.slot);
    const feelRt = recordDashLaunchFeel(world, player);
    const isThirdDashExposed = feelRt.dashChain >= 3;
    player.dashCooldownTimer = isThirdDashExposed
      ? +(baseDashCd * MOVEMENT_FEEL.thirdDashCooldownMult).toFixed(3)
      : baseDashCd;
    if (isThirdDashExposed && player.mana > 0) {
      player.mana = Math.max(0, player.mana - MOVEMENT_FEEL.thirdDashFatigueMana);
    }
    cancelMedkitChannel(world, player, 'dash');
    player.rpgPostDashCritTimer = 1.25;

    const dashMana = player.buildSnapshot?.itemBonuses.dashReloadMana ?? 0;
    if (dashMana > 0) world.restoreMana(dashMana, false);
    if (player.buildSnapshot?.itemBonuses.specialRules.has('dash_shadow_mine')) {
      world.detonateExplosion(player.x, player.y, 74, 30, 0, 'explosive', false);
    }

    // Stretch along the dash direction while keeping sprite orientation readable
    const dirLenSq = player.dashDirX * player.dashDirX + player.dashDirY * player.dashDirY || 1;
    const horizWeight = (player.dashDirX * player.dashDirX) / dirLenSq;
    const stretch = FEEL.squash.playerDash.x;
    const compress = FEEL.squash.playerDash.y;
    player.squashX = compress + (stretch - compress) * horizWeight;
    player.squashY = stretch - (stretch - compress) * horizWeight;
    player.scaleX = player.squashX;
    player.scaleY = player.squashY;

    world.spawnParticles(player.x, player.y, '#22d3ee', 10, 210, [2, 4]);
    onPlayerDashRelics(world, player, player.dashDirX, player.dashDirY);
    onClassSkillPlayerDash(world, player, player.dashDirX, player.dashDirY);
    onEquipmentPlayerDash(world, player, player.dashDirX, player.dashDirY);
    onSynergyDash(world, player, player.dashDirX, player.dashDirY);
    if (player.activeWeapon === 'gauss_repeater' && (player.triggerHeat ?? 0) > 0) {
      player.triggerHeat = 0;
    } else if (player.activeWeapon === 'plague_claws') {
      player.meleeComboStep = 2;
      player.meleeComboResetTimer = 1.4;
    }
    world.bus.emit('playerDashed', {
      x: player.x,
      y: player.y,
      dirX: player.dashDirX,
      dirY: player.dashDirY,
    });
  } else if (dashDisabled) {
    input.consumeDashBuffer();
  }

  let brakingSkid = false;
  if (player.dashTimer > 0) {
    player.dashTimer = Math.max(0, player.dashTimer - dt);
    const dashSpeedMult = player.buildSnapshot?.dashSpeedMult ?? 1;
    player.vx = player.dashDirX * player.stats.dashSpeed * dashSpeedMult;
    player.vy = player.dashDirY * player.stats.dashSpeed * dashSpeedMult;
    world.spawnDashGhost(player.x, player.y, player.aimAngle, visorColor);
    if (vfxRng.chance(0.72)) {
      world.spawnParticles(player.x, player.y, visorColor, 1, 75, [2, 3.8]);
    }
  } else {
    const trackFactor = player.trackingActive ? 0.84 : 1.0;
    const chillFactor = player.freezeTimer > 0 ? 0.65 : 1.0;
    const commitFactor = (player.commitmentSlowTimer ?? 0) > 0 ? 0.8 : 1.0;
    const medkitFactor = getMedkitMoveSpeedMultiplier(world, player.slot);
    const exposedFactor = getMovementFeelRuntime(world, player.slot).dashExposed
      ? MOVEMENT_FEEL.thirdDashRecoverySpeedMult
      : 1.0;
    const rpgMove = player.buildSnapshot?.moveSpeedPct ?? player.rpgBonuses?.moveSpeedPct ?? 0;
    const relicSpeedMult = 1 + getExpandedRelicStats(player).moveSpeedPct + rpgMove;
    const speedMult = relicSpeedMult * trackFactor * chillFactor * commitFactor * medkitFactor * exposedFactor * getBrineWadeFactor(world, player) * getTiredSpeedMult(world, player.slot);
    const targetVx = snap.moveX * player.stats.moveSpeed * speedMult;
    const targetVy = snap.moveY * player.stats.moveSpeed * speedMult;
    const step = stepMovementInertia(player.vx, player.vy, targetVx, targetVy, dt);
    player.vx = step.vx;
    player.vy = step.vy;
    brakingSkid = step.brakingSkid;
  }

  player.x += player.vx * dt;
  player.y += player.vy * dt;

  // Dashing directly into a cracked Secret Wall breaks it open!
  if (player.dashTimer > 0) {
    tryOpenSecretWallAt(world, player.x, player.y, player.radius + 16, 'charged_dash');
  }

  const movedDist = Math.hypot(player.x - player.prevX, player.y - player.prevY);
  player.walkDistance += movedDist;
  stepPlayerWeightFeedback(world, player, movedDist, brakingSkid, dt);

  // Non-square perimeter wall blocks, interior pillars, intact hazard barrels, and arena bounds
  for (let i = 0; i < world.room.wallBlocks.length; i++) {
    resolveCircleVsRect(player, world.room.wallBlocks[i]);
  }
  for (let i = 0; i < world.room.obstacles.length; i++) {
    resolveCircleVsRect(player, world.room.obstacles[i]);
  }
  for (let i = 0; i < world.hazards.length; i++) {
    const h = world.hazards[i];
    if (!h.detonated) {
      resolveCircleVsCircle(player, h);
    }
  }
  const tacticalProps = getWorldTacticalProps(world);
  for (let i = 0; i < tacticalProps.length; i++) {
    const tp = tacticalProps[i];
    if (isSolidTacticalProp(tp)) {
      resolveCircleVsCircle(player, tp);
    }
  }
  if (world.room.bonusAltar) {
    resolveCircleVsCircle(player, { x: world.room.bonusAltar.x, y: world.room.bonusAltar.y, radius: 26 });
  }
  if (world.room.gashapon) {
    resolveCircleVsCircle(player, { x: world.room.gashapon.x, y: world.room.gashapon.y, radius: 26 });
  }
  if (world.room.challengeObelisk) {
    resolveCircleVsCircle(player, { x: world.room.challengeObelisk.x, y: world.room.challengeObelisk.y, radius: 26 });
  }
  if (world.room.npc) {
    resolveCircleVsCircle(player, { x: world.room.npc.x, y: world.room.npc.y, radius: 24 });
  }
  if (world.room.narrativeLandmark) {
    resolveCircleVsCircle(player, {
      x: world.room.narrativeLandmark.x,
      y: world.room.narrativeLandmark.y,
      radius: world.room.narrativeLandmark.radius,
    });
  }
  resolveWorldRegionActorCollision(world, player, player.dashTimer > 0);
  holdAtSluice(world, player);
  holdAtEnding(world, player);
  clampEntityToArena(player, world.room);
}
