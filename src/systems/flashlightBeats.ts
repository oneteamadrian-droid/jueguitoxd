/**
 * Runs the written failures of the flashlight. Presentation of the local machine only: it never touches the simulation,
 * so it does not travel in co-op nor in saves. A fight that starts in the dark brings the light back at once.
 */
import type { World } from '../core/World';
import { FLASHLIGHT_BEATS, FLASHLIGHT_RETURN_SEC, FLASHLIGHT_WARNING_SEC, type FlashlightBeat } from '../data/flashlightBeats';
import { isInterludeRegionId } from '../core/worldRegion/interludeRegions';
import { hasRegionMark } from '../core/worldRegion/regionMarks';
import { getDescentLampPower } from './descentState';
import { POZO_DARK_MARK } from './interludeRules';
import { getStageNow } from '../core/narrative/sceneDirector';
import { getStageDark } from '../core/narrative/stagedScenes';
import { getReduceMotionPreference } from './atmosphereAndCamera';

export interface FlashlightAudioTarget {
  playLampsDie?(): void;
  playLampsReturn?(): void;
  playAmmoDryClick?(): void;
  playStalkStep?(worldX: number): void;
  playCorpseKnock?(worldX: number): void;
  playMareaBreath?(worldX: number, note: 0 | 1, voice: number, mode: 'unison' | 'broken', isMudo?: boolean): void;
}

interface FlashlightState {
  outing: string;
  readonly done: Set<string>;
  sectorId: string;
  beat: FlashlightBeat | null;
  quietSec: number;
  /** Seconds since the warning, or -1. */
  clock: number;
  heard: number;
  power: number;
}

const states = new WeakMap<World, FlashlightState>();
const HEARD_EVERY_SEC = 0.85;

/** 0 is dark, 1 is the usual light. A scene in the room takes the part it says. */
export function getFlashlightPower(world: World): number {
  return (states.get(world)?.power ?? 1) * (1 - getStageDark(world));
}

/** Light at a moment of the failure: two dips as a warning, dark, and back. Reduced motion only fades. */
export function flashlightPowerAt(beat: FlashlightBeat, clock: number, reducedMotion: boolean): number {
  if (clock < 0) return 1;
  if (clock < FLASHLIGHT_WARNING_SEC) {
    const t = clock / FLASHLIGHT_WARNING_SEC;
    if (reducedMotion) return 1 - t;
    const dip = Math.max(0, 1 - Math.abs(t - 0.28) / 0.1, 1 - Math.abs(t - 0.66) / 0.13);
    return t > 0.94 ? 0 : 1 - dip * 0.72;
  }
  const back = clock - FLASHLIGHT_WARNING_SEC - beat.darkSec;
  return back < 0 ? 0 : Math.min(1, back / FLASHLIGHT_RETURN_SEC);
}

export function stepFlashlight(world: World, audio: FlashlightAudioTarget, dt: number, isPlaying: boolean): void {
  const region = world.runtime.worldRegion;
  if (!region) {
    states.delete(world);
    return;
  }
  if (!isPlaying || dt <= 0) return;
  const outing = `${region.regionId}:${region.layoutSeed ?? world.seed}`;
  let st = states.get(world);
  if (!st || st.outing !== outing) {
    st = { outing, done: new Set(), sectorId: '', beat: null, quietSec: 0, clock: -1, heard: 0, power: 1 };
    states.set(world, st);
  }
  if (st.sectorId !== region.activeSectorId) {
    st.sectorId = region.activeSectorId;
    st.beat = st.done.has(st.sectorId) ? null : FLASHLIGHT_BEATS.find((b) => b.sectorId === region.activeSectorId) ?? null;
    st.quietSec = 0;
    st.clock = -1;
  }
  if (hasRegionMark(region, POZO_DARK_MARK)) {
    st.power = Math.max(0, st.power - dt / FLASHLIGHT_WARNING_SEC);
    return;
  }
  const { beat } = st;
  if (!beat) {
    st.power = getDescentLampPower(world, getReduceMotionPreference());
    return;
  }
  const me = world.getLocalPlayer();
  // A scene has its own dark, and nobody walks up behind it.
  const quiet = me.hp > 0 && !getStageNow(world) && !region.activeEncounterZoneId && !world.enemies.some((e) => !e.dying) && (region.clearedZoneIds.length > 0 || isInterludeRegionId(region.regionId));
  if (st.clock < 0) {
    st.quietSec = quiet ? st.quietSec + dt : 0;
    if (st.quietSec < beat.afterSec) return;
    st.clock = 0;
    st.heard = 0;
    st.done.add(beat.sectorId);
    audio.playAmmoDryClick?.();
  }
  const before = st.clock;
  st.clock += dt;
  const end = FLASHLIGHT_WARNING_SEC + beat.darkSec;
  if (!quiet && st.clock < end) st.clock = end;
  if (before < FLASHLIGHT_WARNING_SEC && st.clock >= FLASHLIGHT_WARNING_SEC && st.clock < end) audio.playLampsDie?.();
  if (before < end && st.clock >= end) audio.playLampsReturn?.();
  const dark = st.clock - FLASHLIGHT_WARNING_SEC;
  if (dark > (st.heard + 0.7) * HEARD_EVERY_SEC && dark < beat.darkSec - 0.4) {
    st.heard += 1;
    // Each one a little closer.
    const from = me.x + (me.x > world.room.width / 2 ? -1 : 1) * Math.max(40, 420 - st.heard * 110);
    if (beat.heard === 'steps') audio.playStalkStep?.(from);
    else if (beat.heard === 'knock') audio.playCorpseKnock?.(from);
    else audio.playMareaBreath?.(from, st.heard % 2 === 0 ? 1 : 0, 0, 'broken', true);
  }
  st.power = flashlightPowerAt(beat, st.clock, getReduceMotionPreference());
  if (st.clock >= end + FLASHLIGHT_RETURN_SEC) st.beat = null;
}
