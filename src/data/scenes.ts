/**
 * Data-driven narrative scene definitions for the Scene Director.
 * Pure static catalog: imports types only from `src/core/types.ts` and `src/data/radioCommsCatalog.ts`.
 */
import type { StoryFactId } from '../core/types';
import type { RadioCommDef, RadioSpeakerId } from './radioCommsCatalog';

export type SceneId =
  | 'maras_table_opening'
  | 'post_death_wakeup'
  | 'act1_roll_call'
  | 'act1_compuerta_order'
  | 'amarra_bed7'
  /** Any of `data/stages/`, seen in the room itself. */
  | 'stage';

/**
 * - `fullscreen`: overlays the viewport (e.g. Mara's Table in darkness / wake-up) and pauses Hub input.
 * - `radio_live`: runs live in-combat inside the radio overlay slot without pausing gameplay.
 * - `playable`: full player control (default live-staged scene).
 * - `framing`: Encuadre (<= 20 s), partial player control with camera/actor/lamp staging.
 * - `cinematic`: Cinemática (<= 90 s), full framing, ALWAYS skippable.
 */
export type SceneStageMode = 'playable' | 'framing' | 'cinematic';
export type ScenePresentationMode = 'fullscreen' | 'radio_live' | SceneStageMode;

export interface SceneCameraCue {
  readonly targetX?: number;
  readonly targetY?: number;
  readonly zoom?: number;
  readonly lerpSec?: number;
}

export interface SceneActorCue {
  readonly id: string;
  readonly x?: number;
  readonly y?: number;
  readonly facing?: number;
  readonly gesture?: string;
}

export type SceneLampCue = 'keep' | 'dim' | 'out' | 'extinguish_wave';

export type SceneAudioCue =
  | 'exploration'
  | 'squad'
  | 'horde'
  | 'terror'
  | 'refuge'
  | 'loss'
  | 'silence';

export interface SceneStepStageCues {
  /** Shot of the staged scene this step is seen from. Left out, the one before. */
  readonly shot?: string;
  readonly camera?: SceneCameraCue;
  readonly actors?: readonly SceneActorCue[];
  readonly lamps?: SceneLampCue;
  readonly audioState?: SceneAudioCue;
}

export interface SceneLinePayload {
  readonly id: string;
  readonly speaker: RadioSpeakerId;
  readonly text: string;
  /** Replicates this line to co-op guests via existing radio FX (`commId`). */
  readonly replicateRadio?: boolean;
  /** Suppresses Echo glitch/warning presentation so the line arrives unannounced. */
  readonly stealthEcho?: boolean;
}

export interface SceneLineVariant {
  readonly id: string;
  readonly text: string;
}

export type SceneStep =
  | (SceneStepStageCues & {
      readonly kind: 'breath';
      readonly speaker: RadioSpeakerId;
      readonly delayMs?: number;
      readonly durationMs: number;
      readonly lightTarget?: number;
    })
  | (SceneStepStageCues & {
      readonly kind: 'silence';
      readonly durationMs: number;
      readonly lightTarget?: number;
    })
  | (SceneStepStageCues & {
      readonly kind: 'line';
      readonly id: string;
      readonly speaker: RadioSpeakerId;
      readonly text: string;
      readonly durationMs: number;
      readonly lightTarget?: number;
      readonly replicateRadio?: boolean;
      readonly stealthEcho?: boolean;
    })
  | (SceneStepStageCues & {
      /** Somebody who is in the room, or whose radio sounds in it. */
      readonly kind: 'said';
      readonly id: string;
      readonly name: string;
      readonly who: string;
      /** Set when it comes through the radio. */
      readonly speaker: RadioSpeakerId | null;
      readonly text: string;
      readonly durationMs: number;
      readonly lightTarget?: number;
    })
  | (SceneStepStageCues & {
      readonly kind: 'knock_cue';
      readonly mode: 'live' | 'echo_return';
      readonly durationMs: number;
      readonly lightTarget?: number;
    })
  | (SceneStepStageCues & {
      readonly kind: 'knock_wait';
      readonly id: string;
      readonly promptLabel: string;
      readonly openingLine?: SceneLinePayload;
      readonly reminderAtMs: number;
      readonly reminderLine?: SceneLinePayload;
      readonly timeoutMs: number;
      readonly postKnockHoldMs: number;
      readonly lightTarget?: number;
      /** What follows depends on the answer, and saying nothing is one. Takes the place of whatever was left. */
      readonly branch?: (knocked: boolean) => readonly SceneStep[];
    })
  | (SceneStepStageCues & {
      readonly kind: 'random_line';
      readonly id: string;
      readonly speaker: RadioSpeakerId;
      readonly pool: readonly SceneLineVariant[];
      readonly durationMs: number;
      readonly lightTarget?: number;
    });

