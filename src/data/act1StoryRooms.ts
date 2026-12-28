/**
 * Act 1 playable, enemy-free story rooms ("Salas de historia"):
 * - `teo_rehearsal` (Ternura — stages 1-1..1-2)
 * - `barred_post` (Tensión silenciosa — stages 1-3..1-4)
 * - `wounded_sahri` (Humanidad del enemigo — stage 1-5)
 * Pure static data (imports only types from `core/types` and sibling `data/` modules; zero DOM/simulation).
 */
import type { StoryFactId } from '../core/types';
import type { ExpeditionStageIndex } from './expeditionStages';

export const ACT1_STORY_ROOM_IDS = ['teo_rehearsal', 'barred_post', 'wounded_sahri'] as const;
export type Act1StoryRoomId = (typeof ACT1_STORY_ROOM_IDS)[number];

export type StoryRoomRadioState = 'static' | 'playing' | 'off';
export type WoundedSahriOutcome = 'alive' | 'shared_water' | 'shot';

export interface Act1StoryRoomDef {
  readonly id: Act1StoryRoomId;
  readonly eligibleStages: readonly ExpeditionStageIndex[];
}

export const ACT1_STORY_ROOMS: Readonly<Record<Act1StoryRoomId, Act1StoryRoomDef>> = {
  teo_rehearsal: {
    id: 'teo_rehearsal',
    eligibleStages: [1, 2],
  },
  barred_post: {
    id: 'barred_post',
    eligibleStages: [3, 4],
  },
  wounded_sahri: {
    id: 'wounded_sahri',
    eligibleStages: [5],
  },
};

export const ACT1_STORY_FACT_IDS = {
  teoJokeHeard: 'story.act1.teo_joke_heard',
  teoNoteKept: 'story.act1.teo_note_kept',
  closedEyes: 'story.act1.closed_eyes',
  sharedWater: 'story.act1.shared_water',
  shotWoundedSahri: 'story.act1.shot_wounded_sahri',
} as const satisfies Record<string, StoryFactId>;

export const ACT1_STORY_RULES = {
  /** Player interaction reach around each diegetic story prop/person. */
  interactReachPx: 66,
  /** Direct weapon/melee hit radius on the seated wounded sahri in Room C. */
  sahriHitRadiusPx: 22,
  /** Duration for Teo's spoken in-room lines. */
  voiceVisibleSec: 3.6,
  /** Brief kneel animation window when closing the fallen soldier's eyes in Room B. */
  kneelSec: 0.9,
  /** Head-bow animation duration when sharing water with the wounded sahri in Room C. */
  bowSec: 1.8,
  /** Startle animation window when Teo turns around in Room A. */
  startleSec: 0.75,
  /** Pause after Teo's startled reaction before offering the full joke (avoids overlapping voice lines). */
  teoOfferDelaySec: 2.4,
  /** Guard lamp pooled glow alpha before and after Teo tells the full joke. */
  teoLampBaseAlpha: 0.24,
  teoLampWarmAlpha: 0.34,
  /** Inset distance from inner wall face for the barred door prop in Room B. */
  barredDoorInsetPx: 56,
  /** Cold light radius entering through the unbarred door in Room B. */
  barredDoorColdLightRadius: 160,
  /** Slow, out-of-unison breathing cadence for the wounded sahri in Room C (slows after listening). */
  sahriBreathCycleSec: 3.4,
  sahriExhaleAtSec: 1.5,
  sahriSlowBreathCycleSec: 5.0,
  sahriSlowExhaleAtSec: 2.2,
  /** Subtle ambient static crackle cadence for the buzzing radio in Room B. */
  radioStaticIntervalSec: 2.3,
} as const;

/** Verbatim Spanish lines spoken in-room or over radio (never text boxes or moral popups). */
export const ACT1_STORY_TEXTS = {
  teoRehearsalEntry: 'A ver... «¿Cuántos del Pacto hacen falta para...» No, así no.',
  teoRehearsalStartled: '¡Eh! No se entra sin avisar. Olvida lo que has oído.',
  teoRehearsalOffer: '¿Te lo cuento? Si te hace gracia, aunque sea por dentro, dos golpes.',
  teoRehearsalJoke: '¿Cuántos del Pacto hacen falta para abrir una lata? Uno la abre y Kael redacta el parte en tres copias.',
  ilsaTeoNoteRadio: 'Es letra de Teo. Guárdala antes de que se moje.',
  echoBarredRadio: 'Cierren por dentro. El relevo ya llegó.',
  kaelBarredDoorRadio: 'En el parte no consta ningún relevo para ese puesto. Ninguno.',
  ilsaSharedWaterRadio: 'No te voy a preguntar por qué.',
  teoSharedWaterRadio: 'Ojalá se acuerde de tu cara.',
  sahriListenLine: 'No me lleven a la lámpara.',
} as const;

/** Short diegetic `[E]` labels shown only while standing beside an active story room interactable. */
export const ACT1_STORY_PROMPTS = {
  knockTeo: 'Dar dos golpes',
  takeTeoNote: 'Tomar la nota',
  closeEyes: 'Cerrar los ojos',
  playBarredRadio: 'Escuchar la radio',
  stopBarredRadio: 'Apagar la radio',
  liftBar: 'Levantar la tranca',
  shareWater: 'Compartir agua',
  listenSahri: 'Escuchar',
} as const;

export function isAct1StoryRoomId(value: unknown): value is Act1StoryRoomId {
  return value === 'teo_rehearsal' || value === 'barred_post' || value === 'wounded_sahri';
}

export function getEligibleAct1StoryRooms(stageIndex: ExpeditionStageIndex): Act1StoryRoomId[] {
  return ACT1_STORY_ROOM_IDS.filter((id) => ACT1_STORY_ROOMS[id].eligibleStages.includes(stageIndex));
}
