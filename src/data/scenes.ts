/**
 * Data-driven narrative scene definitions for the Scene Director.
 * Pure static catalog: imports types only from `src/core/types.ts` and `src/data/radioCommsCatalog.ts`.
 */
import type { StoryFactId } from '../core/types';
import type { RadioCommDef, RadioSpeakerId } from './radioCommsCatalog';

export type SceneId = 'maras_table_opening' | 'post_death_wakeup' | 'act1_roll_call';

/**
 * - `fullscreen`: overlays the viewport (e.g. Mara's Table in darkness / wake-up) and pauses Hub input.
 * - `radio_live`: runs live in-combat inside the radio overlay slot without pausing gameplay.
 */
export type ScenePresentationMode = 'fullscreen' | 'radio_live';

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
  | {
      readonly kind: 'breath';
      readonly speaker: RadioSpeakerId;
      readonly delayMs?: number;
      readonly durationMs: number;
      readonly lightTarget?: number;
    }
  | {
      readonly kind: 'silence';
      readonly durationMs: number;
      readonly lightTarget?: number;
    }
  | {
      readonly kind: 'line';
      readonly id: string;
      readonly speaker: RadioSpeakerId;
      readonly text: string;
      readonly durationMs: number;
      readonly lightTarget?: number;
      readonly replicateRadio?: boolean;
      readonly stealthEcho?: boolean;
    }
  | {
      readonly kind: 'knock_cue';
      readonly mode: 'live' | 'echo_return';
      readonly durationMs: number;
      readonly lightTarget?: number;
    }
  | {
      readonly kind: 'knock_wait';
      readonly id: string;
      readonly promptLabel: string;
      readonly openingLine?: SceneLinePayload;
      readonly reminderAtMs: number;
      readonly reminderLine: SceneLinePayload;
      readonly timeoutMs: number;
      readonly postKnockHoldMs: number;
      readonly lightTarget?: number;
    }
  | {
      readonly kind: 'random_line';
      readonly id: string;
      readonly speaker: RadioSpeakerId;
      readonly pool: readonly SceneLineVariant[];
      readonly durationMs: number;
      readonly lightTarget?: number;
    };

export interface SceneDef {
  readonly id: SceneId;
  readonly mode: ScenePresentationMode;
  readonly soloOnly: boolean;
  readonly blocksGameplay: boolean;
  readonly holdsRadio: boolean;
  /** Story fact persisted on both completion and skip. */
  readonly completionFact?: StoryFactId;
  readonly steps: readonly SceneStep[];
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

export const SCENES_BY_ID: Readonly<Record<SceneId, SceneDef>> = {
  maras_table_opening: MARAS_TABLE_OPENING_SCENE,
  post_death_wakeup: POST_DEATH_WAKEUP_SCENE,
  act1_roll_call: ACT1_ROLL_CALL_SCENE,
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
