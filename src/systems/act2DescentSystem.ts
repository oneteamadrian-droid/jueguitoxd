/**
 * Act 2 "El Descenso" 4-Floor Exhaustion Gauntlet (`act2DescentSystem.ts`):
 * Implements the canonical 4-floor descent from `docs/design/HISTORIA.md`:
 * - Floor 1: full control, slow breath, full radio.
 * - Floor 2: radio loses Teo, weapon light flickers (cue only; never steals control or aim).
 * - Floor 3: rising corpse speed escalates — cannot cut all, must choose & push down.
 * - Floor 4: no music, no radio (silence/terror cue), labored breath (`exhausted` somatic state).
 * - Exit room: door shuts behind, NO fanfare/loot, Tres sits against wall with idle hand tremor
 *   (player stands up whenever ready — zero timer rush!), and Ilsa (or Mara/radio fallback if Ilsa
 *   fell at Compuerta) delivers: «No digas nada. ... Era un chiste.»
 * Pure headless TypeScript (zero DOM, zero Math.random).
 */
import type { NarrativeMemory } from '../core/narrative/narrativeMemory';
import { getNarrativeMemory } from '../core/save/worldSaveStore';
import type { World } from '../core/World';
import { sustainSomaticExhaustion, tickSomaticFearSystem } from './somaticFearSystem';

export type Act2DescentFloor = 1 | 2 | 3 | 4;
export type Act2DescentPhase = 'inactive' | 'floor_1' | 'floor_2' | 'floor_3' | 'floor_4' | 'exit_room' | 'completed';
export type Act2DescentRadioState = 'full' | 'teo_lost' | 'silent';
export type Act2DescentBreathCadence = 'slow' | 'steady' | 'heavy' | 'labored';
export type Act2DescentMusicMode = 'normal' | 'terror' | 'silence';
export type Act2DescentSilenceCue = 'none' | 'terror' | 'silence_terror';
export type Act2DescentExitSpeakerId = 'ilsa' | 'mara';
export type Act2DescentExitDeliveryMode = 'beside_tres' | 'radio_fallback';

export interface Act2DescentExitLine {
  readonly speaker: string;
  readonly breath: 'R';
  readonly text: string;
  readonly pauseAfterSec: number;
}

export interface Act2DescentFloorProfile {
  readonly floor: Act2DescentFloor;
  readonly title: string;
  readonly fullControl: true;
  readonly breathCadence: Act2DescentBreathCadence;
  readonly radioState: Act2DescentRadioState;
  readonly teoOnRadio: boolean;
  readonly radioAvailable: boolean;
  readonly musicMode: Act2DescentMusicMode;
  readonly musicMuted: boolean;
  readonly silenceCue: Act2DescentSilenceCue;
  readonly weaponLightFlickerActive: boolean;
  readonly corpseRiseRateMult: number;
  readonly canCutAllCorpses: boolean;
  readonly pushDownRequired: boolean;
}

export interface Act2DescentExitResolution {
  readonly speakerId: Act2DescentExitSpeakerId;
  readonly speakerName: string;
  readonly deliveryMode: Act2DescentExitDeliveryMode;
  readonly lines: readonly Act2DescentExitLine[];
  readonly stageNote: string;
}

export interface Act2DescentRuntimeState {
  phase: Act2DescentPhase;
  floor: Act2DescentFloor | null;
  elapsedSec: number;
  floorElapsedSec: number;
  fullControl: boolean;
  breathCadence: Act2DescentBreathCadence;
  radioState: Act2DescentRadioState;
  teoOnRadio: boolean;
  radioAvailable: boolean;
  musicMode: Act2DescentMusicMode;
  musicMuted: boolean;
  silenceCue: Act2DescentSilenceCue;
  weaponLightFlickerActive: boolean;
  weaponLightIntensity01: number;
  corpseRiseRateMult: number;
  canCutAllCorpses: boolean;
  pushDownRequired: boolean;
  exitDoorSealed: boolean;
  fanfareSuppressed: boolean;
  lootSuppressed: boolean;
  tresSeated: boolean;
  canStandUpAtWill: boolean;
  autoStandTimerSec: null;
  exitElapsedSec: number;
  exitSpeakerId: Act2DescentExitSpeakerId | null;
  exitSpeakerName: string | null;
  exitDeliveryMode: Act2DescentExitDeliveryMode | null;
  exitLines: readonly Act2DescentExitLine[];
  exitLinesRevealedCount: number;
  exitStageNote: string | null;
  completed: boolean;
}

