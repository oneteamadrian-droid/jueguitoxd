import { requestGlance } from '../../systems/screenClarity';
import type { GameController } from '../GameController';
import type { PlayerEntity } from '../types';
import { FEEL } from '../../data/feel';
import { getWeaponImpact, resolveWeaponImpactHitstopSec } from '../../data/weaponImpactTable';
import { unlockGameplayAchievement } from '../platform/achievements';
import { getModalNavEpoch, hasOpenModalNav } from '../../engine/input/gamepadNavigation';
import { globalInputDeviceTracker } from '../../engine/input/inputDeviceTracker';
import { completeOnboardingCue } from '../../systems/diegeticOnboarding';
import { markEchoNameRestedThisSession, subscribeEchoNamePresentationCue } from '../narrative/echoNamesCues';
import { hasPendingCombatWaves } from '../../systems/waveDirector';
import { getSceneSnapshot } from '../narrative/sceneDirector';
import { isLocalCoop, isOnlineCoop } from '../../systems/localCoop';
import { sayLeadOnly } from './guestActions';
import { interactAs } from './interactions';
import { pollPartnerPad } from './localCoop';
import { isKnockHeldBack } from './controllerRadioComms';
import { isBlockingSceneActive, isSceneActive, isStageFreezing, skipCurrentScene } from './controllerScenes';
import { getBodyInfectionPhase } from '../../systems/infectionState';
import { isRoomPacified } from '../../systems/corpseRising';
import { ODD_CUE } from '../oddTypes';
import { emitHudNow, emitNotice, type ControllerState } from './controllerState';
import {
  emitAlignedWorldShockwave,
  enterBossIntro,
  haptic,
  hitstop,
  kickCamera,
  slowMo,
  syncAdaptiveAudioScene,
  syncSoundtrack,
  trauma,
  triggerBodyHaptic,
  triggerBossKillAtmospherePulse,
  triggerBossPhaseBreakSpectacle,
  triggerCombatHaptic,
  triggerEnemyKilledSpectacle,
  triggerMeleeOrParrySpectacle,
  triggerParryAtmospherePulse,
  triggerPeakMomentAtmospherePulse,
  triggerShotCameraChoreography,
  triggerT3InterruptAtmospherePulse,
} from './controllerAtmosphereBridge';

export { enterBossIntro, syncSoundtrack };

function skipSceneOrSayWhose(ctrl: GameController, state: ControllerState): void {
  if (ctrl.world.netRole === 'client') sayLeadOnly(ctrl, state, 'scene');
  else skipCurrentScene(ctrl);
}

/** Inside a scene, a knock: whoever leads answers for everybody. */
function answerStage(ctrl: GameController, state: ControllerState): void {
  if (ctrl.world.netRole !== 'client') ctrl.knockRadio();
  else if (getSceneSnapshot(ctrl.world).awaitingKnock) sayLeadOnly(ctrl, state, 'scene');
}

export function pollGamepad(ctrl: GameController, state: ControllerState): void {
  pollPartnerPad(ctrl, state);
  if (hasOpenModalNav()) {
    state.gamepad.suppressUntilReleased(ctrl.input);
    return;
  }
  const frozen = isStageFreezing(ctrl.world);
  const blockingScene = isBlockingSceneActive(ctrl.world) || frozen;
  const inHub = ctrl.fsm.is('hub');
  const unlessScene = (run: () => void) => () => { if (!blockingScene) run(); };
  const connected = state.gamepad.poll(ctrl.input, {
    interact: () => { if (!blockingScene || frozen) handleShortcut(ctrl, state, 'KeyE'); },
    cycleWeapon: (dir) => { if (!blockingScene) ctrl.cycleWeapon(dir); },
    togglePause: () => {
      if (isSceneActive(ctrl.world) || frozen) skipSceneOrSayWhose(ctrl, state);
      // Alone in Amarra there is nothing to pause: Start opens the camp, like [P].
      else if (inHub && ctrl.world.netRole === 'solo') emitNotice(state, { kind: 'toggle_build' });
      else ctrl.pause();
    },
    radioKnock: () => { if (frozen) answerStage(ctrl, state); else if (!isKnockHeldBack(ctrl)) ctrl.knockRadio(); },
    strike: unlessScene(() => handleShortcut(ctrl, state, 'KeyF')),
    toggleMap: unlessScene(() => emitNotice(state, { kind: 'toggle_map' })),
    toggleBuild: unlessScene(() => emitNotice(state, { kind: 'toggle_build' })),
    glance: unlessScene(() => handleShortcut(ctrl, state, 'KeyO')),
    ping: unlessScene(() => { if (!inHub) handleShortcut(ctrl, state, 'KeyV'); }),
  }, getModalNavEpoch());
  if (connected && state.gamepad.isDriving) {
    globalInputDeviceTracker.reportActivity('gamepad', performance.now());
  }
}