export interface SceneDef extends SceneStepStageCues {
  readonly id: SceneId;
  readonly mode: ScenePresentationMode;
  readonly stageMode?: SceneStageMode;
  readonly soloOnly: boolean;
  readonly blocksGameplay: boolean;
  readonly holdsRadio: boolean;
  /** Story facts persisted on both completion and skip (all three aliases honored). */
  readonly completionFact?: StoryFactId;
  readonly factOnComplete?: StoryFactId;
  readonly storyFact?: StoryFactId;
  readonly steps: readonly SceneStep[];
  /** Where it is staged, for a scene of `data/stages/`. */
  readonly stage?: StagePlace;
}

/** A staged scene on the floor of a room. */
export interface StagePlace {
  readonly key: string;
  readonly x: number;
  readonly y: number;
  readonly flip: 1 | -1;
}

export const POST_DEATH_WAKEUP_VARIANTS: readonly SceneLineVariant[] = [
  { id: 'wakeup_vuelto', text: 'Ya está. Ya has vuelto.' },
  { id: 'wakeup_respira', text: 'Respira. Tú sí puedes.' },
  { id: 'wakeup_mesa', text: 'La mesa te devuelve. No preguntes qué se queda.' },
];

export const MARAS_TABLE_OPENING_SCENE: SceneDef = {
  id: 'maras_table_opening',
  mode: 'fullscreen',
  soloOnly: true,
  blocksGameplay: true,
  holdsRadio: true,
  completionFact: 'intro.seen',
  steps: [
    // Pure darkness: hear Mara breathe before seeing anything.
    { kind: 'breath', speaker: 'mara', delayMs: 320, durationMs: 1150, lightTarget: 0 },
    // Warm surgical lamp fades in over Mara's table.
    { kind: 'silence', durationMs: 1400, lightTarget: 1 },
    {
      kind: 'knock_wait',
      id: 'opening_knock_wait',
      promptLabel: 'Contesta con dos golpes',
      openingLine: {
        id: 'scene_opening_contesta',
        speaker: 'mara',
        text: 'Si me oyes, contesta.',
      },
      reminderAtMs: 8000,
      reminderLine: {
        id: 'scene_opening_tiempo',
        speaker: 'mara',
        text: 'Tómate tu tiempo. Yo no me muevo.',
      },
      timeoutMs: 15000,
      postKnockHoldMs: 650,
      lightTarget: 1,
    },
    {
      kind: 'line',
      id: 'scene_opening_ahi_estas',
      speaker: 'mara',
      text: 'Bien. Ahí estás.',
      durationMs: 2400,
      lightTarget: 1,
    },
    {
      kind: 'line',
      id: 'scene_opening_manos',
      speaker: 'mara',
      text: 'No te levantes todavía. La mesa tarda en devolverte las manos.',
      durationMs: 3800,
      lightTarget: 1,
    },
    {
      kind: 'line',
      id: 'scene_opening_olvides',
      speaker: 'mara',
      text: 'Puede que olvides esto. Yo no.',
      durationMs: 3000,
      lightTarget: 1,
    },
    {
      kind: 'line',
      id: 'scene_opening_bastion',
      speaker: 'mara',
      text: 'Kael te espera en el Bastión.',
      durationMs: 2800,
      lightTarget: 1,
    },
    { kind: 'silence', durationMs: 450, lightTarget: 0 },
  ],
};

