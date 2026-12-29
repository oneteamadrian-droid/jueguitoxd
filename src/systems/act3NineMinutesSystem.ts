/**
 * Act 3 "Los Nueve Minutos" & Hundred-Body Gesture Room System (`act3NineMinutesSystem.ts`):
 * - Implements "Los nueve minutos" (`docs/design/RUTAS.md`): Osvaldo Trillo, mountain guide in
 *   a place without mountains, wakes breathing [R] («¿Ha nevado?»). Mara watches the clock
 *   (7:00 -> 1:30 remaining -> 0:00). At 1:30 remaining, Tres chooses `'clear_room'`,
 *   `'sit_with_osvaldo'`, or `'let_all_watch'`. At 0:00, breath fails ([R] -> [S]: «Desde arriba
 *   se ve el mar, ¿sabes?»). Rule 6 holds: Osvaldo CANNOT be saved. If Teo stays and watches
 *   (`'let_all_watch'`), sets lossless `teoSilentUntilAct5: true` on `NarrativeMemory`.
 * - Models the Hundred-Body Gesture beat (`triggerHundredBodiesBeat`): triggers Tres somatic
 *   `'fear'` beat as 100 bodies repeat the neck-pulse gesture in unison.
 * Pure headless TypeScript (zero DOM, zero Math.random).
 */
import type { NarrativeMemory } from '../core/narrative/narrativeMemory';
import type { RunSaveStorageLike } from '../core/save/runSaveTypes';
import { getNarrativeMemory, updateNarrativeMemory } from '../core/save/worldSaveStore';
import type { World } from '../core/World';
import { getSomaticFearSignals, triggerSomaticFearBeat, type SomaticFearBeatKind, type SomaticFearState } from './somaticFearSystem';

export const NINE_MINUTES_TOTAL_SEC = 540 as const;
export const NINE_MINUTES_WATCH_START_REMAINING_SEC = 420 as const; // 7:00 remaining
export const NINE_MINUTES_DECISION_WINDOW_SEC = 90 as const; // 1:30 remaining
export const HUNDRED_BODIES_COUNT = 100 as const;

export type Act3NineMinutesPhase = 'inactive' | 'hopeful' | 'decision_window' | 'breath_fails' | 'ended';
export type Act3NineMinutesWitnessChoice = 'clear_room' | 'sit_with_osvaldo' | 'let_all_watch';
export type Act3NineMinutesBreathMark = 'R' | 'S';

export interface Act3NineMinutesLine {
  readonly speaker: string;
  readonly breath: Act3NineMinutesBreathMark;
  readonly text: string;
  readonly whisper?: boolean;
}

export interface Act3NineMinutesRuntimeState {
  phase: Act3NineMinutesPhase;
  subjectName: 'Osvaldo Trillo';
  subjectRole: string;
  totalDurationSec: number;
  clockRemainingSec: number;
  clockDisplay: string;
  osvaldoBreath: Act3NineMinutesBreathMark;
  canSaveOsvaldo: false;
  osvaldoSaved: false;
  teoPresent: boolean;
  ilsaPresent: boolean;
  maraWatchedClock: boolean;
  decisionWindowOpen: boolean;
  witnessChoice: Act3NineMinutesWitnessChoice | null;
  roomCleared: boolean;
  satWithOsvaldo: boolean;
  everyoneWatched: boolean;
  teoStayedAndWatched: boolean;
  teoSilentFlagApplied: boolean;
  hopefulLines: readonly Act3NineMinutesLine[];
  maraWatchLine: Act3NineMinutesLine;
  failureLines: readonly Act3NineMinutesLine[];
  activeFailureLines: readonly Act3NineMinutesLine[];
  outcomeNote: string | null;
  hundredBodiesTriggered: boolean;
  hundredBodiesCount: number;
  completed: boolean;
}

export interface Act3NineMinutesOptions {
  readonly memoryOverride?: Pick<NarrativeMemory, 'fallenAllies' | 'act1GateSacrificedAllyId'>;
  readonly storage?: RunSaveStorageLike | null;
  readonly persistToMemory?: boolean;
}

export interface Act3HundredBodiesBeatResult {
  readonly triggered: boolean;
  readonly alreadyTriggered: boolean;
  readonly bodyCount: typeof HUNDRED_BODIES_COUNT;
  readonly gesture: 'neck_pulse';
  readonly somaticBeatKind: SomaticFearBeatKind;
  readonly somaticState: SomaticFearState;
  readonly idleHandTremor01: number;
  readonly shortBreathActive: boolean;
  readonly twoTapOffbeatMs: number;
  readonly description: string;
}

export const ACT3_NINE_MINUTES_FAILURE_LINES: readonly Act3NineMinutesLine[] = [
  { speaker: 'Osvaldo', breath: 'R', text: 'Desde arriba se ve el mar, ¿sabes?' },
  { speaker: 'Osvaldo', breath: 'R', text: 'Desde arriba se ve.' },
  { speaker: 'Osvaldo', breath: 'S', text: 'Desde arriba se ve el mar, ¿sabes?' },
];