export const ACT2_DESCENT_FLOOR_PROFILES: Readonly<Record<Act2DescentFloor, Act2DescentFloorProfile>> = {
  1: { floor: 1, title: 'Piso uno · Control', fullControl: true, breathCadence: 'slow', radioState: 'full', teoOnRadio: true, radioAvailable: true, musicMode: 'normal', musicMuted: false, silenceCue: 'none', weaponLightFlickerActive: false, corpseRiseRateMult: 1.0, canCutAllCorpses: true, pushDownRequired: false },
  2: { floor: 2, title: 'Piso dos · Canal perdido', fullControl: true, breathCadence: 'steady', radioState: 'teo_lost', teoOnRadio: false, radioAvailable: true, musicMode: 'normal', musicMuted: false, silenceCue: 'none', weaponLightFlickerActive: true, corpseRiseRateMult: 1.15, canCutAllCorpses: true, pushDownRequired: false },
  3: { floor: 3, title: 'Piso tres · Sin tiempo de cortarlos', fullControl: true, breathCadence: 'heavy', radioState: 'teo_lost', teoOnRadio: false, radioAvailable: true, musicMode: 'terror', musicMuted: false, silenceCue: 'terror', weaponLightFlickerActive: true, corpseRiseRateMult: 1.85, canCutAllCorpses: false, pushDownRequired: true },
  4: { floor: 4, title: 'Piso cuatro · Solo la respiración', fullControl: true, breathCadence: 'labored', radioState: 'silent', teoOnRadio: false, radioAvailable: false, musicMode: 'silence', musicMuted: true, silenceCue: 'silence_terror', weaponLightFlickerActive: true, corpseRiseRateMult: 2.0, canCutAllCorpses: false, pushDownRequired: true },
};

export function getAct2DescentFloorProfile(floor: Act2DescentFloor): Act2DescentFloorProfile {
  return ACT2_DESCENT_FLOOR_PROFILES[floor];
}

type DescentMemorySlice = Pick<NarrativeMemory, 'fallenAllies' | 'act1GateSacrificedAllyId'>;

export function isIlsaFallenAtCompuerta(memory: DescentMemorySlice): boolean {
  return memory.fallenAllies.includes('ilsa') || memory.act1GateSacrificedAllyId === 'ilsa';
}

export function resolveAct2DescentExitSpeaker(memory: DescentMemorySlice): Act2DescentExitResolution {
  const ilsaFallen = isIlsaFallenAtCompuerta(memory);
  const speakerName = ilsaFallen ? 'Mara' : 'Ilsa';
  return {
    speakerId: ilsaFallen ? 'mara' : 'ilsa',
    speakerName,
    deliveryMode: ilsaFallen ? 'radio_fallback' : 'beside_tres',
    lines: [
      { speaker: speakerName, breath: 'R', text: 'No digas nada.', pauseAfterSec: 1.6 },
      { speaker: speakerName, breath: 'R', text: 'Era un chiste.', pauseAfterSec: 0 },
    ],
    stageNote: ilsaFallen
      ? 'La radio chasquea al otro lado de la puerta sellada. Mara no hace preguntas.'
      : 'Se sienta a su lado. Es la primera vez que alguien ve a Tres con miedo, y no lo cuenta.',
  };
}

function computeDeterministicFlicker01(elapsedSec: number): number {
  const wave = 0.5 + 0.5 * Math.sin(elapsedSec * 17.0) * Math.cos(elapsedSec * 7.3);
  const dip = Math.sin(elapsedSec * 29.0) > 0.72 ? 0.38 : 1.0;
  return +Math.max(0.32, Math.min(1, (0.55 + 0.45 * wave) * dip)).toFixed(3);
}

function applyFloorProfile(state: Act2DescentRuntimeState, floor: Act2DescentFloor): void {
  const p = ACT2_DESCENT_FLOOR_PROFILES[floor];
  state.phase = `floor_${floor}`;
  state.floor = floor;
  state.floorElapsedSec = 0;
  state.fullControl = p.fullControl;
  state.breathCadence = p.breathCadence;
  state.radioState = p.radioState;
  state.teoOnRadio = p.teoOnRadio;
  state.radioAvailable = p.radioAvailable;
  state.musicMode = p.musicMode;
  state.musicMuted = p.musicMuted;
  state.silenceCue = p.silenceCue;
  state.weaponLightFlickerActive = p.weaponLightFlickerActive;
  state.weaponLightIntensity01 = p.weaponLightFlickerActive ? computeDeterministicFlicker01(state.elapsedSec) : 1;
  state.corpseRiseRateMult = p.corpseRiseRateMult;
  state.canCutAllCorpses = p.canCutAllCorpses;
  state.pushDownRequired = p.pushDownRequired;
}

export function getAct2DescentState(world: World): Act2DescentRuntimeState | null {
  return world.runtime.act2Descent;
}

export function getAct2DescentCorpseRiseRateMult(world: World): number {
  const st = world.runtime.act2Descent;
  if (!st || st.phase === 'inactive' || st.phase === 'exit_room' || st.phase === 'completed') return 1;
  return st.corpseRiseRateMult;
}

