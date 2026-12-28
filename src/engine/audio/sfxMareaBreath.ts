/**
 * Unison combat breathing for living Marea squads (`docs/design/HISTORIA.md`, "Una escuadra sahri respira al unísono").
 * Reuses the sahri long double-inhale synthesis from `sfxTruce.ts` (zero duplicated DSP).
 *
 * - While >= 2 active living Marea fight with unisonActive, plays a subtle spatialized unison cycle every 3.6s.
 * - When unison breaks, staggers individual Orillero breaths unevenly (±0.4s deterministic jitter) at lower volume.
 * - Mudo holds its breath (cuts breath cleanly for 0.35s) before lunging.
 * - Muted during Truce, Boss fights, Scene playback, Stalk hunts, and Duel waiting. Headless no-op safe.
 */
import type { EnemyEntity } from '../../core/types';
import type { World } from '../../core/World';
import { isDuelWaiting } from '../../systems/duelState';
import { isEnemySurrendered, isMareaUnisonActive } from '../../systems/mareaMorale';
import { isSceneSilent } from '../../systems/reyesState';
import { isStalkHunt } from '../../systems/stalkState';
import { activeTruce, isTruceHeld } from '../../systems/truceState';
import type { AudioBusContext } from './audioUtils';
import { playSahriBreathSfx } from './sfxTruce';

export type MareaBreathMode = 'unison' | 'broken';

export const MAREA_BREATH_RULES = {
  unisonCycleSec: 3.6,
  exhaleOffsetSec: 1.2,
  unisonGainScale: 0.56,
  brokenGainScale: 0.32,
  brokenJitterMaxSec: 0.4,
  mudoSilenceSec: 0.35,
  minUnisonBreathers: 2,
  maxVoices: 3,
} as const;

export interface MareaBreathAudioTarget {
  playMareaBreath(worldX: number, note: 0 | 1, voice: number, mode: MareaBreathMode, isMudo?: boolean): void;
  cutMudoBreath(): void;
}

/** Plays one combat sahri breath note via the shared `sfxTruce` synthesis (click-free, voice-registered, headless-safe). */
export function playMareaCombatBreathSfx(
  bus: AudioBusContext,
  note: 0 | 1,
  voice: number,
  pan: number,
  mode: MareaBreathMode,
): void {
  const scale = mode === 'unison' ? MAREA_BREATH_RULES.unisonGainScale : MAREA_BREATH_RULES.brokenGainScale;
  playSahriBreathSfx(bus, note, voice, pan, scale);
}

/** Deterministic uneven stagger offset in `[-0.4, +0.4]` seconds for broken-unison Orillero breathing. */
export function deterministicBreathJitter(enemyId: number, cycleIndex: number): number {
  let x = (Math.imul(enemyId | 0, 374761393) ^ Math.imul(cycleIndex | 0, 668265263)) >>> 0;
  x = Math.imul(x ^ (x >>> 13), 1274126177) >>> 0;
  x = (x ^ (x >>> 16)) >>> 0;
  const u = (x % 10001) / 10000;
  return (u * 2 - 1) * MAREA_BREATH_RULES.brokenJitterMaxSec;
}

interface BreathSlotState {
  cycle: number;
  note0Played: boolean;
  note1Played: boolean;
  clock: number;
  targetOffset: number;
}

interface MareaBreathRuntime {
  roomNumber: number;
  unisonClock: number;
  unisonNote0Played: boolean;
  unisonNote1Played: boolean;
  brokenByEnemyId: Map<number, BreathSlotState>;
  mudoSilentPrev: boolean;
}

const runtimeByWorld = new WeakMap<World, MareaBreathRuntime>();

function isBreathMutedByContext(world: World): boolean {
  if (world.allPlayersDown()) return true;
  if (world.room.isBossRoom || world.getLivingBoss() !== null) return true;
  if (isSceneSilent(world)) return true;
  if (isStalkHunt(world) || isDuelWaiting(world)) return true;
  const truce = activeTruce(world);
  if (truce && truce.phase !== 'reserved' && truce.phase !== 'done') return true;
  return false;
}

function listActiveMareaBreathers(world: World): EnemyEntity[] {
  const me = world.getLocalPlayer();
  return world.enemies
    .filter((e) => !e.dying && e.hp > 0 && e.faction === 'marea' && e.mareaRank !== undefined && !isTruceHeld(e) && !isEnemySurrendered(e))
    .sort((a, b) => Math.hypot(a.x - me.x, a.y - me.y) - Math.hypot(b.x - me.x, b.y - me.y) || a.id - b.id);
}

function createRuntime(roomNumber: number): MareaBreathRuntime {
  return {
    roomNumber,
    unisonClock: 0,
    unisonNote0Played: false,
    unisonNote1Played: false,
    brokenByEnemyId: new Map(),
    mudoSilentPrev: false,
  };
}