/**
 * Whose blow it is. The simulation speaks as the one who acts while it tells what happened, and on one machine both of
 * them are here. Online a blow of somebody else is only theirs.
 */
const whoActs = ({ world }: GameController): PlayerEntity => (isLocalCoop(world) ? world.player : world.getLocalPlayer());

export function bindAudioAndJuiceEvents(ctrl: GameController, state: ControllerState): void {
  ctrl.bus.on('enemyKilled', ({ isBoss }) => {
    state.session.runKills += 1;
    if (isBoss) haptic(ctrl, 60);
  });
  ctrl.bus.on('playerDashed', () => triggerBodyHaptic(ctrl, state, 'dash', whoActs(ctrl).slot));
  ctrl.bus.on('shotFired', ({ weapon, angle, x }) => {
    const rx = -Math.cos(angle);
    const ry = -Math.sin(angle);
    triggerShotCameraChoreography(ctrl, weapon, angle);
    ctrl.audio.atWorldX(x, () => {
      if (weapon === 'sniper') ctrl.audio.playSniperShot();
      else if (weapon === 'rocket') ctrl.audio.playRocketLaunch();
      else if (weapon === 'shotgun') ctrl.audio.playShotgunBlast();
      else if (weapon === 'plasma' || weapon === 'stinger') ctrl.audio.playPlasmaZap();
      else if (weapon === 'flick') ctrl.audio.playFlickShot();
      else ctrl.audio.playExoticWeaponShot(weapon);
    });
    const impact = getWeaponImpact(weapon);
    trauma(ctrl, impact.cameraTrauma);
    kickCamera(ctrl, rx, ry, impact.cameraKickForce);
  });

  ctrl.bus.on('reyesShot', ({ x }) => ctrl.audio.atWorldX(x, () => ctrl.audio.playFlickShot()));
  ctrl.bus.on('companionShot', ({ id, x }) => ctrl.audio.atWorldX(x, () => (id === 'nadir' ? ctrl.audio.playSniperShot() : ctrl.audio.playFlickShot())));
  ctrl.bus.on('truceShot', ({ x }) => ctrl.audio.atWorldX(x, () => ctrl.audio.playFlickShot()));
  ctrl.bus.on('reyesFell', ({ x }) => ctrl.audio.atWorldX(x, () => ctrl.audio.playSniperShot()));

  ctrl.bus.on('meleeSwung', ({ hits, deflected, angle, x, y }) => {
    ctrl.audio.atWorldX(x, () => ctrl.audio.playMeleeSlash(hits, deflected));
    const me = whoActs(ctrl);
    const isHammer = me.activeWeapon === 'furnace_hammer';
    triggerMeleeOrParrySpectacle(ctrl, hits, deflected, angle, x, y, isHammer);
    if (deflected > 0) {
      triggerParryAtmospherePulse(ctrl, state, angle, me);
      completeOnboardingCue(ctrl.world, 'first_parry');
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

  ctrl.bus.on('lowMana', ({ slot }) => {
    if (slot === ctrl.world.localSlot || isLocalCoop(ctrl.world)) ctrl.audio.playLowMana();
  });

  ctrl.bus.on('explosion', ({ kind, x, y }) => {
    const isHeavy = kind === 'rocket' || kind === 'explosive';
    ctrl.audio.atWorldX(x, () => ctrl.audio.playExplosion(kind));
    if (kind === 'crate') {
      trauma(ctrl, FEEL.shake.trauma.explosionCrate);
      return;
    }
    ctrl.audio.triggerImpactDuck(isHeavy ? 'heavy' : 'medium');
    hitstop(ctrl, isHeavy ? FEEL.hitstop.explosionHeavy : FEEL.hitstop.explosionLight);
    trauma(ctrl, isHeavy ? FEEL.shake.trauma.explosionHeavy : FEEL.shake.trauma.explosionLight);
    emitAlignedWorldShockwave(ctrl, x, y, isHeavy ? 1.0 : 0.65);
    const me = ctrl.world.getLocalPlayer();
    kickCamera(ctrl, me.x - x, me.y - y, FEEL.shake.kickForce.explosion * (isHeavy ? 1 : 0.65));
  });

  ctrl.bus.on('shieldBroken', ({ enemyId, x, slot }) => {
    ctrl.audio.triggerImpactDuck('medium');
    ctrl.audio.atWorldX(x, () => ctrl.audio.playShieldBreak());
    triggerCombatHaptic(ctrl, state, 'crit_or_shatter', slot);
    hitstop(ctrl, FEEL.hitstop.shieldShatter, enemyId);
    trauma(ctrl, FEEL.shake.trauma.shieldBreak);
  });

  ctrl.bus.on('enemyFeint', ({ archetype, x }) => {
    if (ctrl.fsm.is('playing')) ctrl.audio.atWorldX(x, () => ctrl.audio.playFeint(archetype));
  });

  ctrl.bus.on('enemyTelegraph', ({ archetype, isHeavy, tier, lockIn, x }) => {
    if (!ctrl.fsm.is('playing')) return;
    ctrl.audio.atWorldX(x, () => {
      if (tier) ctrl.audio.playUnifiedTelegraph(tier, Boolean(lockIn));
      else {
        ctrl.audio.playTelegraph(archetype, Boolean(isHeavy));
        ctrl.audio.playTelegraphLockTick();
      }
    });
  });
  ctrl.bus.on('enemyChannelInterrupted', ({ enemyId, x, y, slot }) => {
    if (!ctrl.fsm.is('playing')) return;
    ctrl.audio.triggerImpactDuck('medium');
    ctrl.audio.atWorldX(x, () => ctrl.audio.playChannelInterrupt());
    triggerT3InterruptAtmospherePulse(ctrl, state, enemyId, x, y, slot);
  });
  ctrl.bus.on('shieldClanged', ({ x }) => {
    if (ctrl.fsm.is('playing')) ctrl.audio.atWorldX(x, () => ctrl.audio.playShieldClang());
  });

  ctrl.bus.on('enemyAttack', ({ archetype, variant, x, y }) => {
    if (ctrl.fsm.is('playing')) {
      ctrl.audio.atWorldX(x, () => ctrl.audio.playEnemyAttack(archetype, variant));
      if (archetype === 'boss' || variant === 'wall_slam') {
        const isSlam = variant === 'slam' || variant === 'wall_slam';
        if (isSlam) ctrl.audio.triggerImpactDuck('heavy');
        trauma(ctrl, isSlam ? FEEL.shake.trauma.bossSlam : FEEL.shake.trauma.bossAttack);
        if (isSlam) {
          emitAlignedWorldShockwave(ctrl, x, y, 0.9);
          const me = ctrl.world.getLocalPlayer();
          kickCamera(ctrl, me.x - x, me.y - y, FEEL.shake.kickForce.bossSlam);
        }
      }
    }
  });

  ctrl.bus.on('bossPhaseChanged', ({ phase, taunt }) => {
    ctrl.audio.playBossPhaseChange();
    ctrl.audio.setBossMusicIntensity(phase >= 3 ? 3 : phase === 2 ? 2 : 1);
    triggerBossPhaseBreakSpectacle(ctrl, phase, taunt);
    triggerCombatHaptic(ctrl, state, 'boss_phase_or_defeat');
    hitstop(ctrl, FEEL.hitstop.bossPhase);
    slowMo(ctrl, FEEL.slowMo.bossPhaseScale, FEEL.slowMo.bossPhaseDurationSec);
    trauma(ctrl, FEEL.shake.trauma.bossPhase);
  });

  ctrl.bus.on('enemyHit', ({ enemyId, isReflexCrit, damage, x }) => {
    ctrl.audio.atWorldX(x, () => ctrl.audio.playHit(ctrl.world.combo, isReflexCrit));
    const { activeWeapon, slot } = whoActs(ctrl);
    if (isReflexCrit) {
      const isCritExec = damage >= FEEL.particles.damagePopHighThreshold;
      triggerCombatHaptic(ctrl, state, 'crit_or_shatter', slot);
      const stopSec = resolveWeaponImpactHitstopSec(activeWeapon, isCritExec ? 'crit_execute' : 'crit');
      if (stopSec > 0) hitstop(ctrl, stopSec, enemyId);
      trauma(ctrl, FEEL.shake.trauma.hitCrit);
    } else {
      trauma(ctrl, FEEL.shake.trauma.hitNormal);
    }
  });

  ctrl.bus.on('enemyKilled', ({ enemyId, isBoss, isElite, archetype, x, y }) => {
    if (isBoss) ctrl.audio.triggerImpactDuck('heavy');
    ctrl.audio.atWorldX(x, () => ctrl.audio.playKill(isBoss, archetype, isElite));
    triggerEnemyKilledSpectacle(ctrl, { isBoss, isElite, x, y });
    const isPit = ctrl.world.runtime.systemic?.lastPitExecutedEnemyId === enemyId;
    const arenaBossMs = isBoss ? (ctrl.world.runtime.arenaBoss?.lastDefeatHitstopMs ?? 0) : 0;
    const { activeWeapon } = whoActs(ctrl);
    const killStopSec = isPit
      ? FEEL.hitstop.pitExecution
      : arenaBossMs > 0
        ? arenaBossMs / 1000
        : resolveWeaponImpactHitstopSec(activeWeapon, isBoss ? 'boss_kill' : isElite ? 'elite_kill' : 'kill');
    if (killStopSec > 0) hitstop(ctrl, killStopSec, isPit ? enemyId : undefined);
    trauma(ctrl, isBoss ? FEEL.shake.trauma.killBoss : isElite ? FEEL.shake.trauma.killElite : FEEL.shake.trauma.killNormal);
    if (isBoss) {
      triggerBossKillAtmospherePulse(ctrl, state);
    } else if (!ctrl.world.room.isBonusRoom && !hasPendingCombatWaves(ctrl.world) && isRoomPacified(ctrl.world)) {
      slowMo(ctrl, FEEL.slowMo.roomClearScale, FEEL.slowMo.roomClearDurationSec);
    }
  });

  ctrl.bus.on('playerDashed', () => {
    ctrl.audio.playDash();
    trauma(ctrl, FEEL.shake.trauma.playerDash);
  });

  ctrl.bus.on('playerDamaged', ({ slot }) => {
    ctrl.audio.playPlayerHurt();
    const { localSlot } = ctrl.world;
    // On one machine a wound of either of them stops the picture both are looking at.
    if (slot === undefined || slot === localSlot || isLocalCoop(ctrl.world)) {
      triggerBodyHaptic(ctrl, state, 'hurt', slot ?? localSlot);
      hitstop(ctrl, FEEL.hitstop.playerHurt);
      trauma(ctrl, FEEL.shake.trauma.playerHurtLocal);
    } else {
      trauma(ctrl, FEEL.shake.trauma.playerHurtAlly);
    }
  });

  ctrl.bus.on('pickupCollected', ({ kind, x }) => {
    ctrl.audio.atWorldX(x, () => ctrl.audio.playPickup(kind));
  });

  ctrl.bus.on('roomCleared', ({ isBossRoom }) => {
    ctrl.audio.playRoomClear();
    if (!isBossRoom && ctrl.loop.timeScale >= 0.99) {
      slowMo(ctrl, FEEL.slowMo.roomClearScale, FEEL.slowMo.roomClearDurationSec);
    }
    syncSoundtrack(ctrl);
  });

  ctrl.bus.on('relicAcquired', ({ rarity, slot }) => {
    if (slot === ctrl.world.localSlot) ctrl.audio.playRelicPickup(rarity !== 'common');
  });

  ctrl.bus.on('synergyActivated', ({ slot }) => {
    if (slot !== ctrl.world.localSlot) return;
    ctrl.audio.playSynergyActivated();
    trauma(ctrl, FEEL.shake.trauma.shieldBreak);
  });

  ctrl.bus.on('fantasyTierUnlocked', (ev) => {
    ctrl.renderer.notifyFantasyTier?.(ev);
  });

  ctrl.bus.on('catalystTriggered', (ev) => {
    ctrl.audio.playCatalystProc(ctrl.world.getLocalPlayer().hp <= 2);
    unlockGameplayAchievement('ACH_FIRST_CATALYST');
    if (ev.catalystId === 'thermal_riposte' || ev.catalystId === 'slag_artillery') ctrl.audio.playThermalVent();
    ctrl.renderer.notifyCatalyst?.(ev);
    hitstop(ctrl, FEEL.hitstop.catalyst);
    trauma(ctrl, FEEL.shake.trauma.shieldBreak * 0.75);
  });

  ctrl.bus.on('peakMomentTriggered', (ev) => {
    ctrl.audio.playPeakMomentStinger(ev.fantasyId.length + ev.slot, ctrl.world.getLocalPlayer().hp <= 2);
    ctrl.renderer.notifyPeakMoment?.(ev);
    triggerPeakMomentAtmospherePulse(ctrl);
  });

  ctrl.bus.on('ammoDryFire', ({ x }) => ctrl.audio.atWorldX(x, () => ctrl.audio.playAmmoDryClick()));
  ctrl.bus.on('chaliceDryFire', () => ctrl.audio.playChaliceDryClick());
  ctrl.bus.on('echoNameRested', ({ nameId }) => markEchoNameRestedThisSession(nameId));

  subscribeEchoNamePresentationCue(ctrl.world, (fx) => {
    ctrl.audio.atWorldX(fx.x, () => {
      if (fx.type === 'name_plate') ctrl.audio.playEchoPlatePickup();
      else if (fx.type === 'echo_waver') ctrl.audio.playEchoWaverOnset();
      else if (fx.type === 'echo_rested') ctrl.audio.playEchoRest();
      else if (fx.type === 'echo_revive') ctrl.audio.playEchoRevive();
      else if (fx.type === 'levantado_rise') ctrl.audio.playLevantadoRise(fx.x, getBodyInfectionPhase(ctrl.world));
      else if (fx.type === 'corpse_cut' || fx.type === 'levantado_fall') ctrl.audio.playCorpseCut();
      else if (fx.type === 'body_wound') ctrl.audio.playBodyWound(fx.value);
      else if (fx.type === 'boss_piece') ctrl.audio.playBossPiece(fx.value ?? 0);
      else if (fx.type === 'tower_hit') ctrl.audio.playBossPiece(1);
      else if (fx.type === 'tower_falls') ctrl.audio.playExplosion('explosive');
      else if (fx.type === 'echo_warning') ctrl.audio.playEnemyAttack('sniper');
      else if (fx.type === 'echo_light') ctrl.audio.playLampLever(fx.x);
      else if (fx.type === 'lantern_out') ctrl.audio.playLampsDie();
      else if (fx.type === 'odd_cue') {
        if (fx.value === ODD_CUE.statue) ctrl.audio.playStatueSet();
        else if (fx.value === ODD_CUE.lifted) ctrl.audio.playStretcherLift();
        else if (fx.value === ODD_CUE.dinnerOver) ctrl.audio.playDinnerOver();
      }
    });
    if (fx.type === 'boss_piece' || fx.type === 'tower_hit' || fx.type === 'tower_falls') {
      ctrl.audio.triggerImpactDuck('heavy');
      hitstop(ctrl, FEEL.hitstop.explosionLight);
      trauma(ctrl, FEEL.shake.trauma.explosionHeavy);
    }
    // The second death weighs like the first, even though it pays nothing.
    if (fx.type === 'levantado_fall') {
      const stopSec = resolveWeaponImpactHitstopSec(whoActs(ctrl).activeWeapon, 'kill');
      if (stopSec > 0) hitstop(ctrl, stopSec);
      trauma(ctrl, FEEL.shake.trauma.killNormal);
    }
  });

  ctrl.bus.on('tacticalPropTriggered', ({ action, kind, x }) => {
    if (action === 'collapsed') {
      ctrl.audio.triggerImpactDuck('heavy');
      ctrl.audio.atWorldX(x, () => ctrl.audio.playExplosion('explosive'));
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
  if (phase === 'title') return; // `TitleOverlay` owns its keys.
  const frozen = isStageFreezing(ctrl.world);
  if (isSceneActive(ctrl.world) || frozen) {
    if (code === 'Escape') { skipSceneOrSayWhose(ctrl, state); return; }
    if (isBlockingSceneActive(ctrl.world) || frozen) {
      if (code === 'KeyT' || (code === 'KeyE' && frozen)) answerStage(ctrl, state);
      else if (code === 'KeyN') ctrl.toggleMute();
      return;
    }
  }
  if (phase === 'hub') {
    if (code === 'KeyE') ctrl.interactHubStation();
    else if (code === 'Digit1') switchWeaponSlotShortcut(ctrl, state, 0);
    else if (code === 'Digit2') switchWeaponSlotShortcut(ctrl, state, 1);
    else if (code === 'KeyV') ctrl.cycleWeapon(1);
    else if (code === 'KeyT') ctrl.knockRadio();
    else if (code === 'Escape') { if (isOnlineCoop(ctrl.world) || isLocalCoop(ctrl.world)) ctrl.pause(); else ctrl.returnToTitle(); }
    return;
  }
  if (phase === 'boss_intro') { if (code === 'Space' || code === 'Enter' || code === 'Escape') ctrl.skipBossIntro(); return; }
  if (code === 'KeyN') { ctrl.toggleMute(); return; }

  if (phase === 'playing') {
    if (code === 'Escape' || code === 'KeyP') {
      ctrl.pause();
    } else if (code === 'KeyE') {
      // Beside an echo or a mark of a scene, [E] is held instead: `interactAs` leaves it alone.
      if (ctrl.world.netRole === 'client') ctrl.net.sendAction({ type: 'interact' });
      else interactAs(ctrl, state, ctrl.world.localSlot);
    } else if (code === 'KeyF' && ctrl.world.room.isBonusRoom) {
      ctrl.transmuteCommonRelics();
    } else if (code === 'Digit1') {
      switchWeaponSlotShortcut(ctrl, state, 0);
    } else if (code === 'Digit2') {
      switchWeaponSlotShortcut(ctrl, state, 1);
    } else if (code === 'KeyV') {
      ctrl.handleDecisionAction({ kind: 'tactical_ping' });
    } else if (code === 'KeyT') {
      if (!isKnockHeldBack(ctrl)) ctrl.knockRadio();
    } else if (code === 'KeyO') {
      requestGlance();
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
