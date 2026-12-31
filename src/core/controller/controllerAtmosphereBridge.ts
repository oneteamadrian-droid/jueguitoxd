import type { GameController } from '../GameController';
import { FEEL } from '../../data/feel';
import { isRoomPacified } from '../../systems/corpseRising';
import { isAntechamberHushActive, isMilitarySilenceActive } from '../../systems/act1MontesSystem';
import { isSceneSilent } from '../../systems/reyesState';
import { isDescentSilent } from '../../systems/descentState';
import { isDuelWaiting } from '../../systems/duelState';
import { isStalkHunt } from '../../systems/stalkState';
import type { World } from '../World';
import { applySceneLampCueToWorld } from '../narrative/sceneStageCues';
import { getRiftPreWarningState } from '../world/riftRoom';
import { isTruceScored } from '../narrative/truceCues';
import { triggerTactileHaptic, type HapticEventPresetId } from '../../engine/input/hapticsFeedback';
import {
  ensureAtmosphereRuntime,
  triggerClimaxMicroPunch,
  triggerPeakMomentFraming,
} from '../../systems/atmosphereAndCamera';
import { BOSS_INTRO_DURATION, emitHudNow, type ControllerState } from './controllerState';
import { triggerBossSpawnSpectacle } from './controllerSpectacleBridge';

export function enterBossIntro(ctrl: GameController, state: ControllerState): void {
  ctrl.world.bossIntroTimer = BOSS_INTRO_DURATION;
  ctrl.audio.setMusicState('paused', ctrl.world.room.biomeId, false);
  ctrl.audio.playBossIntroStinger();
  triggerBossSpawnSpectacle(ctrl, state);
  ctrl.input.clearAll();
  ctrl.fsm.forceSet('boss_intro');
  emitHudNow(ctrl, state);
}

/** Places and moments where no music sounds. */
const isWorldMute = (world: World): boolean =>
  isSceneSilent(world) || isStalkHunt(world) || isDuelWaiting(world) || isAntechamberHushActive(world) || isMilitarySilenceActive(world) || isDescentSilent(world);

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
    // No music over the truce nor over what it leaves, nor while somebody walks in the dark room.
    // It stops dry, and the next state starts it again.
    if (isWorldMute(ctrl.world)) {
      ctrl.audio.stopAllMusic();
      return;
    }
    // The minute and the goodbye bring their own: `syncTruceAudioFrame` plays it.
    if (isTruceScored(ctrl.world)) {
      ctrl.audio.setMusicState('scene', biome, false);
      return;
    }
    const boss = ctrl.world.getLivingBoss();
    if (ctrl.world.room.isBossRoom && boss) {
      ctrl.audio.setMusicState('boss', biome, boss.bossPhase);
    } else if (!isRoomPacified(ctrl.world)) {
      ctrl.audio.setMusicState('combat', biome, false);
    } else {
      ctrl.audio.setMusicState('explore', biome, false);
    }
    return;
  }
  ctrl.audio.setMusicState('explore', biome, false);
}

/** Differentiated hit-stop: solo pauses sim; co-op freezes local presentation only (never stalls net ticks). */
export function hitstop(ctrl: GameController, seconds: number, targetEntityId: number | null = null): void {
  const isCoop = ctrl.world.netRole !== 'solo' || ctrl.world.players.length > 1;
  ctrl.loop.triggerHitstop(seconds, { isCoop, targetEntityId });
}

