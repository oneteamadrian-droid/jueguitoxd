import type { GameController } from '../GameController';
import { FEEL } from '../../data/feel';
import { triggerClimaxMicroPunch, triggerPeakMomentFraming } from '../../systems/atmosphereAndCamera';
import { interactWithNearbyTacticalProp } from '../world/tacticalRoomProps';
import { interactWorldRegionInController } from './controllerWorldRegion';
import { BOSS_INTRO_DURATION, emitHudNow, type ControllerState } from './controllerState';

export function enterBossIntro(ctrl: GameController, state: ControllerState): void {
  ctrl.world.bossIntroTimer = BOSS_INTRO_DURATION;
  ctrl.audio.setMusicState('paused', ctrl.world.room.biomeId, false);
  ctrl.audio.playBossIntroStinger();
  ctrl.input.clearAll();
  ctrl.fsm.forceSet('boss_intro');
  emitHudNow(ctrl, state);
}

export function syncSoundtrack(ctrl: GameController): void {
  const biome = ctrl.world.room.biomeId;
  if (ctrl.fsm.is('title')) {
    ctrl.audio.setMusicState('title', biome, false);
    return;
  }
  if (ctrl.fsm.is('paused') || ctrl.fsm.is('boss_intro')) {
    ctrl.audio.setMusicState('paused', biome, false);
    return;
  }
  if (ctrl.fsm.is('upgrade')) {
    ctrl.audio.setMusicState('explore', biome, false);
    return;
  }
  if (ctrl.fsm.is('playing')) {
    const boss = ctrl.world.getLivingBoss();
    if (ctrl.world.room.isBossRoom && boss) {
      ctrl.audio.setMusicState('boss', biome, boss.bossPhase);
    } else if (ctrl.world.livingEnemyCount() > 0) {
      ctrl.audio.setMusicState('combat', biome, false);
    } else {
      ctrl.audio.setMusicState('explore', biome, false);
    }
    return;
  }
  ctrl.audio.setMusicState('explore', biome, false);
}

/** Differentiated hit-stop: solo pauses sim; co-op freezes local presentation only (never stalls net ticks). */
function hitstop(ctrl: GameController, seconds: number, targetEntityId: number | null = null): void {
  const isCoop = ctrl.world.netRole !== 'solo' || ctrl.world.players.length > 1;
  ctrl.loop.triggerHitstop(seconds, { isCoop, targetEntityId });
}

/** Epic brief slow-motion strictly restricted to solo sessions so co-op never desyncs. */
function slowMo(ctrl: GameController, scale: number, durationSec: number): void {
  if (
    ctrl.world.netRole !== 'solo' ||
    ctrl.world.multiplayerMode !== 'solo' ||
    ctrl.world.players.length > 1
  ) {
    return;
  }
  ctrl.loop.triggerSlowMo(scale, durationSec);
}

/** With several players shooting at once, screen shake is damped so it stays readable. */
function trauma(ctrl: GameController, amount: number): void {
  const factor = ctrl.world.netRole === 'solo' ? 1 : FEEL.shake.coopAttenuation;
  ctrl.camera.addTrauma(amount * factor);
}

/** Directional recoil/impact kick on the camera, damped in co-op. */
function kickCamera(ctrl: GameController, dx: number, dy: number, force: number): void {
  const factor = ctrl.world.netRole === 'solo' ? 1 : FEEL.shake.coopAttenuation;
  ctrl.camera.kick(dx, dy, force * factor);
}

/** Short vibration on phones that support it (damage, dash, big kills). Never throws. */
function haptic(ctrl: GameController, ms: number): void {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function' && ctrl.world.localHaptics) {
      navigator.vibrate(ms);
    }
  } catch {
    /* unsupported browser: ignore */
  }
}

export function pollGamepad(ctrl: GameController, state: ControllerState): void {
  state.gamepad.poll(ctrl.input, {
    interact: () => handleShortcut(ctrl, state, 'KeyE'),
    cycleWeapon: (dir) => ctrl.cycleWeapon(dir),
    togglePause: () => ctrl.pause(),
  });
}

