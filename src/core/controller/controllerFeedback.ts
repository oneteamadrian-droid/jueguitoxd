import type { GameController } from '../GameController';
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
      ctrl.audio.setMusicState('boss', biome, boss.bossPhase === 2);
    } else if (ctrl.world.livingEnemyCount() > 0) {
      ctrl.audio.setMusicState('combat', biome, false);
    } else {
      ctrl.audio.setMusicState('explore', biome, false);
    }
    return;
  }
  ctrl.audio.setMusicState('explore', biome, false);
}

/** Hit-stop freezes the simulation, so it is disabled in squad runs (it would stall everyone). */
function hitstop(ctrl: GameController, seconds: number): void {
  if (ctrl.world.netRole !== 'solo') return;
  ctrl.loop.triggerHitstop(seconds);
}

/** With several players shooting at once, screen shake is damped so it stays readable. */
function trauma(ctrl: GameController, amount: number): void {
  ctrl.camera.addTrauma(ctrl.world.netRole === 'solo' ? amount : amount * 0.5);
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
    state.runKills += 1;
    if (isBoss) haptic(ctrl, 60);
  });
  ctrl.bus.on('playerDashed', () => haptic(ctrl, 8));
  ctrl.bus.on('shotFired', ({ weapon }) => {
    if (weapon === 'sniper') {
      ctrl.audio.playSniperShot();
      trauma(ctrl, 0.28);
    } else if (weapon === 'rocket') {
      ctrl.audio.playRocketLaunch();
      trauma(ctrl, 0.22);
    } else if (weapon === 'shotgun') {
      ctrl.audio.playShotgunBlast();
      trauma(ctrl, 0.26);
    } else if (weapon === 'plasma') {
      ctrl.audio.playPlasmaZap();
      trauma(ctrl, 0.14);
    } else {
      ctrl.audio.playFlickShot();
      trauma(ctrl, 0.08);
    }
  });

  ctrl.bus.on('meleeSwung', ({ hits, deflected }) => {
    ctrl.audio.playMeleeSlash(hits, deflected);
    if (deflected > 0) {
      hitstop(ctrl, 0.036);
      trauma(ctrl, 0.28);
    } else if (hits > 0) {
      trauma(ctrl, 0.22);
    } else {
      trauma(ctrl, 0.06);
    }
  });

  ctrl.bus.on('abilityUsed', () => {
    ctrl.audio.playAbilityPulse();
    hitstop(ctrl, 0.045);
    trauma(ctrl, 0.45);
  });

  ctrl.bus.on('elementalReaction', () => {
    ctrl.audio.playElementalReaction();
    hitstop(ctrl, 0.04);
    trauma(ctrl, 0.36);
  });

  ctrl.bus.on('gashaponSpun', ({ outcome }) => {
    ctrl.audio.playGashaponSpin(outcome);
    trauma(ctrl, outcome === 'explode' ? 0.55 : outcome === 'jackpot' ? 0.25 : 0.1);
  });

  ctrl.bus.on('lowMana', () => {
    ctrl.audio.playLowMana();
  });

  ctrl.bus.on('explosion', ({ kind }) => {
    ctrl.audio.playExplosion(kind);
    if (kind === 'crate') {
      trauma(ctrl, 0.14);
      return;
    }
    hitstop(ctrl, kind === 'rocket' || kind === 'explosive' ? 0.05 : 0.03);
    trauma(ctrl, kind === 'rocket' || kind === 'explosive' ? 0.52 : 0.3);
  });

  ctrl.bus.on('shieldBroken', () => {
    ctrl.audio.playShieldBreak();
    trauma(ctrl, 0.18);
  });

  ctrl.bus.on('enemyFeint', ({ archetype }) => {
    if (ctrl.fsm.is('playing')) {
      ctrl.audio.playFeint(archetype);
    }
  });

  ctrl.bus.on('enemyTelegraph', ({ archetype }) => {
    if (ctrl.fsm.is('playing')) {
      ctrl.audio.playTelegraph(archetype);
    }
  });

  ctrl.bus.on('enemyAttack', ({ archetype, variant }) => {
    if (ctrl.fsm.is('playing')) {
      ctrl.audio.playEnemyAttack(archetype, variant);
      if (archetype === 'boss' || variant === 'wall_slam') {
        trauma(ctrl, variant === 'slam' ? 0.42 : 0.24);
      }
    }
  });

  ctrl.bus.on('bossPhaseChanged', () => {
    ctrl.audio.playBossPhaseChange();
    ctrl.audio.setBossMusicIntensity(true);
    hitstop(ctrl, 0.06);
    trauma(ctrl, 0.58);
  });

  ctrl.bus.on('enemyHit', ({ isReflexCrit }) => {
    ctrl.audio.playHit(ctrl.world.combo, isReflexCrit);
    if (isReflexCrit) {
      hitstop(ctrl, 0.048);
      trauma(ctrl, 0.32);
    } else {
      trauma(ctrl, 0.08);
    }
  });

  ctrl.bus.on('enemyKilled', ({ isBoss, isElite, archetype }) => {
    ctrl.audio.playKill(isBoss, archetype, isElite);
    hitstop(ctrl, isBoss ? 0.085 : isElite ? 0.06 : 0.042);
    trauma(ctrl, isBoss ? 0.72 : isElite ? 0.42 : 0.28);
    if (isBoss) {
      syncSoundtrack(ctrl);
    }
  });

  ctrl.bus.on('playerDashed', () => {
    ctrl.audio.playDash();
    trauma(ctrl, 0.14);
  });

  ctrl.bus.on('playerDamaged', ({ slot }) => {
    ctrl.audio.playPlayerHurt();
    if (slot === undefined || slot === ctrl.world.localSlot) {
      haptic(ctrl, 35);
      hitstop(ctrl, 0.065);
      trauma(ctrl, 0.55);
    } else {
      trauma(ctrl, 0.12);
    }
  });

  ctrl.bus.on('pickupCollected', ({ kind }) => {
    ctrl.audio.playPickup(kind);
  });

  ctrl.bus.on('roomCleared', () => {
    ctrl.audio.playRoomClear();
    syncSoundtrack(ctrl);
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
  if (phase === 'title') {
    if (code === 'Enter' || code === 'Space') {
      ctrl.startNewRun(undefined, true);
    }
    return;
  }

  if (phase === 'boss_intro') {
    if (code === 'Space' || code === 'Enter' || code === 'Escape') {
      ctrl.skipBossIntro();
    }
    return;
  }

  if (code === 'KeyM') {
    ctrl.toggleMute();
    return;
  }

  if (phase === 'playing') {
    if (code === 'Escape' || code === 'KeyP') {
      ctrl.pause();
    } else if (code === 'KeyR') {
      ctrl.startNewRun(undefined, true);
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
      }
    } else if (code === 'Digit1') {
      switchWeaponSlotShortcut(ctrl, state, 0);
    } else if (code === 'Digit2') {
      switchWeaponSlotShortcut(ctrl, state, 1);
    } else if (code === 'KeyQ') {
      ctrl.cycleWeapon(1);
    }
    return;
  }

  if (phase === 'paused') {
    if (code === 'Escape' || code === 'KeyP') {
      ctrl.resume();
    } else if (code === 'KeyR') {
      ctrl.startNewRun(undefined, true);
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
    } else if (
      code === 'Escape' &&
      (ctrl.world.upgradeMode === 'cursed_pact' ||
        ctrl.world.upgradeMode === 'blacksmith' ||
        ctrl.world.upgradeMode === 'healer')
    ) {
      ctrl.skipCursedPact();
    }
    return;
  }

  if (phase === 'gameover') {
    if (code === 'Enter' || code === 'Space' || code === 'KeyR') {
      ctrl.startNewRun(undefined, true);
    }
  }
}
