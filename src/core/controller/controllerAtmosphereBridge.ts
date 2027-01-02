/**
 * Controller Atmosphere, Spectacle Choreography, Reactive Audio & Silent Weapon-Memory Bridges.
 * Consolidates event-driven presentation feedback, camera recoil/micro-zoom, boss spectacle,
 * adaptive soundtrack syncing, and per-weapon memory recording into one cohesive bridge module.
 */
import type { GameController } from '../GameController';
import type { PlayerEntity, WeaponId } from '../types';
import type { World } from '../World';
import type { RunSaveStorageLike } from '../save/runSaveTypes';
import { FEEL } from '../../data/feel';
import { isRoomPacified } from '../../systems/corpseRising';
import { isAntechamberHushActive, isMilitarySilenceActive } from '../../systems/act1MontesSystem';
import { isSceneSilent } from '../../systems/reyesState';
import { isDescentSilent } from '../../systems/descentState';
import { isDuelWaiting } from '../../systems/duelState';
import { isStalkHunt } from '../../systems/stalkState';
import { getCityHubState } from '../hub/cityHubState';
import { applySceneLampCueToWorld } from '../narrative/sceneStageCues';
import { ACT2_CRUCIBLE_WORLD_REGION_ID, isAct2CrucibleRefugeSector } from '../worldRegion/act2CrucibleLoader';
import { ACT3_CITADEL_WORLD_REGION_ID, isAct3CitadelRefugeSector } from '../worldRegion/act3CitadelLoader';
import { isCenizasRefugeSector } from '../worldRegion/act4CenizasLoader';
import { isTronoRefugeSector } from '../worldRegion/act5TronoLoader';
import { isBastionRefugeSector } from '../worldRegion/bastionAct1Loader';
import { BASTION_REGION_ID, CENIZAS_REGION_ID, TRONO_REGION_ID } from '../worldRegion/ldtkLoader';
import { getRiftPreWarningState } from '../world/riftRoom';
import { isTruceScored } from '../narrative/truceCues';
import { triggerTactileHaptic, type HapticEventPresetId } from '../../engine/input/hapticsFeedback';
import { resolveWeaponRecoilStrengthPx } from '../../renderer/combatCameraChoreography';
import {
  ensureAtmosphereRuntime,
  triggerClimaxMicroPunch,
  triggerPeakMomentFraming,
  worldToScreenWithCamera,
} from '../../systems/atmosphereAndCamera';
import {
  ACT1_WEAPON_LANDMARK_LABELS,
  recordWeaponLandmark,
  recordWeaponWitness,
} from '../../systems/weaponMemorySystem';
import { radioOnBossEntry } from './controllerRadioComms';
import { BOSS_INTRO_DURATION, emitHudNow, type ControllerState } from './controllerState';
import { isLocalCoop, isOnlineCoop, PARTNER_SLOT } from '../../systems/localCoop';

// ===============================================================================================
// Soundtrack, hit-stop, camera trauma & atmosphere pulses
// ===============================================================================================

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

/** The refuges of each act, in order: there the song of Amarra sounds as worn as the war is long. */
const ACT_REFUGES: readonly (readonly [regionId: string, isRefuge: (sectorId: string) => boolean])[] = [
  [BASTION_REGION_ID, isBastionRefugeSector],
  [ACT2_CRUCIBLE_WORLD_REGION_ID, isAct2CrucibleRefugeSector],
  [ACT3_CITADEL_WORLD_REGION_ID, isAct3CitadelRefugeSector],
  [CENIZAS_REGION_ID, isCenizasRefugeSector],
  [TRONO_REGION_ID, isTronoRefugeSector],
];

/** Acts behind when this is a refuge of the campaign, or -1. */
export function refugeActsDone(world: Pick<World, 'runtime'>): number {
  const wr = world.runtime.worldRegion;
  return wr ? ACT_REFUGES.findIndex(([regionId, isRefuge]) => regionId === wr.regionId && isRefuge(wr.activeSectorId)) : -1;
}

export function syncSoundtrack(ctrl: GameController): void {
  const biome = ctrl.world.room.biomeId;
  if (ctrl.fsm.is('title')) {
    ctrl.audio.setMusicState('title', biome, false);
    return;
  }
  if (ctrl.fsm.is('hub')) {
    ctrl.audio.playHomeMusic(getCityHubState(ctrl.world)?.evolutionTier ?? 0, biome);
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
      const actsDone = refugeActsDone(ctrl.world);
      if (actsDone >= 0) ctrl.audio.playHomeMusic(actsDone, biome);
      else ctrl.audio.setMusicState('explore', biome, false);
    }
    return;
  }
  ctrl.audio.setMusicState('explore', biome, false);
}

