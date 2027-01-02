/**
 * Bridges the headless Scene Director (`src/core/narrative/sceneDirector.ts`) to GameController:
 * - Mara's Table opening on first solo Hub entry (`intro.seen` / `runsCompleted === 0`)
 * - Post-Death Wake-Up on solo Hub return after death (`<= 3s`, no knock wait)
 * - Act 1 Roll Call live in-combat on first Act 1 expedition (no pause, co-op host replicates via radio FX)
 */
import { getCampaignActById } from '../../data/campaignActs';
import type { SceneAudioCue, SceneCameraCue, SceneDef, SceneId, SceneLampCue } from '../../data/scenes';
import { STAGES } from '../../data/stages';
import type { World } from '../World';
import type { GameController } from '../GameController';
import {
  abortActiveScene,
  getActiveSceneCameraFrame,
  getSceneSnapshot,
  getStageNow,
  isBlockingSceneActive,
  isSceneActive,
  isStageFreezing,
  shouldPlayAct1RollCall,
  shouldPlayOpeningScene,
  skipActiveScene,
  startCustomScene,
  startScene,
  stepActiveScene,
  type SceneHostEffects,
} from '../narrative/sceneDirector';
import { finishStage, getStageFrame, setStageHost, stageFloorSpot } from '../narrative/stagedScenes';
import { forwardRadioFx } from '../net/netFxPipeline';
import { getWorldCampaignContext } from '../rpg/campaignAndContracts';
import { getNarrativeMemory } from '../save/worldSaveStore';
import { syncSoundtrack } from './controllerAtmosphereBridge';
import { isLocalCoop } from '../../systems/localCoop';
import { blurActiveElement, emitHudNow, type ControllerState } from './controllerState';

export { abortActiveScene, getActiveSceneCameraFrame, isBlockingSceneActive, isSceneActive, isStageFreezing };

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

/** Null gives the place its music back. */
export function playStageMusic(ctrl: GameController, cue: SceneAudioCue | null): void {
  if (cue) applySceneAudioCue(ctrl, cue, 'stage');
  else syncSoundtrack(ctrl);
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
      if (sceneId === 'stage') {
        const at = getStageNow(ctrl.world);
        if (at) finishStage(ctrl.world, at);
        // What was pressed to skip is not a shot.
        ctrl.input.clearTaps();
        emitHudNow(ctrl, state);
        return;
      }
      if (sceneId === 'maras_table_opening' || sceneId === 'post_death_wakeup' || sceneId === 'amarra_bed7') {
        if (ctrl.fsm.is('hub')) {
          syncSoundtrack(ctrl);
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

/** Leaving to the title aborts any active scene, and whatever is staged in a room is played here. */
export function bindSceneEvents(ctrl: GameController, state: ControllerState): void {
  setStageHost(ctrl.world, (def) => {
    if (!ctrl.fsm.is('playing') || isSceneActive(ctrl.world)) return false;
    // Whatever somebody was saying over the game would stay written for as long as it is stopped.
    Object.assign(ctrl.world.encounter, { bossTaunt: '', bossTauntTimer: 0 });
    return startControllerScene(ctrl, state, def);
  });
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

const WALK_RATE = 4.5;
const MIN_WALK_PX_SEC = 46;

interface Walker { x: number; y: number; prevX: number; prevY: number; vx: number; vy: number }

/** One step towards a mark. Gives back what it covered. */
function walkTo(who: Walker, to: { readonly x: number; readonly y: number }, dt: number): number {
  const dx = to.x - who.x;
  const dy = to.y - who.y;
  const far = Math.hypot(dx, dy);
  const step = Math.min(far, Math.max(MIN_WALK_PX_SEC, far * WALK_RATE) * dt);
  Object.assign(who, { prevX: who.x, prevY: who.y, vx: 0, vy: 0 });
  if (far < 0.5) return 0;
  Object.assign(who, { x: who.x + (dx / far) * step, y: who.y + (dy / far) * step, vx: dx / far * (step / dt), vy: dy / far * (step / dt) });
  return step;
}

/** While a cinematic goes on nothing of the simulation runs: the squad walks to its marks, looks, and that is all. */
function standForStage(world: World, dt: number): void {
  const now = getStageNow(world);
  const frame = getStageFrame(world);
  if (!now || !frame) return;
  const def = STAGES[now.key];
  const [tx, ty] = def.tres ?? [-60, 0];
  const who = getSceneSnapshot(world).currentLine?.who;
  const speaker = frame.cast.find((c) => c.seen > 0.5 && def.roles[c.id].as === who) ?? frame.camera;
  const spot = (behind: number, side: number) => stageFloorSpot(world, now, { x: tx - behind, y: ty + side });
  world.players.forEach((p, i) => {
    const to = spot(i * 30, i === 0 ? 0 : i % 2 === 0 ? 34 : -34);
    p.walkDistance += to ? walkTo(p, to, dt) : walkTo(p, p, dt);
    p.aimAngle = Math.atan2(speaker.y - p.y, speaker.x - p.x);
  });
  world.runtime.companions?.field.forEach((c, i) => {
    const to = spot(46, i % 2 === 0 ? 46 : -46);
    walkTo(c, to ?? c, dt);
  });
}

/** True while a staged cinematic owns the whole step. */
export function stepStagedCinematic(ctrl: GameController, state: ControllerState, dt: number): boolean {
  if (!isStageFreezing(ctrl.world)) return false;
  for (const input of state.remoteInputs.values()) input.clear();
  if (isLocalCoop(ctrl.world)) for (const input of state.localInputs.values()) input.clearAll();
  standForStage(ctrl.world, dt);
  tickSceneForPhase(ctrl, dt);
  return true;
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
