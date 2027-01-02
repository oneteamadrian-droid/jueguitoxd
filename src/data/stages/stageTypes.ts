/**
 * Shape of a staged scene: who stands where, from where it is seen and what light is left, shot by shot. Pure data.
 * Lengths are world px from the mark of the scene; +x is the side Tres is not on. A shot says only what changes from
 * the one written before it, and `core/narrative/stageFrame.ts` works out the picture at any moment.
 */
import type { StoryFactId } from '../../core/types';
import type { SceneAudioCue as StageAudioCue } from '../scenes';

export type StagePose = 'idle' | 'move' | 'kneel' | 'hurt' | 'limp' | 'charge' | 'strike' | 'rest';

export type StagePersonId =
  | 'mara' | 'kael' | 'korvus' | 'ilsa' | 'teo' | 'nadir' | 'anhel' | 'goran_leal' | 'veyra' | 'nera' | 'olmedo' | 'ada'
  | 'tres_echo' | 'hat_echo' | 'sapper' | 'watch';
export const STAGE_THING_IDS = [
  'bed', 'table', 'chair', 'table_lamp', 'post', 'hatch', 'paper', 'helmet', 'earpiece', 'tape', 'glass', 'ember', 'rifle', 'gate', 'furnace',
] as const;
export type StageThingId = (typeof STAGE_THING_IDS)[number];
export const isStageThing = (as: StagePersonId | StageThingId): as is StageThingId => (STAGE_THING_IDS as readonly string[]).includes(as);

export interface StageSpot {
  readonly x: number;
  readonly y: number;
  /** Where it looks, in radians: 0 is away from Tres, PI towards him. */
  readonly face?: number;
  readonly pose?: StagePose;
  /** 0 is not there. */
  readonly seen?: number;
  /** State of a thing or a detail of a person, from 0 to 1: a lit lamp, a hand on the neck, an open hatch. */
  readonly act?: number;
}

export interface StageRole {
  readonly as: StagePersonId | StageThingId;
  /** Tells apart those who wear the same. */
  readonly variant?: number;
}

export interface StageLight {
  readonly x: number;
  readonly y: number;
  readonly r: number;
  readonly hex?: string;
  /** 0 is off. */
  readonly a: number;
}

/** Sounds the scene makes by itself. The voice of whoever speaks is not here. */
export type StageSound = 'hatch' | 'lamp_on' | 'lamp_off' | 'knock' | 'exhale' | 'page' | 'metal' | 'whisper' | 'lamps_die' | 'sluice';

export interface StageShot {
  /** Seconds to get from the shot before to this one. */
  readonly blend?: number;
  /** Seconds between one of the cast and the next, in the order they are written. */
  readonly wave?: number;
  /** x, y and how close: 1 is the usual distance. */
  readonly camera?: readonly [number, number, number];
  /** 0 is the light of the room, 1 is none of it. */
  readonly dark?: number;
  readonly lights?: Readonly<Record<string, Partial<StageLight>>>;
  readonly cast?: Readonly<Record<string, Partial<StageSpot>>>;
  /** Heard as the shot begins. Once: it does not pass to the next. */
  readonly sound?: StageSound;
  /** What the music does from here on. */
  readonly audio?: StageAudioCue;
}

interface StageStepBase {
  readonly shot?: string;
}

/** Which of the lines the story handed over: a place in the list, the last, or all between the first and the last. */
export type StageLineRef = number | 'last' | 'middle' | 'all';

export type StageStep =
  | (StageStepBase & { readonly say: StageLineRef; /** Seconds it stays after being read. */ readonly hold?: number })
  | (StageStepBase & { readonly wait: number })
  | (StageStepBase & { readonly ask: string; readonly sec: number; readonly yes: readonly StageStep[]; readonly no: readonly StageStep[] });

export interface StageDef {
  /** `framing`: 20 s at most and you keep moving. `cinematic`: 90 s at most and everything stops. */
  readonly kind: 'framing' | 'cinematic';
  /** Scenes of one place share its people: the next one starts where the last one left them. */
  readonly place: string;
  readonly roles: Readonly<Record<string, StageRole>>;
  /** In the order they are seen. The first is how the place looks before anybody comes near. */
  readonly shots: Readonly<Record<string, StageShot>>;
  readonly script: readonly StageStep[];
  /** How it is left. Without it, whoever was there goes with the light. */
  readonly rest?: string;
  /** Where Tres ends up in a cinematic. */
  readonly tres?: readonly [number, number];
  /** Who speaks from the radio and not from the room. */
  readonly byRadio?: readonly string[];
  /** What a voice is called here, when it is not the one everybody knows by that name. */
  readonly names?: Readonly<Record<string, string>>;
  /** What the narrator says is seen, and is not said. True keeps his words. */
  readonly narrated?: boolean;
  readonly fact?: StoryFactId;
}