/** Differentiated hit-stop: on one machine it pauses the sim; online it freezes local presentation only (never stalls net ticks). */
export function hitstop(ctrl: GameController, seconds: number, targetEntityId: number | null = null): void {
  ctrl.loop.triggerHitstop(seconds, { isCoop: isOnlineCoop(ctrl.world), targetEntityId });
}

/** Epic brief slow-motion strictly restricted to one machine so online co-op never desyncs. */
export function slowMo(ctrl: GameController, scale: number, durationSec: number): void {
  if (isOnlineCoop(ctrl.world)) return;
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

/**
 * Fires tactile gamepad rumble or mobile vibration scaled by camera/haptics Options slider. Two on one machine each
 * feel their own: `slot` is whose it is, and without it both do. Whoever has the keyboard feels nothing.
 */
export function triggerCombatHaptic(ctrl: GameController, state: ControllerState, preset: HapticEventPresetId, slot?: number): void {
  const { world } = ctrl;
  const opts = { intensityScale: world.shakeScale, enabled: world.localHaptics };
  if (!isLocalCoop(world)) {
    triggerTactileHaptic(preset, opts);
    return;
  }
  const pads = [[world.localSlot, state.slot0PadIndex], [PARTNER_SLOT, state.slot1PadIndex]] as const;
  for (const [owner, padIndex] of pads) {
    if (padIndex !== null && (slot === undefined || slot === owner)) triggerTactileHaptic(preset, { ...opts, padIndex });
  }
}

/** A dash or a wound of `slot`, in the hands of whoever it is: their pad, or the phone when nobody holds one. */
export function triggerBodyHaptic(ctrl: GameController, state: ControllerState, preset: 'dash' | 'hurt', slot: number): void {
  const { world } = ctrl;
  if (isLocalCoop(world)) {
    triggerCombatHaptic(ctrl, state, preset, slot);
    return;
  }
  const padIndex = world.netRole === 'solo' && state.gamepad.isDriving ? state.gamepad.connectedIndex : null;
  if (padIndex === null) haptic(ctrl, preset === 'hurt' ? 35 : 8);
  else triggerTactileHaptic(preset, { intensityScale: world.shakeScale, enabled: world.localHaptics, padIndex });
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

/** `by` is the one who parried, at the place where they did. */
export function triggerParryAtmospherePulse(ctrl: GameController, state: ControllerState, angle: number, by: PlayerEntity): void {
  const bossParryMs = ctrl.world.runtime.arenaBoss?.lastParryHitstopMs ?? 0;
  if (bossParryMs > 0 && ctrl.world.runtime.arenaBoss) ctrl.world.runtime.arenaBoss.lastParryHitstopMs = 0;
  hitstop(ctrl, bossParryMs > 0 ? bossParryMs / 1000 : FEEL.hitstop.perfectParry);
  triggerClimaxMicroPunch(ctrl.world, { hitstopDelaySec: FEEL.hitstop.perfectParry * 0.45 });
  triggerCombatHaptic(ctrl, state, 'parry_or_t3_interrupt', by.slot);
  // The pulse of the renderer is drawn on player 1: the other one gets the same wave where they stand.
  if (by.slot === ctrl.world.localSlot) ctrl.renderer.notifyParryPulse?.(0.24);
  else emitAlignedWorldShockwave(ctrl, by.x, by.y, 0.95);
  trauma(ctrl, FEEL.shake.trauma.meleeParry);
  kickCamera(ctrl, -Math.cos(angle), -Math.sin(angle), FEEL.shake.kickForce.parry);
}

export function triggerT3InterruptAtmospherePulse(ctrl: GameController, state: ControllerState, enemyId: number, x: number, y: number, slot?: number): void {
  hitstop(ctrl, FEEL.hitstop.t3Interrupt, enemyId);
  triggerClimaxMicroPunch(ctrl.world, { hitstopDelaySec: FEEL.hitstop.t3Interrupt * 0.45 });
  triggerCombatHaptic(ctrl, state, 'parry_or_t3_interrupt', slot);
  trauma(ctrl, FEEL.shake.trauma.shieldBreak);
  const me = ctrl.world.getLocalPlayer();
  kickCamera(ctrl, me.x - x, me.y - y, FEEL.shake.kickForce.t3Interrupt);
}

export function triggerBossKillAtmospherePulse(ctrl: GameController, state: ControllerState): void {
  triggerClimaxMicroPunch(ctrl.world, { hitstopDelaySec: FEEL.hitstop.killBoss * 0.4 });
  triggerCombatHaptic(ctrl, state, 'boss_phase_or_defeat');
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

/** Wires reactive combat audio cues (manual medkit, somatic fear breath, and Memoria del Barro echo feed). */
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

// ===============================================================================================
// Combat camera choreography & boss spectacle
// ===============================================================================================

/** Projects a world coordinate through the active renderer's effective camera view into normalized UV `[0..1]`. */
export function emitAlignedWorldShockwave(
  ctrl: GameController,
  worldX: number,
  worldY: number,
  intensity: number,
): void {
  const fn = ctrl.renderer.triggerShockwave;
  if (!fn) return;
  const metrics = ctrl.renderer.getViewportMetrics();
  const w = Math.max(1, metrics.width);
  const h = Math.max(1, metrics.height);
  const proj = ctrl.renderer.getEffectiveCameraView?.() ?? ctrl.camera.getAimProjection();
  const pt = worldToScreenWithCamera(worldX, worldY, w, h, proj);
  fn.call(
    ctrl.renderer,
    Math.max(0, Math.min(1, pt.x / w)),
    Math.max(0, Math.min(1, pt.y / h)),
    intensity,
  );
}

/** Fires directional weapon recoil choreography opposite to the shot vector. */
export function triggerShotCameraChoreography(
  ctrl: GameController,
  weapon: WeaponId,
  angle: number,
): void {
  ctrl.renderer.notifyCameraRecoil?.(
    Math.cos(angle),
    Math.sin(angle),
    resolveWeaponRecoilStrengthPx(weapon),
  );
}

/** Fires directional melee recoil or escalating parry-chain chime + micro-zoom + emissive spark fan. */
export function triggerMeleeOrParrySpectacle(
  ctrl: GameController,
  hits: number,
  deflected: number,
  angle: number,
  x: number,
  y: number,
  isHammer: boolean,
): void {
  if (deflected > 0) {
    const me = ctrl.world.getLocalPlayer();
    ctrl.renderer.notifyCameraRecoil?.(
      Math.cos(angle),
      Math.sin(angle),
      resolveWeaponRecoilStrengthPx('parry'),
    );
    ctrl.renderer.notifyCameraMicroZoom?.('parry');
    const burst = ctrl.renderer.notifyCombatChainBurst?.({
      kind: 'parry',
      x,
      y,
      angle,
      lowHp: me.hp > 0 && me.hp <= 2,
    });
    if (burst?.shouldPlayChime) {
      ctrl.audio.atWorldX(x, () => ctrl.audio.playComboChainChime('parry', burst.pitchStep));
    }
    return;
  }
  if (hits > 0) {
    ctrl.renderer.notifyCameraRecoil?.(
      Math.cos(angle),
      Math.sin(angle),
      resolveWeaponRecoilStrengthPx(isHammer ? 'hammer' : 'melee'),
    );
  }
}

/** Fires escalating multi-kill spark burst, pitch-stepped harmonic chime, and micro-zoom on kill streaks. */
export function triggerEnemyKilledSpectacle(
  ctrl: GameController,
  input: { readonly isBoss: boolean; readonly isElite: boolean; readonly x: number; readonly y: number },
): void {
  const me = ctrl.world.getLocalPlayer();
  const angle = Math.atan2(input.y - me.y, input.x - me.x);
  const burst = ctrl.renderer.notifyCombatChainBurst?.({
    kind: 'kill',
    x: input.x,
    y: input.y,
    angle,
    isBoss: input.isBoss,
    isElite: input.isElite,
    lowHp: me.hp > 0 && me.hp <= 2,
  });
  if (burst?.shouldPlayChime) {
    ctrl.audio.atWorldX(input.x, () => ctrl.audio.playComboChainChime('kill', burst.pitchStep));
  }
  if (burst?.shouldMicroZoom) {
    ctrl.renderer.notifyCameraMicroZoom?.(input.isBoss ? 'boss_phase' : 'multi_kill');
  }
  if (input.isBoss) {
    emitAlignedWorldShockwave(ctrl, input.x, input.y, 1.15);
  }
}

/** Triggers coordinated non-blocking boss spawn spectacle (GPU shockwave, emissive flare, heavy duck, banner). */
export function triggerBossSpawnSpectacle(ctrl: GameController, state: ControllerState): void {
  const boss = ctrl.world.getLivingBoss();
  if (!boss) return;
  if (state.lastSpectacleBossId === boss.id) return;
  state.lastSpectacleBossId = boss.id;
  ctrl.audio.triggerImpactDuck('heavy');
  emitAlignedWorldShockwave(ctrl, boss.x, boss.y, 0.95);
  ctrl.renderer.notifyCameraMicroZoom?.('boss_phase');
  ctrl.renderer.notifyBossSpectacle?.({
    kind: 'intro',
    title: boss.bossName || 'GUARDIÁN DEL CRISOL',
    subtitle: `FASE I // ${ctrl.world.room.biomeId.toUpperCase()}`,
    x: boss.x,
    y: boss.y,
  });
  radioOnBossEntry(ctrl, state);
}

/** Triggers coordinated boss phase-break spectacle (GPU shockwave, emissive flare, micro-zoom, diegetic banner). */
export function triggerBossPhaseBreakSpectacle(
  ctrl: GameController,
  phase: number,
  taunt?: string,
): void {
  const boss = ctrl.world.getLivingBoss();
  const bx = boss ? boss.x : ctrl.camera.x;
  const by = boss ? boss.y : ctrl.camera.y;
  ctrl.audio.triggerImpactDuck('heavy');
  emitAlignedWorldShockwave(ctrl, bx, by, 1.15);
  ctrl.renderer.notifyCameraMicroZoom?.('boss_phase');
  const roman = phase === 2 ? 'II' : phase === 3 ? 'III' : `${phase}`;
  ctrl.renderer.notifyBossSpectacle?.({
    kind: 'phase',
    title: boss?.bossName || 'JEFE DEL CRISOL',
    subtitle: taunt ? `FASE ${roman} // ${taunt}` : `FASE ${roman} // RUPTURA`,
    x: bx,
    y: by,
  });
}

/** Observes newly spawned bosses during live play/regions so spectacle fires without freezing simulation or co-op. */
export function syncLiveBossSpawnSpectacle(ctrl: GameController, state: ControllerState): void {
  const boss = ctrl.world.getLivingBoss();
  if (!boss) {
    state.lastSpectacleBossId = null;
    return;
  }
  if (state.lastSpectacleBossId !== boss.id) {
    triggerBossSpawnSpectacle(ctrl, state);
  }
}

// ===============================================================================================
// Silent per-weapon memory recording bridge
// ===============================================================================================

function isAct1CentinelaContext(ctrl: Pick<GameController, 'world'>): boolean {
  const w = ctrl.world;
  if (w.runtime.stageGraph?.actId === 'act_1_bastion') return true;
  if (w.runtime.campaignCtx?.actId === 'act_1_bastion') return true;
  return w.room.isBossRoom && w.room.biomeId === 'tech';
}

/** Subscribes silent weapon-memory recording to canonical gameplay bus events. */
export function bindWeaponMemoryEvents(
  ctrl: Pick<GameController, 'bus' | 'world'>,
  storage?: RunSaveStorageLike | null,
): void {
  ctrl.bus.on('act1RoomCue', ({ cue }) => {
    if (cue === 'act1_truce_rise' || cue === 'act1_truce_together') {
      recordWeaponWitness(ctrl.world, 'tregua', storage);
    } else if (cue === 'act1_batteries_chosen') {
      recordWeaponWitness(ctrl.world, 'compuerta', storage);
    }
  });

  ctrl.bus.on('reyesFell', () => {
    recordWeaponWitness(ctrl.world, 'tregua', storage);
  });

  ctrl.bus.on('combatPresentation', (fx) => {
    if (fx.type === 'breach_preserved' || fx.type === 'breach_sacrificed') {
      recordWeaponWitness(ctrl.world, 'compuerta', storage);
    }
  });

  ctrl.bus.on('enemyKilled', ({ isBoss, enemyId }) => {
    const archetype = ctrl.world.enemies?.find((e) => e.id === enemyId)?.bossArchetype;
    if (archetype && archetype !== 'iron_warden') return;
    if (isBoss && isAct1CentinelaContext(ctrl)) {
      recordWeaponWitness(ctrl.world, 'centinela', storage);
    }
  });

  ctrl.bus.on('roomCleared', () => {
    const routeId = ctrl.world.room.routeNodeId;
    if (routeId && Object.prototype.hasOwnProperty.call(ACT1_WEAPON_LANDMARK_LABELS, routeId)) {
      recordWeaponLandmark(ctrl.world, routeId, storage);
    }
  });
}
