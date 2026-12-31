/**
 * Controller bridge connecting `amarraLivingHub.ts` + `campaignRoutes.ts` to the grounded
 * physical Hub stations (`amarraLivingStations.ts`), one-time Amarra iron bell audio,
 * and the zero-fact Bed 7 ("La cama que nadie asignó") framing scene.
 */
import { AMARRA_POST_CENTINELA_VIGNETTES, BED7_CANON_LINES } from '../../data/amarraScenes';
import { DEFAULT_CAMPAIGN_ACT_ID, getCampaignActById } from '../../data/campaignActs';
import type { SceneDef, SceneStep } from '../../data/scenes';
import {
  evaluateAmarraLivingState,
  interactWithAmarraBed7,
  onEnterAmarraAfterExpedition,
  resolveAmarraResidentLine,
} from '../../systems/amarraLivingHub';
import { visitListeningTable } from '../../systems/listeningTable';
import type { GameController } from '../GameController';
import {
  registerAmarraLivingHooks,
  type AmarraStationInteractionResult,
} from '../hub/amarraLivingStations';
import { getActiveCampaignRoute, selectCampaignRoute } from '../narrative/campaignRoutes';
import { getCityHubState } from '../hub/cityHubState';
import { isVisitorAbroad, type HubVisitorPhase } from '../hub/hubVisitor';
import { getNarrativeMemory } from '../save/worldSaveStore';
import { startControllerScene } from './controllerScenes';
import { notify, type ControllerState } from './controllerState';

let hooksRegistered = false;

/** Idempotently binds `amarraLivingHub` and `campaignRoutes` to `amarraLivingStations`. */
export function ensureAmarraLivingHooksRegistered(): void {
  if (hooksRegistered) return;
  hooksRegistered = true;
  registerAmarraLivingHooks({
    evaluateLivingState: (memory) => evaluateAmarraLivingState(memory),
    onEnterAmarra: () => onEnterAmarraAfterExpedition(),
    interactBed7: (world) => {
      const res = interactWithAmarraBed7(undefined, world);
      if (!res.triggered || !res.scene) return null;
      return {
        stationId: 'infirmary',
        title: res.scene.title,
        lines: res.scene.steps.map((s) => (s.speaker === 'mara' ? `Mara: «${s.text}»` : s.text)),
        bed7Triggered: true,
        musicFade: res.musicFadeToSilence,
      };
    },
    interactBrunDesk: () => {
      const line = resolveAmarraResidentLine('brun', getNarrativeMemory());
      return {
        stationId: 'brun_desk',
        title: 'Mesa de Brun',
        lines: [line ?? 'Brun empuja la hoja de suministros sobre la madera.'],
      };
    },
    interactSquareKids: () => {
      const st = evaluateAmarraLivingState(getNarrativeMemory());
      const v = st.ilsaCheats
        ? AMARRA_POST_CENTINELA_VIGNETTES.kids_helmet_ilsa_cheats
        : AMARRA_POST_CENTINELA_VIGNETTES.kids_helmet_ball;
      return {
        stationId: 'square_kids',
        title: v.speaker,
        lines: [v.spokenLine ? `${v.sceneNote} ${v.spokenLine}` : v.sceneNote],
      };
    },
    interactListeningTable: (world) => {
      const act = getCampaignActById(getCityHubState(world)?.selectedActId ?? DEFAULT_CAMPAIGN_ACT_ID).order;
      return { stationId: 'listening_table', ...visitListeningTable(Math.max(1, Math.min(5, act)) as 1 | 2 | 3 | 4 | 5) };
    },
    selectCampaignRoute: (routeId) => {
      const res = selectCampaignRoute(routeId);
      return { ok: res.ok };
    },
    getActiveCampaignRoute: (memory) => getActiveCampaignRoute(memory),
  });
}

/** Called upon entering Amarra: rings the 7-year iron bell strictly once post-Centinela. */
export function onControllerEnterAmarra(ctrl: GameController): boolean {
  ensureAmarraLivingHooksRegistered();
  const entry = onEnterAmarraAfterExpedition();
  if (entry.ringBellNow) {
    ctrl.audio.playAmarraBell?.();
    return true;
  }
  return false;
}

const VISITOR_LINES: Partial<Record<HubVisitorPhase, string>> = {
  pounding: 'Mara: «Todos dentro. Apaguen las luces.»',
  walking: 'Mara: «Es el de la cama seis. Mire por dónde va.»',
  still: 'Mara: «Ya está. No late.»',
  down: 'Mara: «Iba a su cama.»',
};
let heardPhase: HubVisitorPhase | null = null;

/** Music and words of who comes back to the sixth bed (`hubVisitor.ts`). Called on every step in Amarra. */
export function followAmarraVisitor(ctrl: GameController, state: ControllerState): void {
  const visitor = getCityHubState(ctrl.world)?.visitor ?? null;
  const phase = visitor?.phase ?? null;
  if (phase === heardPhase) return;
  const wasAbroad = heardPhase === 'pounding' || heardPhase === 'walking' || heardPhase === 'lying';
  heardPhase = phase;
  const isAbroad = isVisitorAbroad(visitor);
  if (isAbroad && !wasAbroad) {
    ctrl.audio.setMusicState('paused', ctrl.world.room.biomeId, false);
    ctrl.audio.playLampsDie();
  } else if (wasAbroad && phase === 'still') {
    ctrl.audio.setMusicState('explore', ctrl.world.room.biomeId, false);
  }
  const line = phase ? VISITOR_LINES[phase] : undefined;
  if (line) notify(state, line);
}

/** Launches the Bed 7 framing scene (with audio fade and 0 story facts written) when triggered. */
export function launchBed7SceneIfTriggered(
  ctrl: GameController,
  state: ControllerState,
  result: AmarraStationInteractionResult,
): boolean {
  if (!result.bed7Triggered) return false;
  if (result.musicFade) {
    ctrl.audio.setMusicState?.('terror', 'act_1_bastion');
  }
  const maraRaw = result.lines.find((l) => l.startsWith('Mara:')) ?? BED7_CANON_LINES.maraDefaultLine;
  const maraText = maraRaw.replace(/^Mara:\s*«?/, '').replace(/»$/, '');
  const steps: SceneStep[] = [
    {
      kind: 'line',
      id: 'amarra_bed7_examine',
      speaker: 'mara',
      text: BED7_CANON_LINES.examineLine,
      durationMs: 2200,
      lightTarget: 0.45,
      lamps: 'dim',
    },
    {
      kind: 'silence',
      durationMs: 1200,
      lightTarget: 0.25,
      audioState: 'terror',
    },
    {
      kind: 'line',
      id: 'amarra_bed7_echo',
      speaker: 'echo',
      text: BED7_CANON_LINES.radioEchoLine,
      durationMs: 2400,
      stealthEcho: true,
      lightTarget: 0.35,
    },
    {
      kind: 'line',
      id: 'amarra_bed7_mara',
      speaker: 'mara',
      text: maraText,
      durationMs: 3200,
      lightTarget: 0.85,
    },
  ];
  const sceneDef: SceneDef = {
    id: 'amarra_bed7',
    mode: 'fullscreen',
    stageMode: 'framing',
    soloOnly: true,
    blocksGameplay: true,
    holdsRadio: true,
    lamps: 'dim',
    audioState: 'terror',
    // Strictly zero story facts written by Bed 7!
    steps,
  };
  return startControllerScene(ctrl, state, sceneDef);
}
