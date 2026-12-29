/**
 * Bridges the headless Scene Director (`src/core/narrative/sceneDirector.ts`) to GameController:
 * - Mara's Table opening on first solo Hub entry (`intro.seen` / `runsCompleted === 0`)
 * - Post-Death Wake-Up on solo Hub return after death (`<= 3s`, no knock wait)
 * - Act 1 Roll Call live in-combat on first Act 1 expedition (no pause, co-op host replicates via radio FX)
 */
import { getCampaignActById } from '../../data/campaignActs';
import type { SceneAudioCue, SceneCameraCue, SceneDef, SceneId, SceneLampCue } from '../../data/scenes';
import type { GameController } from '../GameController';
import {
  abortActiveScene,
  getActiveSceneCameraFrame,
  getSceneSnapshot,
  isBlockingSceneActive,
  isSceneActive,
  shouldPlayAct1RollCall,
  shouldPlayOpeningScene,
  skipActiveScene,
  startCustomScene,
  startScene,
  stepActiveScene,
  type SceneHostEffects,
} from '../narrative/sceneDirector';
import { forwardRadioFx } from '../net/netFxPipeline';
import { getWorldCampaignContext } from '../rpg/campaignAndContracts';
import { getNarrativeMemory } from '../save/worldSaveStore';
import { blurActiveElement, emitHudNow, type ControllerState } from './controllerState';

export { abortActiveScene, getActiveSceneCameraFrame, isBlockingSceneActive, isSceneActive };

function resolveCurrentActId(ctrl: GameController): string {
  const ctx = getWorldCampaignContext(ctrl.world);
  return ctx.actId || 'act_1_bastion';
}

function applySceneAudioCue(ctrl: GameController, cue: SceneAudioCue, sceneId: SceneId): void {
  const actId = resolveCurrentActId(ctrl);
  if (cue === 'silence') {
    ctrl.audio.triggerActSilence?.(actId, `scene:${sceneId}`);
    return;
  }
  ctrl.audio.setMusicState?.(cue, actId);
}

function applySceneLampAudio(ctrl: GameController, cue: SceneLampCue): void {
  if (cue === 'out' || cue === 'extinguish_wave') {
    ctrl.audio.playLampsDie?.();
  }
}

function applySceneCameraHint(ctrl: GameController, cue: SceneCameraCue): void {
  if (typeof cue.zoom === 'number' && Number.isFinite(cue.zoom) && ctrl.camera?.setZoom) {
    // Immediate subtle target zoom cue when lerpSec is 0; gradual blends run in visualUpdate.
    if ((cue.lerpSec ?? 0.6) <= 0.01) ctrl.camera.setZoom(cue.zoom);
  }
}

function buildSceneEffects(ctrl: GameController, state: ControllerState): SceneHostEffects {
  return {
    playBreath: (speaker) => ctrl.audio.playRadioBreath?.(speaker),
    playVoice: (speaker) => ctrl.audio.playRadioComm?.(speaker),
    playKnock: (mode) => ctrl.audio.playRadioKnock?.(mode),
    stopRadioAudio: () => ctrl.audio.stopRadioAudio?.(),
    replicateRadioLine: (commId) => forwardRadioFx(ctrl.world, state.fxBuffer, commId),
    flushReplicatedRadio: () => forwardRadioFx(ctrl.world, state.fxBuffer, null),
    applyCameraCue: (cue) => applySceneCameraHint(ctrl, cue),
    applyLampCue: (cue) => applySceneLampAudio(ctrl, cue),
    applyAudioState: (cue, sceneId) => applySceneAudioCue(ctrl, cue, sceneId),
    onSceneFinished: (sceneId: SceneId) => {
      if (sceneId === 'maras_table_opening' || sceneId === 'post_death_wakeup' || sceneId === 'amarra_bed7') {
        if (ctrl.fsm.is('hub')) {
          ctrl.audio.setMusicState?.('explore', ctrl.world.room.biomeId, false);
        }
        ctrl.input.clearAll();
        ctrl.loop.resetAccumulator();
        blurActiveElement();
        emitHudNow(ctrl, state);
      } else if (sceneId === 'act1_compuerta_order' && ctrl.fsm.is('playing')) {
        ctrl.audio.setMusicState?.('exploration', resolveCurrentActId(ctrl));
      }
    },
  };
}