export const ACT3_NINE_MINUTES_MARA_WATCH_LINE: Act3NineMinutesLine = {
  speaker: 'Mara',
  breath: 'R',
  text: 'Con Julio también fueron todos a buscar a su familia.',
  whisper: true,
};

type NineMinutesMemorySlice = Pick<NarrativeMemory, 'fallenAllies' | 'act1GateSacrificedAllyId'>;

export function formatNineMinutesClock(remainingSec: number): string {
  const clamped = Math.max(0, Math.ceil(Number.isFinite(remainingSec) ? remainingSec : 0));
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  return `${mins}:${secs < 10 ? '0' : ''}${secs}`;
}

export function isTeoPresentForNineMinutes(memory: NineMinutesMemorySlice): boolean {
  return !memory.fallenAllies.includes('teo') && memory.act1GateSacrificedAllyId !== 'teo';
}

export function isIlsaPresentForNineMinutes(memory: NineMinutesMemorySlice): boolean {
  return !memory.fallenAllies.includes('ilsa') && memory.act1GateSacrificedAllyId !== 'ilsa';
}

function buildHopefulLines(teoPresent: boolean): readonly Act3NineMinutesLine[] {
  return [
    { speaker: 'Osvaldo', breath: 'R', text: '¿Ha nevado?' },
    teoPresent
      ? { speaker: 'Teo', breath: 'R', text: '¿Que si ha...? ¡Mara! ¡Mara, que habla!' }
      : { speaker: 'Enfermero', breath: 'R', text: '¡Mara! ¡Mara, ha hablado!' },
  ];
}

function createInactiveState(teoPresent: boolean, ilsaPresent: boolean): Act3NineMinutesRuntimeState {
  return {
    phase: 'inactive', subjectName: 'Osvaldo Trillo', subjectRole: 'Guía de montaña en un sitio sin montañas',
    totalDurationSec: NINE_MINUTES_TOTAL_SEC, clockRemainingSec: NINE_MINUTES_WATCH_START_REMAINING_SEC,
    clockDisplay: formatNineMinutesClock(NINE_MINUTES_WATCH_START_REMAINING_SEC),
    osvaldoBreath: 'R', canSaveOsvaldo: false, osvaldoSaved: false,
    teoPresent, ilsaPresent, maraWatchedClock: false, decisionWindowOpen: false,
    witnessChoice: null, roomCleared: false, satWithOsvaldo: false, everyoneWatched: false,
    teoStayedAndWatched: false, teoSilentFlagApplied: false,
    hopefulLines: buildHopefulLines(teoPresent), maraWatchLine: ACT3_NINE_MINUTES_MARA_WATCH_LINE,
    failureLines: ACT3_NINE_MINUTES_FAILURE_LINES, activeFailureLines: [], outcomeNote: null,
    hundredBodiesTriggered: false, hundredBodiesCount: HUNDRED_BODIES_COUNT, completed: false,
  };
}

export function getAct3NineMinutesState(world: World): Act3NineMinutesRuntimeState | null {
  return world.runtime.act3NineMinutes;
}

/** Starts "Los Nueve Minutos" in the hopeful window (`7:00` remaining on Mara's watch). */
export function startAct3NineMinutes(world: World, options?: Act3NineMinutesOptions): Act3NineMinutesRuntimeState {
  const mem = options?.memoryOverride ?? getNarrativeMemory(options?.storage);
  const prevHundredBodies = world.runtime.act3NineMinutes?.hundredBodiesTriggered === true;
  const state = createInactiveState(isTeoPresentForNineMinutes(mem), isIlsaPresentForNineMinutes(mem));
  state.phase = 'hopeful';
  state.maraWatchedClock = true;
  state.hundredBodiesTriggered = prevHundredBodies;
  world.runtime.act3NineMinutes = state;
  return state;
}

function resolveOutcomeNote(choice: Act3NineMinutesWitnessChoice, teoPresent: boolean): string {
  if (choice === 'clear_room') return 'Sacas a la gente antes de que cambie el aliento. Solo tú y Mara oís el último tramo.';
  if (choice === 'sit_with_osvaldo') return 'Te sientas junto a la cama de Osvaldo hasta que su frase pierde el aliento.';
  return teoPresent
    ? 'La sala tarda en entenderlo. El primero es Teo: deja de contar chistes hasta el Acto 5.'
    : 'La sala entera tarda en entender que el aliento se ha detenido.';
}

