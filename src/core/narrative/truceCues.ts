/**
 * Sound of the truce of Stage 1-1: the Tide breathing as one, the dry drums of the minute on the grid of that breath and
 * the theme of Yhara. It only reads the world, and it keeps its own clock with real time, because the clock of the
 * simulation stutters with every hitstop. What sounds is in `data/truceScore.ts`; how, in `engine/audio/sfxTruce.ts`.
 */
import type { World } from '../World';
import { TRUCE_SCORE as SCORE, type TruceDrum } from '../../data/truceScore';
import { isSceneSilent } from '../../systems/reyesState';
import { activeTruce, distance, isTruceHeld, TRUCE_EPSILON, type TruceRunState } from '../../systems/truceState';

export interface TruceAudioTarget {
  playSahriBreath(worldX: number, note: 0 | 1, voice: number): void;
  playTruceDrum(kind: TruceDrum): void;
  playYharaNote(hz: number, sec: number, volume: number): void;
}

interface TruceScoreRuntime {
  /** The scene it belongs to: a loaded run brings another one. */
  readonly truce: TruceRunState;
  /** Seconds since the first breath. Null until it comes. */
  clock: number | null;
  /** Last step played, and the breath it was in. */
  step: number;
  breath: number;
  isBreathScored: boolean;
  scoredBreaths: number;
  /** Next note of the goodbye. Null until she is seen leaving. */
  farewellNote: number | null;
}

const runtimeByWorld = new WeakMap<World, TruceScoreRuntime>();

const STROKES: Readonly<Record<string, TruceDrum | undefined>> = { L: 'low', s: 'stick' };

/** The minute and the way out have music of their own, once the silence of Reyes is over. */
export function isTruceScored(world: World): boolean {
  const phase = activeTruce(world)?.phase;
  return (phase === 'together' || phase === 'aftermath') && !isSceneSilent(world);
}

/** Who is heard breathing: Yhara first, then the held soldiers nearest to the player. Neither Teru nor Ithe. */
export function listTruceBreathers(world: World): { readonly x: number }[] {
  const t = activeTruce(world);
  if (t?.phase !== 'ceasefire' && t?.phase !== 'embrace' && t?.phase !== 'together') return [];
  const me = world.getLocalPlayer();
  const soldiers = world.enemies
    .filter((e) => isTruceHeld(e) && e.faction === 'marea' && e.id !== t.teruEnemyId && e.id !== t.itheEnemyId)
    .sort((a, b) => distance(a, me) - distance(b, me) || a.id - b.id);
  const { yhara } = world.runtime;
  return (yhara && yhara.phase !== 'leaving' ? [yhara, ...soldiers] : soldiers).slice(0, SCORE.maxVoices);
}

/** Moves the clock. Returns the step it has just entered, or null when there is nothing new to play. */
function enterStep(rt: TruceScoreRuntime, dt: number): number | null {
  const { truce } = rt;
  if (rt.clock !== null) rt.clock += dt;
  else if (truce.phase === 'ceasefire' && truce.clock < SCORE.breathFromSec - TRUCE_EPSILON) return null;
  else rt.clock = 0;
  const step = Math.floor((rt.clock + TRUCE_EPSILON) / SCORE.stepSec);
  if (step === rt.step) return null;
  rt.step = step;
  return step;
}

function playStep(world: World, audio: TruceAudioTarget, rt: TruceScoreRuntime, step: number): void {
  const isScored = rt.truce.phase === 'together' && isTruceScored(world);
  const beat = step % SCORE.stepsPerBreath;
  const breath = Math.floor(step / SCORE.stepsPerBreath);
  if (breath !== rt.breath) {
    rt.breath = breath;
    rt.isBreathScored = isScored;
    if (isScored) rt.scoredBreaths += 1;
  }

  // Breathing is not music: it is heard in the silence too.
  const note = SCORE.breathSteps.indexOf(beat);
  if (note === 0 || note === 1) {
    listTruceBreathers(world).forEach((who, voice) => audio.playSahriBreath(who.x, note, voice));
  }
  if (!isScored) return;

  const waves = Math.max(0, Math.min(SCORE.drums.length - 1, rt.truce.nextWave));
  const stroke = STROKES[SCORE.drums[waves][beat]];
  if (stroke) audio.playTruceDrum(stroke);

  if (!rt.isBreathScored || rt.scoredBreaths % SCORE.themeEvery !== SCORE.themeOffset) return;
  if (world.runtime.yhara?.phase !== 'beside') return;
  for (const { step: at, hz, sec } of SCORE.theme) if (at === beat) audio.playYharaNote(hz, sec, SCORE.themeVolume);
}

function playFarewell(world: World, audio: TruceAudioTarget, rt: TruceScoreRuntime): void {
  const { yhara } = world.runtime;
  const { outcome } = rt.truce;
  if (yhara?.phase !== 'leaving' || yhara.manner !== 'farewell') return;
  if (outcome !== 'teru_shot' && outcome !== 'watched') return;
  // A loaded run may find her halfway: what she has already hummed is not repeated.
  rt.farewellNote ??= SCORE.theme.filter((n) => n.farewellAtSec < yhara.clock - TRUCE_EPSILON).length;
  const isScored = isTruceScored(world);
  while (rt.farewellNote < SCORE.farewellNotes[outcome]) {
    const { hz, farewellAtSec, farewellSec } = SCORE.theme[rt.farewellNote];
    if (yhara.clock < farewellAtSec - TRUCE_EPSILON) return;
    rt.farewellNote += 1;
    if (isScored) audio.playYharaNote(hz, farewellSec, SCORE.farewellVolume);
  }
}

/** Once per frame, with real time. */
export function syncTruceAudioFrame(world: World, audio: TruceAudioTarget, dt: number, isPlaying: boolean): void {
  if (!isPlaying || world.allPlayersDown()) return;
  const t = activeTruce(world);
  if (!t || t.phase === 'reserved' || t.phase === 'war' || t.phase === 'beating' || t.phase === 'done') {
    runtimeByWorld.delete(world);
    return;
  }
  let rt = runtimeByWorld.get(world);
  if (rt?.truce !== t) {
    rt = { truce: t, clock: null, step: -1, breath: -1, isBreathScored: false, scoredBreaths: 0, farewellNote: null };
    runtimeByWorld.set(world, rt);
  }
  if (t.phase === 'aftermath') {
    playFarewell(world, audio, rt);
    return;
  }
  const step = enterStep(rt, dt);
  if (step !== null) playStep(world, audio, rt, step);
}