/** Epic brief slow-motion strictly restricted to solo sessions so co-op never desyncs. */
export function slowMo(ctrl: GameController, scale: number, durationSec: number): void {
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
export function trauma(ctrl: GameController, amount: number): void {
  const factor = ctrl.world.netRole === 'solo' ? 1 : FEEL.shake.coopAttenuation;
  ctrl.camera.addTrauma(amount * factor);
}

/** Directional recoil/impact kick on the camera, damped in co-op. */
export function kickCamera(ctrl: GameController, dx: number, dy: number, force: number): void {
  const factor = ctrl.world.netRole === 'solo' ? 1 : FEEL.shake.coopAttenuation;
  ctrl.camera.kick(dx, dy, force * factor);
}

/** Fires tactile gamepad rumble or mobile vibration scaled by camera/haptics Options slider. */
export function triggerCombatHaptic(ctrl: GameController, preset: HapticEventPresetId): void {
  triggerTactileHaptic(preset, {
    intensityScale: ctrl.world.shakeScale,
    enabled: ctrl.world.localHaptics,
  });
}

/** Short vibration on phones that support it (damage, dash, big kills). Never throws. */
export function haptic(ctrl: GameController, ms: number): void {
  try {
    if (
      typeof navigator !== 'undefined' &&
      typeof navigator.vibrate === 'function' &&
      ctrl.world.localHaptics &&
      ctrl.world.shakeScale > 0
    ) {
      navigator.vibrate(Math.max(1, Math.round(ms * Math.min(1, ctrl.world.shakeScale))));
    }
  } catch {
    /* unsupported browser: ignore */
  }
}

export function triggerParryAtmospherePulse(ctrl: GameController, angle: number): void {
  const bossParryMs = ctrl.world.runtime.arenaBoss?.lastParryHitstopMs ?? 0;
  if (bossParryMs > 0 && ctrl.world.runtime.arenaBoss) ctrl.world.runtime.arenaBoss.lastParryHitstopMs = 0;
  hitstop(ctrl, bossParryMs > 0 ? bossParryMs / 1000 : FEEL.hitstop.perfectParry);
  triggerClimaxMicroPunch(ctrl.world, { hitstopDelaySec: FEEL.hitstop.perfectParry * 0.45 });
  triggerCombatHaptic(ctrl, 'parry_or_t3_interrupt');
  ctrl.renderer.notifyParryPulse?.(0.24);
  trauma(ctrl, FEEL.shake.trauma.meleeParry);
  kickCamera(ctrl, -Math.cos(angle), -Math.sin(angle), FEEL.shake.kickForce.parry);
}

export function triggerT3InterruptAtmospherePulse(ctrl: GameController, enemyId: number, x: number, y: number): void {
  hitstop(ctrl, FEEL.hitstop.t3Interrupt, enemyId);
  triggerClimaxMicroPunch(ctrl.world, { hitstopDelaySec: FEEL.hitstop.t3Interrupt * 0.45 });
  triggerCombatHaptic(ctrl, 'parry_or_t3_interrupt');
  trauma(ctrl, FEEL.shake.trauma.shieldBreak);
  const me = ctrl.world.getLocalPlayer();
  kickCamera(ctrl, me.x - x, me.y - y, FEEL.shake.kickForce.t3Interrupt);
}

export function triggerBossKillAtmospherePulse(ctrl: GameController): void {
  triggerClimaxMicroPunch(ctrl.world, { hitstopDelaySec: FEEL.hitstop.killBoss * 0.4 });
  triggerCombatHaptic(ctrl, 'boss_phase_or_defeat');
  slowMo(ctrl, FEEL.slowMo.bossKillScale, FEEL.slowMo.bossKillDurationSec);
  syncSoundtrack(ctrl);
}

export function triggerPeakMomentAtmospherePulse(ctrl: GameController): void {
  hitstop(ctrl, FEEL.hitstop.peakMoment);
  triggerPeakMomentFraming(ctrl.world, FEEL.hitstop.peakMoment * 0.45);
  trauma(ctrl, FEEL.shake.trauma.bossPhase * 0.85);
}

type SceneSound = 'silent' | 'scene' | 'open';

/** What the scene asked of the soundtrack in the last frame of each world. Absent means `open`. */
const sceneSoundByWorld = new WeakMap<World, SceneSound>();

function readSceneSound(world: World): SceneSound {
  if (isWorldMute(world)) return 'silent';
  return isTruceScored(world) ? 'scene' : 'open';
}

/** Syncs adaptive 3-layer music, stereo biome ambience, listener panning, and Foley drain. */
export function syncAdaptiveAudioScene(ctrl: GameController, realDt: number): void {
  const sound = readSceneSound(ctrl.world);
  if (sound !== (sceneSoundByWorld.get(ctrl.world) ?? 'open')) {
    sceneSoundByWorld.set(ctrl.world, sound);
    syncSoundtrack(ctrl);
  }
  const phase = ctrl.fsm.phase;
  const active = phase === 'playing' || phase === 'hub' || phase === 'boss_intro' || phase === 'upgrade';
  const viewW = ctrl.renderer.getViewportMetrics().width;
  const zoom = Math.max(0.25, ctrl.camera.zoom);
  const atmo = ensureAtmosphereRuntime(ctrl.world);
  ctrl.audio.updateAudioScene({
    dtSec: realDt,
    active,
    inHub: phase === 'hub',
    biome: ctrl.world.room.biomeId,
    hostiles: phase === 'playing' ? ctrl.world.livingEnemyCount() : 0,
    bossActive: phase === 'playing' && ctrl.world.room.isBossRoom && Boolean(ctrl.world.getLivingBoss()),
    localHp: ctrl.world.getLocalPlayer().hp,
    riftPressure: atmo.riftPressure,
    listenerX: ctrl.camera.x,
    listenerWorldWidth: viewW / zoom,
  });
}

/** Wires PR 2 reactive combat audio cues (manual medkit, somatic fear breath, and Memoria del Barro echo feed). */
export function bindReactiveCombatAudioEvents(ctrl: GameController): void {
  ctrl.bus.on('medkitStarted', ({ x }) => {
    ctrl.audio.atWorldX(x, () => ctrl.audio.playMedkitChannelCue());
  });
  ctrl.bus.on('medkitCompleted', ({ x }) => {
    ctrl.audio.atWorldX(x, () => ctrl.audio.playPickup('vitality'));
  });
  ctrl.bus.on('somaticFearBeat', ({ state }) => {
    ctrl.audio.playBreathCue(state === 'fear' ? 'human_fear' : 'human_calm');
  });
  ctrl.bus.on('riftRoomEntered', () => {
    const preWarning = getRiftPreWarningState(ctrl.world);
    if (preWarning.reversedRain) ctrl.audio.playReversedRainPulse(preWarning.intensity);
  });
  ctrl.bus.on('act1MilitarySilenceChanged', ({ active, source }) => {
    if (active) {
      const usedCap = ctrl.audio.triggerActSilence('act_1_bastion', source);
      if (!usedCap) ctrl.audio.setMusicState('loss', 'act_1_bastion');
      ctrl.audio.stopAllMusic();
    } else {
      syncSoundtrack(ctrl);
    }
  });
  ctrl.bus.on('act1RoomCue', ({ cue }) => {
    if (cue === 'act1_antesala_hush') ctrl.audio.stopAllMusic();
  });
  ctrl.bus.on('adaPhase3Silence', ({ active }) => {
    if (active) ctrl.audio.stopAllMusic();
    else syncSoundtrack(ctrl);
  });
  ctrl.bus.on('wallLampsExtinguishWave', ({ x }) => {
    applySceneLampCueToWorld(ctrl.world, 'extinguish_wave');
    ctrl.audio.atWorldX(x, () => ctrl.audio.playLampsDie?.());
  });
  ctrl.bus.on('wallKnock', ({ x }) => ctrl.audio.playCorpseKnock(x));
  ctrl.bus.on('sluiceDrop', ({ x }) => ctrl.audio.playSluiceDrop(x));
  ctrl.bus.on('roomMachine', ({ kind, step, x }) => ctrl.audio.playRoomMachine(kind, step, x));
  ctrl.bus.on('descentCue', ({ kind, x }) => ctrl.audio.playDescentCue(kind, x));
  ctrl.bus.on('weaponName', ({ x }) => ctrl.audio.playForgeWhisper(x));
  ctrl.bus.on('calClap', ({ x }) => ctrl.audio.playCalClap(x));
  ctrl.bus.on('followerStep', ({ x }) => ctrl.audio.playStalkStep(x));
  ctrl.bus.on('radioSetBroken', ({ x }) => ctrl.audio.playRadioSet('broken', x));
  ctrl.bus.on('radioTrap', ({ x }) => ctrl.audio.playRadioSet('trap', x));
  ctrl.bus.on('radioRested', ({ x }) => ctrl.audio.playRadioSet('rested', x));
  ctrl.bus.on('radioFreed', ({ x }) => ctrl.audio.playRadioSet('freed', x));
  ctrl.bus.on('shotFired', () => {
    ctrl.audio.recordCombatEchoEvent('shot', 0.7);
  });
  ctrl.bus.on('enemyHit', ({ isReflexCrit }) => {
    ctrl.audio.recordCombatEchoEvent('impact', isReflexCrit ? 1 : 0.65);
  });
  ctrl.bus.on('playerDamaged', ({ slot }) => {
    if (slot === undefined || slot === ctrl.world.localSlot) {
      ctrl.audio.recordCombatEchoEvent('impact', 0.9);
    }
  });
}