export function bindAudioAndJuiceEvents(ctrl: GameController, state: ControllerState): void {
  ctrl.bus.on('enemyKilled', ({ isBoss }) => {
    state.session.runKills += 1;
    if (isBoss) haptic(ctrl, 60);
  });
  ctrl.bus.on('playerDashed', () => haptic(ctrl, 8));
  ctrl.bus.on('shotFired', ({ weapon, angle }) => {
    const rx = -Math.cos(angle);
    const ry = -Math.sin(angle);
    if (weapon === 'sniper') {
      ctrl.audio.playSniperShot();
      trauma(ctrl, FEEL.shake.trauma.shotSniper);
      kickCamera(ctrl, rx, ry, FEEL.shake.kickForce.sniper);
    } else if (weapon === 'rocket') {
      ctrl.audio.playRocketLaunch();
      trauma(ctrl, FEEL.shake.trauma.shotRocket);
      kickCamera(ctrl, rx, ry, FEEL.shake.kickForce.rocket);
    } else if (weapon === 'shotgun') {
      ctrl.audio.playShotgunBlast();
      trauma(ctrl, FEEL.shake.trauma.shotShotgun);
      kickCamera(ctrl, rx, ry, FEEL.shake.kickForce.shotgun);
    } else if (weapon === 'plasma') {
      ctrl.audio.playPlasmaZap();
      trauma(ctrl, FEEL.shake.trauma.shotPlasma);
      kickCamera(ctrl, rx, ry, FEEL.shake.kickForce.plasma);
    } else if (weapon === 'stinger') {
      ctrl.audio.playPlasmaZap();
      trauma(ctrl, FEEL.shake.trauma.shotStinger);
      kickCamera(ctrl, rx, ry, FEEL.shake.kickForce.stinger);
    } else if (weapon === 'flick') {
      ctrl.audio.playFlickShot();
      trauma(ctrl, FEEL.shake.trauma.shotFlick);
      kickCamera(ctrl, rx, ry, FEEL.shake.kickForce.flick);
    } else {
      ctrl.audio.playExoticWeaponShot(weapon);
      const isRail = weapon === 'railgun';
      const isHeavy = isRail || weapon === 'brimstone_eye' || weapon === 'singularity';
      trauma(ctrl, isHeavy ? FEEL.shake.trauma.shotSniper : FEEL.shake.trauma.shotPlasma * 0.7);
      kickCamera(ctrl, rx, ry, isRail ? FEEL.shake.kickForce.railgun : isHeavy ? FEEL.shake.kickForce.sniper : FEEL.shake.kickForce.plasma);
    }
  });

  ctrl.bus.on('meleeSwung', ({ hits, deflected, angle }) => {
    ctrl.audio.playMeleeSlash(hits, deflected);
    const me = ctrl.world.getLocalPlayer();
    const isHammer = me.activeWeapon === 'furnace_hammer';
    if (deflected > 0) {
      const bossParryMs = ctrl.world.runtime.arenaBoss?.lastParryHitstopMs ?? 0;
      if (bossParryMs > 0 && ctrl.world.runtime.arenaBoss) ctrl.world.runtime.arenaBoss.lastParryHitstopMs = 0;
      hitstop(ctrl, bossParryMs > 0 ? bossParryMs / 1000 : FEEL.hitstop.perfectParry);
      triggerClimaxMicroPunch(ctrl.world, { hitstopDelaySec: FEEL.hitstop.perfectParry * 0.45 });
      ctrl.renderer.notifyParryPulse?.(0.24);
      trauma(ctrl, FEEL.shake.trauma.meleeParry);
      kickCamera(ctrl, -Math.cos(angle), -Math.sin(angle), FEEL.shake.kickForce.parry);
    } else if (hits > 0) {
      trauma(ctrl, FEEL.shake.trauma.meleeHit);
      if (isHammer) kickCamera(ctrl, -Math.cos(angle), -Math.sin(angle), FEEL.shake.kickForce.furnaceHammer);
      if (isHammer || me.meleeComboStep === 2) hitstop(ctrl, FEEL.hitstop.meleeFinisher);
    } else {
      trauma(ctrl, FEEL.shake.trauma.meleeMiss);
    }
  });

  ctrl.bus.on('abilityUsed', () => {
    ctrl.audio.playAbilityPulse();
    hitstop(ctrl, FEEL.hitstop.ability);
    trauma(ctrl, FEEL.shake.trauma.ability);
  });

  ctrl.bus.on('elementalReaction', () => {
    ctrl.audio.playElementalReaction();
    hitstop(ctrl, FEEL.hitstop.elementalReaction);
    trauma(ctrl, FEEL.shake.trauma.elementalReaction);
  });

  ctrl.bus.on('gashaponSpun', ({ outcome }) => {
    ctrl.audio.playGashaponSpin(outcome);
    trauma(
      ctrl,
      outcome === 'explode'
        ? FEEL.shake.trauma.gashaponExplode
        : outcome === 'jackpot'
          ? FEEL.shake.trauma.gashaponJackpot
          : FEEL.shake.trauma.gashaponNormal,
    );
  });

  ctrl.bus.on('lowMana', () => {
    ctrl.audio.playLowMana();
  });

  ctrl.bus.on('explosion', ({ kind, x, y }) => {
    ctrl.audio.playExplosion(kind);
    if (kind === 'crate') {
      trauma(ctrl, FEEL.shake.trauma.explosionCrate);
      return;
    }
    const isHeavy = kind === 'rocket' || kind === 'explosive';
    hitstop(ctrl, isHeavy ? FEEL.hitstop.explosionHeavy : FEEL.hitstop.explosionLight);
    trauma(ctrl, isHeavy ? FEEL.shake.trauma.explosionHeavy : FEEL.shake.trauma.explosionLight);
    const me = ctrl.world.getLocalPlayer();
    kickCamera(ctrl, me.x - x, me.y - y, FEEL.shake.kickForce.explosion * (isHeavy ? 1 : 0.65));
  });

  ctrl.bus.on('shieldBroken', ({ enemyId }) => {
    ctrl.audio.playShieldBreak();
    hitstop(ctrl, FEEL.hitstop.shieldShatter, enemyId);
    trauma(ctrl, FEEL.shake.trauma.shieldBreak);
  });

  ctrl.bus.on('enemyFeint', ({ archetype }) => {
    if (ctrl.fsm.is('playing')) ctrl.audio.playFeint(archetype);
  });

  ctrl.bus.on('enemyTelegraph', ({ archetype, isHeavy, tier, lockIn }) => {
    if (!ctrl.fsm.is('playing')) return;
    if (tier) ctrl.audio.playUnifiedTelegraph(tier, Boolean(lockIn));
    else ctrl.audio.playTelegraph(archetype, Boolean(isHeavy));
  });
  ctrl.bus.on('enemyChannelInterrupted', ({ enemyId, x, y }) => {
    if (!ctrl.fsm.is('playing')) return;
    ctrl.audio.playChannelInterrupt();
    hitstop(ctrl, FEEL.hitstop.t3Interrupt, enemyId);
    triggerClimaxMicroPunch(ctrl.world, { hitstopDelaySec: FEEL.hitstop.t3Interrupt * 0.45 });
    trauma(ctrl, FEEL.shake.trauma.shieldBreak);
    const me = ctrl.world.getLocalPlayer();
    kickCamera(ctrl, me.x - x, me.y - y, FEEL.shake.kickForce.t3Interrupt);
  });
  ctrl.bus.on('shieldClanged', () => { if (ctrl.fsm.is('playing')) ctrl.audio.playShieldClang(); });

  ctrl.bus.on('enemyAttack', ({ archetype, variant, x, y }) => {
    if (ctrl.fsm.is('playing')) {
      ctrl.audio.playEnemyAttack(archetype, variant);
      if (archetype === 'boss' || variant === 'wall_slam') {
        const isSlam = variant === 'slam' || variant === 'wall_slam';
        trauma(ctrl, isSlam ? FEEL.shake.trauma.bossSlam : FEEL.shake.trauma.bossAttack);
        if (isSlam) {
          const me = ctrl.world.getLocalPlayer();
          kickCamera(ctrl, me.x - x, me.y - y, FEEL.shake.kickForce.bossSlam);
        }
      }
    }
  });

  ctrl.bus.on('bossPhaseChanged', ({ phase }) => {
    ctrl.audio.playBossPhaseChange();
    ctrl.audio.setBossMusicIntensity(phase >= 3 ? 3 : phase === 2 ? 2 : 1);
    hitstop(ctrl, FEEL.hitstop.bossPhase);
    slowMo(ctrl, FEEL.slowMo.bossPhaseScale, FEEL.slowMo.bossPhaseDurationSec);
    trauma(ctrl, FEEL.shake.trauma.bossPhase);
  });

  ctrl.bus.on('enemyHit', ({ enemyId, isReflexCrit, damage }) => {
    ctrl.audio.playHit(ctrl.world.combo, isReflexCrit);
    if (isReflexCrit) {
      const isCritExec = damage >= FEEL.particles.damagePopHighThreshold;
      hitstop(ctrl, isCritExec ? FEEL.hitstop.critExecute : FEEL.hitstop.crit, enemyId);
      trauma(ctrl, FEEL.shake.trauma.hitCrit);
    } else {
      trauma(ctrl, FEEL.shake.trauma.hitNormal);
    }
  });

  ctrl.bus.on('enemyKilled', ({ enemyId, isBoss, isElite, archetype }) => {
    ctrl.audio.playKill(isBoss, archetype, isElite);
    const isPit = ctrl.world.runtime.systemic?.lastPitExecutedEnemyId === enemyId;
    const arenaBossMs = isBoss ? (ctrl.world.runtime.arenaBoss?.lastDefeatHitstopMs ?? 0) : 0;
    hitstop(ctrl, isPit ? 0.055 : arenaBossMs > 0 ? arenaBossMs / 1000 : isBoss ? FEEL.hitstop.killBoss : isElite ? FEEL.hitstop.killElite : FEEL.hitstop.kill, isPit ? enemyId : undefined);
    trauma(ctrl, isBoss ? FEEL.shake.trauma.killBoss : isElite ? FEEL.shake.trauma.killElite : FEEL.shake.trauma.killNormal);
    if (isBoss) {
      triggerClimaxMicroPunch(ctrl.world, { hitstopDelaySec: FEEL.hitstop.killBoss * 0.4 });
      slowMo(ctrl, FEEL.slowMo.bossKillScale, FEEL.slowMo.bossKillDurationSec);
      syncSoundtrack(ctrl);
    } else if (!ctrl.world.room.isBonusRoom && ctrl.world.livingEnemyCount() === 0) {
      slowMo(ctrl, FEEL.slowMo.roomClearScale, FEEL.slowMo.roomClearDurationSec);
    }
  });

  ctrl.bus.on('playerDashed', () => {
    ctrl.audio.playDash();
    trauma(ctrl, FEEL.shake.trauma.playerDash);
  });

  ctrl.bus.on('playerDamaged', ({ slot }) => {
    ctrl.audio.playPlayerHurt();
    if (slot === undefined || slot === ctrl.world.localSlot) {
      haptic(ctrl, 35);
      hitstop(ctrl, FEEL.hitstop.playerHurt);
      trauma(ctrl, FEEL.shake.trauma.playerHurtLocal);
    } else {
      trauma(ctrl, FEEL.shake.trauma.playerHurtAlly);
    }
  });

  ctrl.bus.on('pickupCollected', ({ kind }) => {
    ctrl.audio.playPickup(kind);
  });

  ctrl.bus.on('roomCleared', ({ isBossRoom }) => {
    ctrl.audio.playRoomClear();
    if (!isBossRoom && ctrl.loop.timeScale >= 0.99) {
      slowMo(ctrl, FEEL.slowMo.roomClearScale, FEEL.slowMo.roomClearDurationSec);
    }
    syncSoundtrack(ctrl);
  });

  ctrl.bus.on('relicAcquired', ({ rarity }) => {
    ctrl.audio.playRelicPickup(rarity !== 'common');
  });

  ctrl.bus.on('synergyActivated', () => {
    ctrl.audio.playSynergyActivated();
    trauma(ctrl, FEEL.shake.trauma.shieldBreak);
  });

  ctrl.bus.on('fantasyTierUnlocked', (ev) => {
    ctrl.renderer.notifyFantasyTier?.(ev);
  });

  ctrl.bus.on('catalystTriggered', (ev) => {
    ctrl.audio.playCatalystProc(ctrl.world.getLocalPlayer().hp <= 2);
    if (ev.catalystId === 'thermal_riposte' || ev.catalystId === 'slag_artillery') ctrl.audio.playThermalVent();
    ctrl.renderer.notifyCatalyst?.(ev);
    hitstop(ctrl, FEEL.hitstop.catalyst);
    trauma(ctrl, FEEL.shake.trauma.shieldBreak * 0.75);
  });

  ctrl.bus.on('peakMomentTriggered', (ev) => {
    ctrl.audio.playPeakMomentStinger(ev.fantasyId.length + ev.slot, ctrl.world.getLocalPlayer().hp <= 2);
    ctrl.renderer.notifyPeakMoment?.(ev);
    hitstop(ctrl, FEEL.hitstop.peakMoment);
    triggerPeakMomentFraming(ctrl.world, FEEL.hitstop.peakMoment * 0.45);
    trauma(ctrl, FEEL.shake.trauma.bossPhase * 0.85);
  });

  ctrl.bus.on('chaliceDryFire', () => {
    ctrl.audio.playChaliceDryClick();
  });

  ctrl.bus.on('tacticalPropTriggered', ({ action, kind }) => {
    if (action === 'collapsed') {
      ctrl.audio.playExplosion('explosive');
      hitstop(ctrl, FEEL.hitstop.explosionLight);
      trauma(ctrl, FEEL.shake.trauma.explosionHeavy);
    } else if (action === 'discharged') {
      ctrl.audio.playElementalReaction();
      trauma(ctrl, FEEL.shake.trauma.explosionLight);
    } else if (action === 'activated') {
      ctrl.audio.playRelicPickup(true);
      trauma(ctrl, FEEL.shake.trauma.shieldBreak);
    } else if (kind === 'collapsible_pillar') {
      ctrl.audio.playTelegraph('bulwark', true);
    }
  });
}

