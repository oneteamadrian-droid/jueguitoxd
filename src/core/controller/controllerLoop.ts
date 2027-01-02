import type { GameController } from '../GameController';
import { getWindowOf } from '../../systems/decisionWindows';
import { updateEnemyAISystem } from '../../systems/EnemyAISystem';
import { resolveMidRunDraftContext } from '../../systems/combatDoorRewards';
import { updateProgressionSystem } from '../../systems/ProgressionSystem';
import { getWorldCampaignContext } from '../rpg/campaignAndContracts';
import { clientFixedUpdate } from './controllerCoopClient';
import { coopHostAfterTick, runHubSquadSystems, runSquadSystems } from './controllerCoopHost';
import { isSoloFrozenByContextLoss, syncContextLossState } from './controllerRenderer';
import { enterBossIntro, pollGamepad, syncSoundtrack } from './controllerFeedback';
import { syncAdaptiveAudioScene, syncLiveBossSpawnSpectacle } from './controllerAtmosphereBridge';
import { autoResolveModal, beginDraftFor, enterUpgradePhase } from './controllerModals';
import { checkpointRoomEntry, clearSoloRunSuspendSave } from './controllerSaveActions';
import { radioOnDefeat, stepRadioDialInput, syncRadioStatic } from './controllerRadioComms';
import { followAmarraVisitor } from './controllerHubActions';
import { getActiveSceneCameraFrame, isBlockingSceneActive, isSceneActive, playStageMusic, stepStagedCinematic, tickSceneForPhase } from './controllerScenes';
import { stepBastionDoorListen, stepWorldRegionInController } from './controllerWorldRegion';
import { openDecisionSquadBreach, tickDecisionModalVote } from './controllerDecisions';
import { stepAct1GateStandoff } from '../../systems/gateSceneSystem';
import { shouldOpenSquadBreachDecision } from '../../systems/squadAllySystem';
import { settleSquadAllyBandage } from '../../systems/squadAllyWounds';
import { syncCorpseAudioFrame } from '../narrative/corpseCues';
import { syncEndingAudioFrame } from '../narrative/endingCues';
import { getEndingCamera } from '../../systems/endings/endingRunner';
import { syncLampAudioFrame } from '../narrative/lampCues';
import { syncStalkAudioFrame } from '../narrative/stalkCues';
import { stepShownStage } from '../narrative/sceneDirector';
import { syncStageAudioFrame } from '../narrative/stageCues';
import { getStageCamera, setStageStill, watchStage } from '../narrative/stagedScenes';
import { syncStoryRoomAudioFrame } from '../narrative/storyRoomCues';
import { isRainingOn } from '../../systems/corrosiveRain';
import { stepDescentSound } from '../../systems/descentSound';
import { stepForgeWhisper } from '../../systems/furnace';
import { getCityHubState } from '../hub/cityHubState';
import { hubAir, stepPlaceSounds } from './controllerPlaceSounds';
import { stepFlashlight } from '../../systems/flashlightBeats';
import { syncEchoNamesAudioFrame } from '../narrative/echoNamesCues';
import { syncTruceAudioFrame } from '../narrative/truceCues';
import { syncMareaBreathAudioFrame } from '../../engine/audio/sfxMareaBreath';
import {
  ATMOSPHERE_CONFIG,
  ensureAtmosphereRuntime,
  evaluateElasticPunchOffset,
  findActiveFramingBoss,
} from '../../systems/atmosphereAndCamera';
import { isInterludeRegionId } from '../worldRegion/interludeRegions';
import { nextLayoutSeedAfterDeath } from '../../systems/regionVariation';
import { handleIncursionDeath, handleSemiOpenWorldDeath } from '../save/worldSaveStore';
import {
  buildHudKey,
  emitHudNow,
  HUD_THROTTLE_SECONDS,
  recordFinishedRun,
  snapCameraToLocal,
  type ControllerState,
} from './controllerState';
import { frameLocalPair, isOnlineSquad, localAimWeight } from '../../systems/localCoop';
import { watchLocalPads } from './localCoop';