/** Clears cached breath scheduler state for a world (useful in deterministic tests). */
export function resetMareaBreathScheduler(world: World): void {
  runtimeByWorld.delete(world);
}

/** Advances the combat Marea breathing cue clock once per frame (solo, host, and co-op guest). */
export function syncMareaBreathAudioFrame(
  world: World,
  audio: MareaBreathAudioTarget,
  dt: number,
  isPlaying: boolean,
): void {
  if (!isPlaying || dt <= 0 || isBreathMutedByContext(world)) {
    runtimeByWorld.delete(world);
    return;
  }

  const breathers = listActiveMareaBreathers(world);
  if (breathers.length === 0) {
    runtimeByWorld.delete(world);
    return;
  }

  let rt = runtimeByWorld.get(world);
  if (!rt || rt.roomNumber !== world.room.roomNumber) {
    rt = createRuntime(world.room.roomNumber);
    runtimeByWorld.set(world, rt);
  }

  // Mudo pre-lunge 0.35s breath cut: drop Mudo's breath cleanly on silence onset.
  const anyMudoSilent = breathers.some((e) => e.mareaRank === 'mudo' && (e.mareaMorale?.mudoSilenceTimer ?? 0) > 0);
  if (anyMudoSilent && !rt.mudoSilentPrev) {
    audio.cutMudoBreath();
  }
  rt.mudoSilentPrev = anyMudoSilent;

  const unison = isMareaUnisonActive(world);
  if (unison) {
    rt.brokenByEnemyId.clear();
    if (breathers.length < MAREA_BREATH_RULES.minUnisonBreathers) return;

    const audible = breathers
      .filter((e) => !(e.mareaRank === 'mudo' && (e.mareaMorale?.mudoSilenceTimer ?? 0) > 0))
      .slice(0, MAREA_BREATH_RULES.maxVoices);

    if (!rt.unisonNote0Played) {
      rt.unisonNote0Played = true;
      audible.forEach((e, idx) => audio.playMareaBreath(e.x, 0, idx, 'unison', e.mareaRank === 'mudo'));
    }
    rt.unisonClock += dt;
    if (!rt.unisonNote1Played && rt.unisonClock >= MAREA_BREATH_RULES.exhaleOffsetSec) {
      rt.unisonNote1Played = true;
      audible.forEach((e, idx) => audio.playMareaBreath(e.x, 1, idx, 'unison', e.mareaRank === 'mudo'));
    }
    if (rt.unisonClock >= MAREA_BREATH_RULES.unisonCycleSec) {
      rt.unisonClock -= MAREA_BREATH_RULES.unisonCycleSec;
      rt.unisonNote0Played = false;
      rt.unisonNote1Played = false;
    }
    return;
  }

  // Broken unison: stagger individual Orillero breaths unevenly (±0.4s deterministic jitter) at lower volume.
  const activeIds = new Set<number>();
  const brokenOrilleros = breathers
    .filter((e) => e.mareaRank === 'orillero')
    .slice(0, MAREA_BREATH_RULES.maxVoices);

  for (let i = 0; i < brokenOrilleros.length; i++) {
    const e = brokenOrilleros[i];
    activeIds.add(e.id);
    let slot = rt.brokenByEnemyId.get(e.id);
    if (!slot) {
      const jitter = deterministicBreathJitter(e.id, 0);
      slot = {
        cycle: 0,
        note0Played: false,
        note1Played: false,
        clock: 0,
        targetOffset: Math.max(0, MAREA_BREATH_RULES.brokenJitterMaxSec + jitter),
      };
      rt.brokenByEnemyId.set(e.id, slot);
    }
    slot.clock += dt;
    if (!slot.note0Played && slot.clock >= slot.targetOffset) {
      slot.note0Played = true;
      audio.playMareaBreath(e.x, 0, i, 'broken', false);
    }
    if (!slot.note1Played && slot.clock >= slot.targetOffset + MAREA_BREATH_RULES.exhaleOffsetSec) {
      slot.note1Played = true;
      audio.playMareaBreath(e.x, 1, i, 'broken', false);
    }
    const nextPeriod = MAREA_BREATH_RULES.unisonCycleSec + deterministicBreathJitter(e.id, slot.cycle + 1);
    if (slot.clock >= Math.max(2.2, nextPeriod)) {
      slot.cycle += 1;
      slot.clock = 0;
      slot.note0Played = false;
      slot.note1Played = false;
      slot.targetOffset = Math.max(0, MAREA_BREATH_RULES.brokenJitterMaxSec + deterministicBreathJitter(e.id, slot.cycle));
    }
  }
  for (const id of rt.brokenByEnemyId.keys()) {
    if (!activeIds.has(id)) rt.brokenByEnemyId.delete(id);
  }
}