/** Starts any catalog or dynamically constructed scene with full controller audio/camera/lamp hooks. */
export function startControllerScene(
  ctrl: GameController,
  state: ControllerState,
  sceneOrId: SceneId | SceneDef,
): boolean {
  const effects = buildSceneEffects(ctrl, state);
  return typeof sceneOrId === 'string'
    ? startScene(ctrl.world, sceneOrId, effects)
    : startCustomScene(ctrl.world, sceneOrId, effects);
}

/** Subscribes to phase transitions so leaving to Title cleanly aborts any active scene. */
export function bindSceneEvents(ctrl: GameController): void {
  ctrl.bus.on('phaseChanged', ({ to }) => {
    if (to === 'title') {
      abortActiveScene(ctrl.world);
    }
  });
}

/**
 * Called right before `radioOnHubEntered` inside `enterCityHub`.
 * Starts either Post-Death Wake-Up (solo death return) or Mara's Table opening (first solo entry).
 */
export function sceneOnHubEntered(ctrl: GameController, state: ControllerState): boolean {
  abortActiveScene(ctrl.world);
  if (ctrl.world.netRole === 'client') return false;

  const isDeathReturn = state.radio.pendingReturn?.trigger === 'hub_return_death';
  if (isDeathReturn) {
    ctrl.audio.setMusicState('paused', ctrl.world.room.biomeId, false);
    const started = startScene(ctrl.world, 'post_death_wakeup', buildSceneEffects(ctrl, state));
    if (started) ctrl.audio.playDeathRadioEcho?.();
    return started;
  }

  if (shouldPlayOpeningScene(ctrl.world.netRole, getNarrativeMemory())) {
    ctrl.audio.setMusicState('paused', ctrl.world.room.biomeId, false);
    return startScene(ctrl.world, 'maras_table_opening', buildSceneEffects(ctrl, state));
  }

  return false;
}

/**
 * Called right before `radioOnRunStart` when launching an expedition from the Hub.
 * Starts Act 1 Roll Call live in-combat (no pause) when eligible.
 */
export function sceneOnExpeditionStart(ctrl: GameController, state: ControllerState): boolean {
  abortActiveScene(ctrl.world);
  if (ctrl.world.netRole === 'client') return false;
  const ctx = getWorldCampaignContext(ctrl.world);
  const actOrder = ctx.inCampaignExpedition ? getCampaignActById(ctx.actId).order : 0;
  if (!shouldPlayAct1RollCall(ctrl.world.netRole, actOrder, getNarrativeMemory())) return false;
  return startScene(ctrl.world, 'act1_roll_call', buildSceneEffects(ctrl, state));
}

/** Advances the active scene only when the game is in the matching live phase (host/solo only). */
export function tickSceneForPhase(ctrl: GameController, dtSec: number): void {
  if (ctrl.world.netRole === 'client') return;
  const snap = getSceneSnapshot(ctrl.world);
  if (!snap.active) return;
  if (snap.mode === 'fullscreen' && !ctrl.fsm.is('hub')) return;
  if ((snap.mode === 'radio_live' || snap.mode === 'playable' || snap.mode === 'framing') && !ctrl.fsm.is('playing')) return;
  if (snap.mode === 'cinematic' && !ctrl.fsm.is('hub') && !ctrl.fsm.is('playing')) return;
  stepActiveScene(ctrl.world, dtSec);
}

/** Skips any active scene, persisting its completion fact and unblocking radio cleanly (host/solo only). */
export function skipCurrentScene(ctrl: GameController): boolean {
  if (ctrl.world.netRole === 'client') return false;
  return skipActiveScene(ctrl.world);
}