export { buildHudKey, emitHudNow };

export function fixedUpdate(ctrl: GameController, state: ControllerState, fixedDt: number): void {
  syncContextLossState(ctrl, state);
  if (isSoloFrozenByContextLoss(ctrl, state)) return;
  watchLocalPads(ctrl, state);
  if (ctrl.world.netRole === 'client') {
    clientFixedUpdate(ctrl, state, fixedDt);
    return;
  }
  hostFixedUpdate(ctrl, state, fixedDt);
  if (ctrl.world.netRole === 'host') coopHostAfterTick(ctrl, state);
}

export function hostFixedUpdate(ctrl: GameController, state: ControllerState, fixedDt: number): void {
  const phase = ctrl.fsm.phase;
  const { width: viewW, height: viewH } = ctrl.renderer.getViewportMetrics();
  const aimProj = ctrl.renderer.getEffectiveCameraView?.() ?? ctrl.camera.getAimProjection();
  ctrl.input.updateWorldPointer(aimProj.aimX, aimProj.aimY, viewW, viewH, aimProj.zoom);

  if (phase === 'title') {
    updateEnemyAISystem(ctrl.world, ctrl.input.pointer, fixedDt, true);
    ctrl.input.endFixedStep();
    return;
  }

  if (phase === 'hub') {
    pollGamepad(ctrl, state);
    ctrl.input.tickBuffers(fixedDt);
    if (isBlockingSceneActive(ctrl.world)) {
      tickSceneForPhase(ctrl, fixedDt);
      ctrl.input.endFixedStep();
      return;
    }
    const hubOutcome = runHubSquadSystems(ctrl, state, fixedDt);
    followAmarraVisitor(ctrl, state);
    if (hubOutcome.launchExpedition) {
      ctrl.launchExpeditionFromHub(hubOutcome.actId);
    }
    ctrl.input.endFixedStep();
    return;
  }

  if (phase === 'boss_intro') {
    ctrl.world.bossIntroTimer = Math.max(0, ctrl.world.bossIntroTimer - fixedDt);
    if (ctrl.world.bossIntroTimer <= 0) {
      ctrl.skipBossIntro();
    }
    ctrl.input.endFixedStep();
    return;
  }

  if (phase !== 'playing') {
    if (phase === 'upgrade' && isOnlineSquad(ctrl.world)) {
      // Squad windows time out so one slow (or disconnected) player can never freeze the whole room.
      state.session.modalSecondsLeft -= fixedDt;
      if (state.session.modalSecondsLeft <= 0) autoResolveModal(ctrl, state);
    }
    ctrl.input.endFixedStep();
    return;
  }

  pollGamepad(ctrl, state);
  if (stepStagedCinematic(ctrl, state, fixedDt)) {
    ctrl.input.endFixedStep();
    return;
  }
  tickSceneForPhase(ctrl, fixedDt);
  watchStage(ctrl.world, fixedDt);
  stepAct1GateStandoff(ctrl.world, fixedDt);
  state.session.runSeconds += fixedDt;
  tickDecisionModalVote(ctrl, state, fixedDt);
  ctrl.input.tickBuffers(fixedDt);
  stepRadioDialInput(ctrl, state, fixedDt);
  runSquadSystems(ctrl, state, fixedDt);

  const livingBoss = ctrl.world.getLivingBoss();
  if (livingBoss) {
    ctrl.audio.setBossMusicIntensity(livingBoss.bossPhase);
  }
  syncLiveBossSpawnSpectacle(ctrl, state);

  const inWorldRegion = stepWorldRegionInController(ctrl, state, fixedDt);
  const outcome = inWorldRegion
    ? (() => {
        ctrl.world.roomElapsedTime += fixedDt;
        if (ctrl.world.allPlayersDown()) {
          ctrl.world.defeatBeatTimer -= fixedDt;
          return { advanceDirectRoom: false, enterUpgradeDraft: false, triggerGameOver: ctrl.world.defeatBeatTimer <= 0 };
        }
        return { advanceDirectRoom: false, enterUpgradeDraft: false, triggerGameOver: false };
      })()
    : updateProgressionSystem(ctrl.world, fixedDt);
  // If completing a Challenge Obelisk offered a 3rd weapon while player holds 2 -> open weapon_swap!
  if (ctrl.world.pendingWeaponOffer && ctrl.world.upgradeMode === 'weapon_swap' && ctrl.fsm.is('playing')) {
    ctrl.input.clearAll();
    enterUpgradePhase(ctrl, state);
    emitHudNow(ctrl, state);
    ctrl.input.endFixedStep();
    return;
  }
  if (outcome.triggerGameOver) {
    ctrl.input.clearAll();
    radioOnDefeat(ctrl, state);
    if (inWorldRegion) {
      // Semi-Open World Death: keep WorldSaveV2 intact, drop 50% Recovery Echo, respawn at last Waypoint or Hub
      const deathRes = handleSemiOpenWorldDeath(ctrl.world);
      ctrl.audio.playDefeat();
      for (const p of ctrl.world.players) {
        p.hp = p.maxHp;
        p.trailHp = p.maxHp;
        p.mana = p.maxMana;
        p.downed = false;
        p.reviveProgress = 0;
      }
      const wr = ctrl.world.runtime.worldRegion;
      if (wr?.layoutSeed) wr.layoutSeed = nextLayoutSeedAfterDeath(wr.regionId, wr.layoutSeed);
      if (wr && isInterludeRegionId(wr.regionId)) {
        // Back to its refuge, with the fights already won behind.
        const { clearedZoneIds, marks } = wr;
        ctrl.enterWorldRegion(wr.regionId);
        Object.assign(ctrl.world.runtime.worldRegion!, { clearedZoneIds, marks, triggeredZoneIds: [...clearedZoneIds] });
      } else if (deathRes.destination === 'waypoint' && deathRes.waypoint) {
        ctrl.enterWorldRegion(deathRes.waypoint.regionId, deathRes.waypoint.sectorId, deathRes.waypoint.spawnId);
      } else {
        ctrl.returnToCityHub();
      }
      ctrl.input.endFixedStep();
      return;
    }
    ctrl.audio.setMusicState('paused', ctrl.world.room.biomeId, false);
    ctrl.audio.playDefeat();
    ctrl.fsm.transition('gameover');
    settleSquadAllyBandage(ctrl.world);
    handleIncursionDeath();
    clearSoloRunSuspendSave(ctrl, state);
    recordFinishedRun(ctrl, state);
    emitHudNow(ctrl, state);
  } else if (
    getWorldCampaignContext(ctrl.world).inCampaignExpedition &&
    getWorldCampaignContext(ctrl.world).actClearedBannerSent &&
    outcome.enterUpgradeDraft &&
    ctrl.world.room.isBossRoom
  ) {
    // Act Boss defeated in a Campaign Expedition: return to City-Hub with persistent unlocks & Crossroads Decision!
    ctrl.audio.playRoomClear();
    ctrl.returnToCityHub();
    ctrl.input.endFixedStep();
    return;
  } else if (ctrl.world.pendingRelicDraft && ctrl.fsm.is('playing')) {
    // Minute-1 Room-1 build-defining draft, door relic rewards & major relic sources (Obelisk, Secret Room)
    ctrl.world.pendingRelicDraft = false;
    ctrl.input.clearAll();

    if (isOnlineSquad(ctrl.world)) {
      state.session.draftActive = true;
      state.session.draftIsBoss = false;
      state.session.draftIsMidRun = true;
      state.session.draftQueue = ctrl.world.players.map((p) => p.slot);
      const first = state.session.draftQueue.shift() ?? ctrl.world.localSlot;
      beginDraftFor(ctrl, state, first);
    } else {
      state.session.draftIsMidRun = true;
      ctrl.world.rollRelicDraft(resolveMidRunDraftContext(ctrl.world));
      enterUpgradePhase(ctrl, state);
      emitHudNow(ctrl, state);
    }
  } else if (
    !ctrl.world.pendingRelicDraft &&
    ctrl.fsm.is('playing') &&
    !getWindowOf(ctrl.world, ctrl.world.localSlot) &&
    shouldOpenSquadBreachDecision(ctrl.world)
  ) {
    openDecisionSquadBreach(ctrl, state);
    ctrl.input.endFixedStep();
    return;
  } else if (outcome.enterUpgradeDraft) {
    ctrl.audio.setMusicState('explore', ctrl.world.room.biomeId, false);
    ctrl.input.clearAll();
    state.session.draftIsMidRun = false;
    if (isOnlineSquad(ctrl.world)) {
      // Everyone drafts a relic, one after another (each with a time limit).
      state.session.draftActive = true;
      state.session.draftIsBoss = ctrl.world.room.isBossRoom;
      state.session.draftQueue = ctrl.world.players.map((p) => p.slot);
      const first = state.session.draftQueue.shift() ?? ctrl.world.localSlot;
      beginDraftFor(ctrl, state, first);
    } else {
      enterUpgradePhase(ctrl, state);
      emitHudNow(ctrl, state);
    }
  } else if (outcome.advanceDirectRoom) {
    ctrl.world.loadNextCombatRoom();
    checkpointRoomEntry(ctrl, state);
    snapCameraToLocal(ctrl);
    for (const input of state.localInputs.values()) input.clearTaps();
    ctrl.input.clearTaps();
    ctrl.loop.resetAccumulator();
    if (ctrl.world.room.isBossRoom && ctrl.world.getLivingBoss()) {
      enterBossIntro(ctrl, state);
    } else {
      syncSoundtrack(ctrl);
      emitHudNow(ctrl, state);
    }
  }

  ctrl.input.endFixedStep();
}