/** Post-death wake-up: strictly <= 3000 ms (250 + 2350 + 300 = 2900 ms), no knock wait. */
export const POST_DEATH_WAKEUP_SCENE: SceneDef = {
  id: 'post_death_wakeup',
  mode: 'fullscreen',
  soloOnly: true,
  blocksGameplay: true,
  holdsRadio: true,
  steps: [
    { kind: 'silence', durationMs: 250, lightTarget: 0.45 },
    {
      kind: 'random_line',
      id: 'scene_wakeup_line',
      speaker: 'mara',
      pool: POST_DEATH_WAKEUP_VARIANTS,
      durationMs: 2350,
      lightTarget: 1,
    },
    { kind: 'silence', durationMs: 300, lightTarget: 0 },
  ],
};

export const ACT1_ROLL_CALL_SCENE: SceneDef = {
  id: 'act1_roll_call',
  mode: 'radio_live',
  soloOnly: false,
  blocksGameplay: false,
  holdsRadio: true,
  completionFact: 'act1.rollcall.heard',
  steps: [
    {
      kind: 'line',
      id: 'scene_rollcall_pase',
      speaker: 'kael',
      text: 'Pase de lista.',
      durationMs: 1800,
      replicateRadio: true,
    },
    {
      kind: 'line',
      id: 'scene_rollcall_uno',
      speaker: 'ilsa',
      text: 'Uno.',
      durationMs: 1350,
      replicateRadio: true,
    },
    {
      kind: 'line',
      id: 'scene_rollcall_dos',
      speaker: 'teo',
      text: 'Dos.',
      durationMs: 1350,
      replicateRadio: true,
    },
    {
      kind: 'knock_wait',
      id: 'rollcall_knock_wait',
      promptLabel: 'Dos golpes',
      reminderAtMs: 5000,
      reminderLine: {
        id: 'scene_rollcall_tres',
        speaker: 'kael',
        text: '¿Tres?',
        replicateRadio: true,
      },
      timeoutMs: 8000,
      postKnockHoldMs: 700,
    },
    {
      kind: 'line',
      id: 'scene_rollcall_cuatro',
      speaker: 'echo',
      text: 'Cuatro.',
      durationMs: 1800,
      replicateRadio: true,
      stealthEcho: true,
    },
    { kind: 'silence', durationMs: 2000 },
    {
      kind: 'line',
      id: 'scene_rollcall_somos_tres',
      speaker: 'kael',
      text: '...Somos tres.',
      durationMs: 2800,
      replicateRadio: true,
    },
  ],
};

export const ACT1_COMPUERTA_ORDER_SCENE: SceneDef = {
  id: 'act1_compuerta_order',
  mode: 'framing',
  stageMode: 'framing',
  soloOnly: false,
  blocksGameplay: false,
  holdsRadio: true,
  lamps: 'dim',
  audioState: 'terror',
  steps: [
    {
      kind: 'line',
      id: 'scene_compuerta_order_1',
      speaker: 'kael',
      text: 'Cierre la compuerta. Es una orden.',
      durationMs: 2400,
      lamps: 'dim',
      audioState: 'terror',
    },
    {
      kind: 'silence',
      durationMs: 2000,
      audioState: 'silence',
    },
    {
      kind: 'line',
      id: 'scene_compuerta_order_2',
      speaker: 'kael',
      text: 'Es una orden mía.',
      durationMs: 2400,
      lamps: 'keep',
    },
  ],
};