/** Begins El Descenso on Floor 1 (full control, slow breath, full radio). */
export function startAct2Descent(world: World): Act2DescentRuntimeState {
  const p = ACT2_DESCENT_FLOOR_PROFILES[1];
  const state: Act2DescentRuntimeState = {
    ...p,
    phase: 'floor_1',
    elapsedSec: 0,
    floorElapsedSec: 0,
    weaponLightIntensity01: 1,
    exitDoorSealed: false,
    fanfareSuppressed: false,
    lootSuppressed: false,
    tresSeated: false,
    canStandUpAtWill: false,
    autoStandTimerSec: null,
    exitElapsedSec: 0,
    exitSpeakerId: null,
    exitSpeakerName: null,
    exitDeliveryMode: null,
    exitLines: [],
    exitLinesRevealedCount: 0,
    exitStageNote: null,
    completed: false,
  };
  world.runtime.act2Descent = state;
  return state;
}

/** Advances El Descenso sequentially: Floor 1 -> 2 -> 3 -> 4 -> Exit Room. */
export function advanceAct2DescentFloor(
  world: World,
  memoryOverride?: DescentMemorySlice,
): Act2DescentRuntimeState | null {
  const st = world.runtime.act2Descent;
  if (!st || st.phase === 'inactive' || st.phase === 'completed' || st.phase === 'exit_room') return st;
  if (st.floor === 1 || st.floor === 2 || st.floor === 3) {
    const nextFloor = (st.floor + 1) as Act2DescentFloor;
    applyFloorProfile(st, nextFloor);
    if (nextFloor === 4) sustainSomaticExhaustion(world, 3.0);
    return st;
  }

  // Floor 4 -> Exit room: door shuts behind, NO fanfare/loot, Tres sits with idle hand tremor.
  const exit = resolveAct2DescentExitSpeaker(memoryOverride ?? getNarrativeMemory());
  Object.assign(st, {
    phase: 'exit_room' as const,
    floor: null,
    floorElapsedSec: 0,
    fullControl: true,
    breathCadence: 'labored' as const,
    radioState: exit.deliveryMode === 'radio_fallback' ? ('teo_lost' as const) : ('silent' as const),
    teoOnRadio: false,
    radioAvailable: exit.deliveryMode === 'radio_fallback',
    musicMode: 'silence' as const,
    musicMuted: true,
    silenceCue: 'silence_terror' as const,
    weaponLightFlickerActive: false,
    weaponLightIntensity01: 1,
    corpseRiseRateMult: 1,
    canCutAllCorpses: true,
    pushDownRequired: false,
    exitDoorSealed: true,
    fanfareSuppressed: true,
    lootSuppressed: true,
    tresSeated: true,
    canStandUpAtWill: true,
    autoStandTimerSec: null,
    exitElapsedSec: 0,
    exitSpeakerId: exit.speakerId,
    exitSpeakerName: exit.speakerName,
    exitDeliveryMode: exit.deliveryMode,
    exitLines: exit.lines,
    exitLinesRevealedCount: 1,
    exitStageNote: exit.stageNote,
    completed: false,
  });

  world.pickups = [];
  const p = world.getLocalPlayer();
  if (p) { p.vx = 0; p.vy = 0; p.weaponCharging = false; p.dashTimer = 0; }
  sustainSomaticExhaustion(world, 3.0);
  return st;
}

/** Deterministic per-tick update for weapon flicker, Floor 3-4 corpse escalation, Floor 4 exhaustion & exit room. */
export function stepAct2Descent(world: World, dt: number): Act2DescentRuntimeState | null {
  const st = world.runtime.act2Descent;
  if (!st || st.phase === 'inactive' || st.phase === 'completed' || dt <= 0) return st;

  st.elapsedSec += dt;
  st.floorElapsedSec += dt;
  st.weaponLightIntensity01 = st.weaponLightFlickerActive ? computeDeterministicFlicker01(st.elapsedSec) : 1;

  if (st.corpseRiseRateMult > 1 && world.runtime.risingCorpses.length > 0) {
    const extraDt = dt * (st.corpseRiseRateMult - 1);
    for (let i = 0; i < world.runtime.risingCorpses.length; i++) world.runtime.risingCorpses[i].elapsed += extraDt;
  }

  if (st.phase === 'floor_4') {
    sustainSomaticExhaustion(world, 2.5);
    tickSomaticFearSystem(world, dt);
  } else if (st.phase === 'exit_room') {
    st.exitElapsedSec += dt;
    if (st.exitLines.length >= 2 && st.exitLinesRevealedCount < 2 && st.exitElapsedSec >= st.exitLines[0].pauseAfterSec) {
      st.exitLinesRevealedCount = 2;
    }
    // Zero timer rush: Tres stays seated with idle hand tremor until the player chooses to stand up.
    sustainSomaticExhaustion(world, 2.5);
    tickSomaticFearSystem(world, dt);
  }
  return st;
}

/** Player stands up from the exit room wall whenever ready (zero forced timer). */
export function standUpFromAct2DescentExit(world: World): boolean {
  const st = world.runtime.act2Descent;
  if (!st || st.phase !== 'exit_room') return false;
  st.tresSeated = false;
  st.canStandUpAtWill = false;
  st.exitLinesRevealedCount = st.exitLines.length;
  st.phase = 'completed';
  st.completed = true;
  return true;
}