/** Resolves `0:00` breath failure (`[R]` -> `[S]`): Rule 6 holds (Osvaldo cannot be saved). */
export function finalizeNineMinutesBreathFailure(
  world: World,
  options?: Act3NineMinutesOptions,
): Act3NineMinutesRuntimeState | null {
  const st = world.runtime.act3NineMinutes;
  if (!st || st.phase === 'inactive' || st.completed) return st;

  const choice: Act3NineMinutesWitnessChoice = st.witnessChoice ?? 'let_all_watch';
  Object.assign(st, {
    witnessChoice: choice, clockRemainingSec: 0, clockDisplay: '0:00',
    osvaldoBreath: 'S' as const, canSaveOsvaldo: false as const, osvaldoSaved: false as const,
    decisionWindowOpen: false, roomCleared: choice === 'clear_room',
    satWithOsvaldo: choice === 'sit_with_osvaldo', everyoneWatched: choice === 'let_all_watch',
    teoStayedAndWatched: st.teoPresent && choice === 'let_all_watch',
    activeFailureLines: ACT3_NINE_MINUTES_FAILURE_LINES,
    outcomeNote: resolveOutcomeNote(choice, st.teoPresent), phase: 'ended' as const, completed: true,
  });

  if (st.teoStayedAndWatched && !st.teoSilentFlagApplied && options?.persistToMemory !== false) {
    updateNarrativeMemory({ teoSilentUntilAct5: true }, options?.storage);
    st.teoSilentFlagApplied = true;
  }
  return st;
}

/** Advances Mara's clock directly to the 1:30 (`90s`) remaining witness-choice window. */
export function advanceAct3NineMinutesToDecisionWindow(world: World): Act3NineMinutesRuntimeState | null {
  const st = world.runtime.act3NineMinutes;
  if (!st || st.phase !== 'hopeful') return st;
  st.clockRemainingSec = NINE_MINUTES_DECISION_WINDOW_SEC;
  st.clockDisplay = formatNineMinutesClock(st.clockRemainingSec);
  st.phase = 'decision_window';
  st.decisionWindowOpen = true;
  return st;
}

/** Records who bears witnessing Osvaldo's final 90s; Osvaldo CANNOT be saved (Rule 6). */
export function chooseNineMinutesWitness(
  world: World,
  choice: Act3NineMinutesWitnessChoice,
  options?: Act3NineMinutesOptions & { readonly finalizeNow?: boolean },
): Act3NineMinutesRuntimeState | null {
  const st = world.runtime.act3NineMinutes;
  if (!st || st.phase === 'inactive' || st.completed) return st;
  if (st.phase === 'hopeful') advanceAct3NineMinutesToDecisionWindow(world);

  st.witnessChoice = choice;
  st.roomCleared = choice === 'clear_room';
  st.satWithOsvaldo = choice === 'sit_with_osvaldo';
  st.everyoneWatched = choice === 'let_all_watch';
  st.teoStayedAndWatched = st.teoPresent && choice === 'let_all_watch';
  st.canSaveOsvaldo = false;
  st.osvaldoSaved = false;
  return options?.finalizeNow ? finalizeNineMinutesBreathFailure(world, options) : st;
}

/** Deterministic per-tick countdown (`7:00` -> `1:30` -> `0:00`); silence defaults to `'let_all_watch'`. */
export function stepAct3NineMinutes(
  world: World,
  dt: number,
  options?: Act3NineMinutesOptions,
): Act3NineMinutesRuntimeState | null {
  const st = world.runtime.act3NineMinutes;
  if (!st || st.phase === 'inactive' || st.completed || dt <= 0) return st;

  st.clockRemainingSec = Math.max(0, st.clockRemainingSec - dt);
  st.clockDisplay = formatNineMinutesClock(st.clockRemainingSec);
  if (st.clockRemainingSec <= 0) return finalizeNineMinutesBreathFailure(world, options);
  if (st.clockRemainingSec <= NINE_MINUTES_DECISION_WINDOW_SEC && st.phase === 'hopeful') {
    st.phase = 'decision_window';
    st.decisionWindowOpen = true;
  }
  return st;
}

/** Triggers the Act 3 Hundred-Body Gesture room beat: Tres somatic `'fear'` beat as 100 bodies repeat the neck-pulse gesture. */
export function triggerHundredBodiesBeat(world: World, durationSec = 4.5): Act3HundredBodiesBeatResult {
  const existing = world.runtime.act3NineMinutes;
  const alreadyTriggered = existing?.hundredBodiesTriggered === true;
  if (existing) {
    existing.hundredBodiesTriggered = true;
  } else {
    const mem = getNarrativeMemory();
    const tracker = createInactiveState(isTeoPresentForNineMinutes(mem), isIlsaPresentForNineMinutes(mem));
    tracker.hundredBodiesTriggered = true;
    world.runtime.act3NineMinutes = tracker;
  }

  triggerSomaticFearBeat(world, 'hundred_bodies_gesture', durationSec);
  const sig = getSomaticFearSignals(world);
  return {
    triggered: true,
    alreadyTriggered,
    bodyCount: HUNDRED_BODIES_COUNT,
    gesture: 'neck_pulse',
    somaticBeatKind: 'hundred_bodies_gesture',
    somaticState: sig.state,
    idleHandTremor01: sig.idleHandTremor01,
    shortBreathActive: sig.shortBreathActive,
    twoTapOffbeatMs: sig.twoTapOffbeatMs,
    description: 'Cien cuerpos alzan la mano al pulso del cuello a la vez. Es exactamente tu gesto al despertar.',
  };
}