export const AMARRA_BED7_SCENE: SceneDef = {
  id: 'amarra_bed7',
  mode: 'fullscreen',
  stageMode: 'framing',
  soloOnly: true,
  blocksGameplay: true,
  holdsRadio: true,
  lamps: 'dim',
  audioState: 'terror',
  steps: [
    { kind: 'line', id: 'amarra_bed7_examine', speaker: 'mara', text: 'Está tibia.', durationMs: 2200, lightTarget: 0.45, lamps: 'dim' },
    { kind: 'silence', durationMs: 1200, lightTarget: 0.25, audioState: 'terror' },
    { kind: 'line', id: 'amarra_bed7_echo', speaker: 'echo', text: 'Llegaste tarde.', durationMs: 2400, stealthEcho: true, lightTarget: 0.35 },
    { kind: 'line', id: 'amarra_bed7_mara', speaker: 'mara', text: 'Error de intendencia. Duerme en otra.', durationMs: 3200, lightTarget: 0.85 },
  ],
};

export const SCENES_BY_ID: Readonly<Record<Exclude<SceneId, 'stage'>, SceneDef>> = {
  maras_table_opening: MARAS_TABLE_OPENING_SCENE,
  post_death_wakeup: POST_DEATH_WAKEUP_SCENE,
  act1_roll_call: ACT1_ROLL_CALL_SCENE,
  act1_compuerta_order: ACT1_COMPUERTA_ORDER_SCENE,
  amarra_bed7: AMARRA_BED7_SCENE,
};

/**
 * Replicated radio line definitions for live co-op scenes (`act1_roll_call`).
 * Kept separate from `RADIO_COMMS` so `selectRadioComm` never selects them randomly, while
 * `receiveRadioFx` and `RadioCommsOverlay` can replay them on co-op guests over existing radio FX.
 */
export interface SceneRadioCommMeta {
  readonly comm: RadioCommDef;
  readonly visibleMs: number;
  readonly stealthEcho: boolean;
}

function collectReplicatedLines(scene: SceneDef): SceneRadioCommMeta[] {
  const out: SceneRadioCommMeta[] = [];
  for (const step of scene.steps) {
    if (step.kind === 'line' && step.replicateRadio) {
      out.push({
        comm: {
          id: step.id,
          speaker: step.speaker,
          trigger: 'act_entry',
          priority: 0,
          text: step.text,
        },
        visibleMs: step.durationMs,
        stealthEcho: Boolean(step.stealthEcho),
      });
    } else if (step.kind === 'knock_wait') {
      const candidates = [step.openingLine, step.reminderLine].filter(
        (l): l is SceneLinePayload => Boolean(l?.replicateRadio),
      );
      for (const line of candidates) {
        out.push({
          comm: {
            id: line.id,
            speaker: line.speaker,
            trigger: 'act_entry',
            priority: 0,
            text: line.text,
          },
          visibleMs: Math.max(1500, step.timeoutMs - step.reminderAtMs),
          stealthEcho: Boolean(line.stealthEcho),
        });
      }
    }
  }
  return out;
}

const SCENE_RADIO_ENTRIES: readonly SceneRadioCommMeta[] = collectReplicatedLines(ACT1_ROLL_CALL_SCENE);

export const SCENE_RADIO_META_MAP: Readonly<Record<string, SceneRadioCommMeta>> = Object.fromEntries(
  SCENE_RADIO_ENTRIES.map((entry) => [entry.comm.id, entry]),
);

export const SCENE_RADIO_COMMS_MAP: Readonly<Record<string, RadioCommDef>> = Object.fromEntries(
  SCENE_RADIO_ENTRIES.map((entry) => [entry.comm.id, entry.comm]),
);

export function isSceneRadioCommId(commId: string | null | undefined): boolean {
  return Boolean(commId && Object.prototype.hasOwnProperty.call(SCENE_RADIO_COMMS_MAP, commId));
}

export function isStealthEchoSceneCommId(commId: string | null | undefined): boolean {
  return Boolean(commId && SCENE_RADIO_META_MAP[commId]?.stealthEcho);
}