export function visualUpdate(ctrl: GameController, state: ControllerState, realDt: number): void {
  syncContextLossState(ctrl, state);
  if (isSoloFrozenByContextLoss(ctrl, state)) return;
  const phase = ctrl.fsm.phase;
  const { width: viewW, height: viewH } = ctrl.renderer.getViewportMetrics();
  ctrl.renderer.setLocalHitstopState?.(ctrl.loop.localHitstopTime, ctrl.loop.hitstopTargetId);

  syncEndingAudioFrame(ctrl.world, ctrl.audio, realDt, phase === 'playing');
  stepShownStage(ctrl.world, realDt);
  syncStageAudioFrame(ctrl.world, ctrl.audio, (cue) => playStageMusic(ctrl, cue));
  syncCorpseAudioFrame(ctrl.world, ctrl.audio, realDt, phase === 'playing');
  syncLampAudioFrame(ctrl.world, ctrl.audio, phase === 'playing');
  syncStalkAudioFrame(ctrl.world, ctrl.audio, realDt, phase === 'playing');
  syncStoryRoomAudioFrame(ctrl.world, ctrl.audio, realDt, phase === 'playing');
  stepFlashlight(ctrl.world, ctrl.audio, realDt, phase === 'playing');
  stepDescentSound(ctrl.world, ctrl.audio, realDt, phase === 'playing');
  stepForgeWhisper(ctrl.world, ctrl.audio, realDt, phase === 'hub');
  stepPlaceSounds(ctrl.world, ctrl.audio, realDt, phase === 'hub', phase === 'playing');
  const echoWavering = syncEchoNamesAudioFrame(ctrl.world, ctrl.audio, realDt, phase === 'playing');
  if (phase === 'playing') {
    const me = ctrl.world.getLocalPlayer();
    let activeDangerTier: 'none' | 'T2' | 'T3' =
      ctrl.world.mortarTelegraphs.length > 0 || ctrl.world.bossBeams.length > 0 ? 'T2' : 'none';
    for (let i = 0; i < ctrl.world.enemies.length; i++) {
      const e = ctrl.world.enemies[i];
      if (e.dying) continue;
      if ((e.verbState?.channelTimer ?? 0) > 0) { activeDangerTier = 'T3'; break; }
      if (e.isHeavyTelegraph && e.attackState === 'windup') activeDangerTier = 'T2';
    }
    ctrl.audio.updateMixState(realDt, {
      lowHp: me.hp > 0 && me.hp <= 2,
      activeDangerTier,
      echoWavering,
      allowEchoSilence: true,
    });
  } else {
    ctrl.audio.updateMixState(realDt, {
      lowHp: false,
      activeDangerTier: 'none',
      echoWavering: false,
      allowEchoSilence: false,
    });
  }

  if ((phase === 'playing' || phase === 'hub') && !isBlockingSceneActive(ctrl.world)) {
    const atmo = ensureAtmosphereRuntime(ctrl.world);
    const air = phase === 'hub' ? hubAir(getCityHubState(ctrl.world)?.evolutionTier ?? 0) : null;
    const maxCap = viewW <= 820 ? ATMOSPHERE_CONFIG.weatherPoolCapMobile : ATMOSPHERE_CONFIG.weatherPoolCapPc;
    ctrl.audio.updateAmbientAtmosphere({
      active: true,
      gradingId: phase === 'hub' ? 'bastion' : atmo.gradingId,
      weatherKind: air ? air.weatherKind : atmo.weatherKind,
      weatherDensity: air ? air.weatherDensity : maxCap > 0 ? atmo.activeParticleCount / maxCap : 0,
      riftPressure: atmo.riftPressure,
      sheltered: !isRainingOn(ctrl.world, ctrl.world.getLocalPlayer()),
    });
  } else {
    ctrl.audio.stopAmbientAtmosphere();
  }
  syncAdaptiveAudioScene(ctrl, realDt);
  syncTruceAudioFrame(ctrl.world, ctrl.audio, realDt, phase === 'playing');
  syncRadioStatic(ctrl);
  syncMareaBreathAudioFrame(ctrl.world, ctrl.audio, realDt, phase === 'playing' && !isSceneActive(ctrl.world));

  if (phase === 'title') {
    ctrl.world.updateVisualPools(realDt);
    ctrl.camera.updateZoom(viewW, viewH, false, realDt);
    ctrl.camera.updateAmbientPan(ctrl.world.room.width, ctrl.world.room.height, realDt);
    return;
  }

  if (phase === 'boss_intro') {
    ctrl.world.updateVisualPools(realDt * 0.25);
    ctrl.camera.updateZoom(viewW, viewH, true, realDt);
    const boss = ctrl.world.getLivingBoss();
    if (boss) {
      ctrl.camera.updateFollow(
        boss.x,
        boss.y,
        0,
        0,
        ctrl.world.room.width,
        ctrl.world.room.height,
        viewW,
        viewH,
        realDt,
      );
    }
    return;
  }

  if (phase === 'playing' || phase === 'hub') {
    ctrl.world.updateVisualPools(realDt);
    const atmo = ensureAtmosphereRuntime(ctrl.world);
    const framingBoss = phase === 'playing' ? findActiveFramingBoss(ctrl.world) : null;
    const bossShot = phase === 'playing' && (ctrl.world.room.isBossRoom || Boolean(framingBoss));
    const pair = frameLocalPair(ctrl.world, { width: viewW, height: viewH }, ctrl.camera.computeTargetZoom(viewW, viewH, bossShot));
    ctrl.camera.updateZoom(viewW, viewH, bossShot, realDt, pair?.maxZoom);
    const me = ctrl.world.getLocalPlayer();
    // A fallen player spectates the nearest living teammate instead of staring at their own body.
    const camTarget = pair ?? (me.hp > 0 ? me : (ctrl.world.nearestLivingPlayer(me.x, me.y) ?? me));
    // Combat aim look-ahead is owned by `combatCameraChoreography.ts` inside the renderer to avoid double-stacking.
    const aimOffsetX = 0;
    const aimOffsetY = 0;
    const revealWeight =
      framingBoss && atmo.bossRevealTimer > 0 && !atmo.reduceMotion
        ? Math.sin((1 - atmo.bossRevealTimer / ATMOSPHERE_CONFIG.bossRevealDurationSec) * Math.PI)
        : 0;
    const punchOffset = phase === 'playing' ? evaluateElasticPunchOffset(atmo, realDt) : 0;
    const doorLean = phase === 'playing' ? stepBastionDoorListen(ctrl, realDt) : { x: 0, y: 0 };
    const sceneCam = getActiveSceneCameraFrame(ctrl.world, camTarget.x, camTarget.y, ctrl.camera.zoom);
    setStageStill(atmo.reduceMotion);
    const ending = getEndingCamera(ctrl.world, ctrl.camera.computeTargetZoom(viewW, viewH, true));
    const stage = phase === 'playing' ? getStageCamera(ctrl.world) : null;
    const eye = ending ?? stage ?? sceneCam;
    const camTargetX = eye
      ? camTarget.x + (eye.targetX - camTarget.x) * eye.weight
      : camTarget.x + doorLean.x;
    const camTargetY = eye
      ? camTarget.y + (eye.targetY - camTarget.y) * eye.weight
      : camTarget.y + doorLean.y;
    const lens = ending ?? sceneCam;
    if (lens && lens.weight > 0) {
      const targetZoom = ctrl.camera.zoom + (lens.zoom - ctrl.camera.zoom) * Math.min(1, realDt * 4);
      ctrl.camera.setZoom(targetZoom);
    }
    const camOut = ctrl.camera.updateCinematic({
      targetX: camTargetX,
      targetY: camTargetY,
      bossX: framingBoss?.x ?? null,
      bossY: framingBoss?.y ?? null,
      // The pull towards the boss never leaves one of the two outside.
      bossBlendWeight: phase === 'playing' ? atmo.bossBlend * localAimWeight(ctrl.world) : 0,
      bossRevealWeight: revealWeight,
      aimDeltaX: aimOffsetX,
      aimDeltaY: aimOffsetY,
      cameraIntensity: atmo.cameraIntensity,
      reduceMotion: atmo.reduceMotion,
      lookAheadFrozen: atmo.lookAheadFreezeSec > 0,
      punchScaleOffset: punchOffset,
      stageZoom: stage?.zoom ?? 1,
      roomWidth: ctrl.world.room.width,
      roomHeight: ctrl.world.room.height,
      viewportWidth: viewW,
      viewportHeight: viewH,
      dt: realDt,
    });
    const camView = ctrl.renderer.getEffectiveCameraView?.() ?? null;
    const effProj = camView ?? ctrl.camera.getAimProjection();
    atmo.lookAheadX = camView ? camView.lookAheadX : camOut.lookAheadX;
    atmo.lookAheadY = camView ? camView.lookAheadY : camOut.lookAheadY;
    atmo.lastAimProjection = { aimX: effProj.aimX, aimY: effProj.aimY, zoom: effProj.zoom };
    ctrl.input.updateWorldPointer(effProj.aimX, effProj.aimY, viewW, viewH, effProj.zoom);

    state.hudThrottleTimer += realDt;
    if (state.hudThrottleTimer >= HUD_THROTTLE_SECONDS) {
      state.hudThrottleTimer = 0;
      const snap = ctrl.getSnapshot();
      const key = buildHudKey(snap);
      if (key !== state.lastHudKey) {
        state.lastHudKey = key;
        for (const listener of state.subscribers) {
          listener(snap);
        }
      }
    }
  }
}

export function render(ctrl: GameController, alpha: number, realDt: number): void {
  // Stopped in Amarra, what is behind the pause is still Amarra.
  const shown = ctrl.fsm.is('paused') && getCityHubState(ctrl.world) ? 'hub' : ctrl.fsm.phase;
  ctrl.renderer.render(ctrl.world, ctrl.camera, ctrl.input.pointer, shown, alpha, realDt);
}
