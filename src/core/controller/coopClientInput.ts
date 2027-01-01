import type { GameController } from '../GameController';
import type { PlayerEntity, PlayerInputCommand } from '../types';
import type { World } from '../World';
import { WEAPON_META_MAP } from '../../data/weapons';
import { getActiveReloadState } from '../../systems/activeReload';
import { getAmmoReadout } from '../../systems/ammo';
import { isWaveringEchoInReach } from '../../systems/echoWavering';
import {
  computeHeatScaledManaCost,
  getWeaponCommitmentProfile,
} from '../../systems/weapons/combatCommitmentAndParry';
import { getEffectiveWeaponBaseCooldown, getWeaponCooldown } from '../../systems/weapons/weaponStats';
import type { ControllerState } from './controllerState';

function evaluateLocalShotFxGate(
  world: World,
  me: PlayerEntity,
  cmd: PlayerInputCommand,
): { allowed: boolean; interval: number; recoverySlowSec: number } {
  if (me.hp <= 0) return { allowed: false, interval: 0, recoverySlowSec: 0 };
  const meta = WEAPON_META_MAP[me.activeWeapon];
  // Charge weapons release on trigger-up on the host; never spam muzzle flashes while holding charge.
  if (meta.mechanic === 'charge') return { allowed: false, interval: 0, recoverySlowSec: 0 };

  const wantsFire = cmd.primaryJustPressed || cmd.primaryHeld;
  if (!wantsFire) return { allowed: false, interval: 0, recoverySlowSec: 0 };
  if (getWeaponCooldown(me, me.activeWeapon) > 0) return { allowed: false, interval: 0, recoverySlowSec: 0 };

  if (getActiveReloadState(world, me.slot, me.activeWeapon).active) return { allowed: false, interval: 0, recoverySlowSec: 0 };
  const ammo = getAmmoReadout(world, me, me.activeWeapon);
  if (ammo && ammo.rounds <= 0) return { allowed: false, interval: 0, recoverySlowSec: 0 };
  if (!ammo && meta.manaCost > 0) {
    const heatCost = computeHeatScaledManaCost(me, me.activeWeapon, meta.manaCost);
    const effectiveCost = Math.max(1, Math.round(heatCost * Math.max(0.4, me.stats.manaCostMultiplier)));
    if (me.mana < effectiveCost) return { allowed: false, interval: 0, recoverySlowSec: 0 };
  }

  const baseCd = getEffectiveWeaponBaseCooldown(me, me.activeWeapon);
  const interval = meta.mechanic === 'beam' ? Math.max(0.08, baseCd) : Math.max(0.11, baseCd);
  const recoverySlowSec = getWeaponCommitmentProfile(me.activeWeapon).recoverySlowSec;
  return { allowed: true, interval, recoverySlowSec };
}

/**
 * Captures the guest's local 60 Hz input command (including real world cursor coordinates),
 * runs client-side locomotion prediction, plays gated local dash/shot feedback, and transmits the command.
 */
export function sendCoopClientInput(ctrl: GameController, state: ControllerState, dt: number): void {
  const w = ctrl.world;
  const me = w.getLocalPlayer();
  const snap = ctrl.input.getSnapshot();
  let aim = me.aimAngle;
  let hasAim = false;
  let hasAimWorld = false;
  if (snap.virtualAimActive) {
    aim = snap.virtualAimAngle;
    hasAim = true;
  } else if (snap.pointer.inside) {
    aim = Math.atan2(snap.pointer.worldY - me.y, snap.pointer.worldX - me.x);
    hasAim = true;
    hasAimWorld = true;
  }
  if (hasAim && me.hp > 0) me.aimAngle = aim;

  const cmd: PlayerInputCommand = {
    moveX: snap.moveX,
    moveY: snap.moveY,
    aimAngle: aim,
    hasExplicitAim: hasAim,
    ...(hasAimWorld
      ? { hasAimWorld: true, aimWorldX: snap.pointer.worldX, aimWorldY: snap.pointer.worldY }
      : {}),
    primaryHeld: snap.primaryHeld,
    primaryJustPressed: ctrl.input.consumeFlickBuffer(),
    secondaryHeld: snap.secondaryHeld,
    dashPressed: ctrl.input.consumeDashBuffer(),
    meleePressed: ctrl.input.consumeMeleeBuffer() && !(snap.meleeFromInteract && isWaveringEchoInReach(w, me)),
    abilityPressed: ctrl.input.consumeAbilityBuffer(),
    classSkillPressed: ctrl.input.consumeClassSkillBuffer(),
    reloadPressed: ctrl.input.consumeReloadBuffer(),
    interactHeld: snap.interactHeld,
    medkitHeld: snap.medkitHeld,
    interactPressed: false,
  };
  if (state.pendingWeaponSwitch !== null) {
    cmd.weaponSwitchSlot = state.pendingWeaponSwitch;
    state.pendingWeaponSwitch = null;
  }
  if (state.pendingWeaponCycle !== null) {
    cmd.cycleWeaponDelta = state.pendingWeaponCycle;
    state.pendingWeaponCycle = null;
  }

  // Immediate 60 Hz client-side prediction + local visual/audio responsiveness.
  const pred = state.predictor.recordAndPredict(w, me, cmd, dt);
  if (pred.dashed && me.hp > 0) {
    state.predictor.markLocalDashFx(state.clientClock);
    w.spawnDashGhost(me.x, me.y, me.aimAngle, me.appearance.visorColor);
    w.spawnParticles(me.x, me.y, '#22d3ee', 8, 200, [2, 3.8]);
    w.bus.emit('playerDashed', { x: me.x, y: me.y, dirX: me.dashDirX, dirY: me.dashDirY });
  }

  const shotGate = evaluateLocalShotFxGate(w, me, cmd);
  if (shotGate.allowed && state.predictor.tryTriggerLocalShotFx(state.clientClock, shotGate.interval)) {
    if (shotGate.recoverySlowSec > 0) {
      me.commitmentSlowTimer = Math.max(me.commitmentSlowTimer ?? 0, shotGate.recoverySlowSec);
    }
    w.spawnMuzzleFlash(
      me.x + Math.cos(aim) * 20,
      me.y + Math.sin(aim) * 20,
      aim,
      me.appearance.visorColor,
    );
    w.bus.emit('shotFired', { x: me.x, y: me.y, angle: aim, weapon: me.activeWeapon });
  }

  ctrl.net.sendInput(cmd);
}