function switchWeaponSlotShortcut(ctrl: GameController, state: ControllerState, slot: 0 | 1): void {
  if (ctrl.world.netRole === 'client') {
    state.pendingWeaponSwitch = slot;
    return;
  }
  if (ctrl.world.switchWeaponSlot(slot)) {
    ctrl.audio.playWeaponSwitch();
    emitHudNow(ctrl, state);
  }
}

export function handleShortcut(ctrl: GameController, state: ControllerState, code: string): void {
  const phase = ctrl.fsm.phase;
    if (phase === 'title') { if (code === 'Enter' || code === 'Space') ctrl.enterCityHub(undefined, true); return; }
    if (phase === 'hub') {
      if (code === 'KeyE') ctrl.interactHubStation();
      else if (code === 'Digit1') switchWeaponSlotShortcut(ctrl, state, 0);
      else if (code === 'Digit2') switchWeaponSlotShortcut(ctrl, state, 1);
      else if (code === 'KeyV') ctrl.cycleWeapon(1);
      else if (code === 'Escape') { if (ctrl.world.netRole !== 'solo') ctrl.pause(); else ctrl.returnToTitle(); }
      return;
    }
    if (phase === 'boss_intro') { if (code === 'Space' || code === 'Enter' || code === 'Escape') ctrl.skipBossIntro(); return; }
    if (code === 'KeyN') { ctrl.toggleMute(); return; }

  if (phase === 'playing') {
    if (code === 'Escape' || code === 'KeyP') {
      ctrl.pause();
    } else if (code === 'KeyE') {
      if (ctrl.world.netRole === 'client') {
        ctrl.net.sendAction({ type: 'interact' });
      } else if (ctrl.world.isNearBonusAltar()) {
        ctrl.openBonusAltar();
      } else if (ctrl.world.isNearGashapon()) {
        ctrl.spinGashapon();
      } else if (ctrl.world.isNearChallengeObelisk()) {
        ctrl.startChallengeWaves();
      } else if (ctrl.world.isNearNpc()) {
        ctrl.openRoomNpc();
      } else if (ctrl.world.isNearWeaponDrop()) {
        ctrl.interactWeaponDrop();
      } else if (interactWithNearbyTacticalProp(ctrl.world)) {
        emitHudNow(ctrl, state);
      } else if (interactWorldRegionInController(ctrl, state)) {
        return;
      } else {
        ctrl.openNarrativeEvent();
      }
    } else if (code === 'KeyF' && ctrl.world.room.isBonusRoom) {
      ctrl.transmuteCommonRelics();
    } else if (code === 'Digit1') {
      switchWeaponSlotShortcut(ctrl, state, 0);
    } else if (code === 'Digit2') {
      switchWeaponSlotShortcut(ctrl, state, 1);
    } else if (code === 'KeyV') {
      ctrl.handleDecisionAction({ kind: 'tactical_ping' });
    }
    return;
  }

  if (phase === 'paused') {
    if (code === 'Escape' || code === 'KeyP') {
      ctrl.resume();
    }
    return;
  }

  if (phase === 'upgrade') {
    if (ctrl.world.upgradeMode === 'weapon_swap') {
      if (code === 'Digit1') {
        ctrl.replaceWeaponSlot(0);
      } else if (code === 'Digit2') {
        ctrl.replaceWeaponSlot(1);
      } else if (code === 'Escape') {
        ctrl.declineWeaponOffer();
      }
      return;
    }

    if (code === 'Digit1' && ctrl.world.upgradeChoices[0]) {
      ctrl.selectUpgrade(ctrl.world.upgradeChoices[0].id);
    } else if (code === 'Digit2' && ctrl.world.upgradeChoices[1]) {
      ctrl.selectUpgrade(ctrl.world.upgradeChoices[1].id);
    } else if (code === 'Digit3' && ctrl.world.upgradeChoices[2]) {
      ctrl.selectUpgrade(ctrl.world.upgradeChoices[2].id);
    } else if (code === 'KeyR') {
      ctrl.rerollUpgrades();
    } else if (code === 'Escape') {
      if (
        ctrl.world.upgradeMode === 'relic_draft' ||
        ctrl.world.upgradeMode === 'stage_perk' ||
        ctrl.world.upgradeMode === 'boss_reward'
      ) {
        ctrl.skipUpgradeForGold();
      } else if (
        ctrl.world.upgradeMode === 'cursed_pact' ||
        ctrl.world.upgradeMode === 'blacksmith' ||
        ctrl.world.upgradeMode === 'healer' ||
        ctrl.world.upgradeMode === 'narrative_event' ||
        ctrl.world.upgradeChoices.length === 0
      ) {
        ctrl.skipCursedPact();
      }
    }
    return;
  }

  if (phase === 'gameover') {
    if (code === 'Enter' || code === 'Space' || (code === 'KeyR' && ctrl.world.netRole === 'solo')) {
      ctrl.startNewRun(undefined, true);
    }
  }
}
