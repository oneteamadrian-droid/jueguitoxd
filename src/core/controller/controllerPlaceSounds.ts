/**
 * Spatial place sounds for Amarra and WorldRegion rooms.
 * Pure presentation step: reads world/hub/room-life state, emits quiet panned SFX, never mutates simulation.
 * Zero per-frame allocations, zero Math.random, zero Date, works headless without an AudioContext.
 */
import type { World } from '../World';
import { CITY_HUB_DIMS, CITY_HUB_STATION_MAP, getCityHubState } from '../hub/cityHubState';
import { isVisitorAbroad } from '../hub/hubVisitor';
import { SeededRng } from '../../engine/SeededRng';
import type { PlaceSound } from '../../engine/audio/sfxPlaces';
import { getFurnaceFate } from '../../systems/furnace';
import { getActiveWorldRegion } from '../../systems/worldRegionRuntime';
import {
  didDripLand,
  didDustFall,
  planRoomLife,
  stepRoomLife,
  type RoomLife,
} from '../../renderer/layers/roomLifeLayer';
import { isBlockingSceneActive } from './controllerScenes';

export interface PlaceAudioTarget {
  playPlace?(sound: PlaceSound, worldX: number, gain?: number, seed?: number): void;
}

export type PlaceEmitterGate = 'always' | 'forge' | 'rain' | 'kids';

export interface PlaceEmitter {
  readonly sound: PlaceSound;
  readonly x: number;
  readonly y: number;
  readonly everySec: readonly [min: number, max: number];
  readonly reach: number;
  readonly gate?: PlaceEmitterGate;
}

export const PLACE_FULL_VOLUME_PX = 90;
export const PLACE_MOTH_NEAR_PX = 120;

const MOTH_EVERY_SEC: readonly [number, number] = [3.0, 6.2];
const ROOM_REACH = {
  rat: 420,
  crow: 540,
  drip: 440,
  dust: 540,
  moth: 160,
} as const;

const FORGE = CITY_HUB_STATION_MAP.blacksmith_forge;
const CONTRACTS = CITY_HUB_STATION_MAP.contract_board;
const CHARTS = CITY_HUB_STATION_MAP.cartographer_table;

/** Stationary sound emitters across Amarra (anchors aligned with cityHubState & amarraPropsLayer). */
export const AMARRA_PLACE_EMITTERS: readonly PlaceEmitter[] = [
  { sound: 'hammer', x: FORGE.x, y: FORGE.y, everySec: [7, 13], reach: 480, gate: 'forge' },
  { sound: 'bellows', x: FORGE.x, y: FORGE.y, everySec: [12, 21], reach: 380, gate: 'forge' },
  { sound: 'kids', x: 660, y: 585, everySec: [10, 18], reach: 440, gate: 'kids' },
  { sound: 'radio_murmur', x: 566, y: 432, everySec: [8, 16], reach: 400 },
  { sound: 'paper', x: CONTRACTS.x, y: CONTRACTS.y, everySec: [13, 23], reach: 340 },
  { sound: 'paper', x: CHARTS.x, y: CHARTS.y, everySec: [14, 24], reach: 340 },
  { sound: 'cough', x: 1170, y: 228, everySec: [15, 27], reach: 380 },
  { sound: 'broom', x: 1126, y: 196, everySec: [12, 22], reach: 360 },
  // Four plaza masts (`CITY_HUB_OBSTACLES` centres).
  { sound: 'rigging', x: 482, y: 282, everySec: [18, 34], reach: 420 },
  { sound: 'rigging', x: 838, y: 282, everySec: [19, 35], reach: 420 },
  { sound: 'rigging', x: 482, y: 542, everySec: [20, 36], reach: 420 },
  { sound: 'rigging', x: 838, y: 542, everySec: [21, 37], reach: 420 },
  // North hull wall groan, rare.
  { sound: 'hull', x: CITY_HUB_DIMS.width * 0.5, y: CITY_HUB_DIMS.wallThickness, everySec: [40, 70], reach: 620 },
  // Rain on riveted hull plates (tier 0 afternoon rain only).
  { sound: 'rain_on_hull', x: 320, y: 200, everySec: [7, 14], reach: 540, gate: 'rain' },
  { sound: 'rain_on_hull', x: 1000, y: 200, everySec: [8, 15], reach: 540, gate: 'rain' },
];

interface PlaceSoundState {
  readonly rng: SeededRng;
  readonly emitterTimers: Float64Array;
  clock: number;
  recent0: number;
  recent1: number;
  seedSeq: number;
  sectorId: string;
  layoutKey: string | undefined;
  roomLife: RoomLife | null;
  crowCalledForRoom: boolean;
  mothTimer: number;
}

const stateByWorld = new WeakMap<World, PlaceSoundState>();

/** Full volume under 90 px, smooth falloff to 0 at `reachPx`. */
export function placeDistanceGain(distPx: number, reachPx: number): number {
  if (!Number.isFinite(distPx) || distPx <= PLACE_FULL_VOLUME_PX) return 1;
  if (distPx >= reachPx || reachPx <= PLACE_FULL_VOLUME_PX) return 0;
  const inv = (reachPx - distPx) / (reachPx - PLACE_FULL_VOLUME_PX);
  return inv * inv;
}

function getOrCreateState(world: World): PlaceSoundState {
  let st = stateByWorld.get(world);
  if (st) return st;
  const rng = new SeededRng(`${world.seed || 'amarra'}:place-sounds`);
  const timers = new Float64Array(AMARRA_PLACE_EMITTERS.length);
  for (let i = 0; i < AMARRA_PLACE_EMITTERS.length; i++) {
    const [min, max] = AMARRA_PLACE_EMITTERS[i].everySec;
    const startMin = AMARRA_PLACE_EMITTERS[i].sound === 'hull' ? min : min * 0.35;
    timers[i] = startMin + rng.next() * (max - startMin);
  }
  st = {
    rng,
    emitterTimers: timers,
    clock: 0,
    recent0: -10,
    recent1: -10,
    seedSeq: 1,
    sectorId: '',
    layoutKey: undefined,
    roomLife: null,
    crowCalledForRoom: false,
    mothTimer: 1.5,
  };
  stateByWorld.set(world, st);
  return st;
}

/** Enforces a strict rolling limit of at most two place sounds in any 1-second window. */
function tryPlayPlace(
  audio: PlaceAudioTarget,
  st: PlaceSoundState,
  sound: PlaceSound,
  worldX: number,
  gain: number,
): boolean {
  if (gain <= 0) return false;
  if (st.clock - st.recent0 < 1) return false;
  st.recent0 = st.recent1;
  st.recent1 = st.clock;
  const seed = st.seedSeq++;
  audio.playPlace?.(sound, worldX, gain, seed);
  return true;
}

function stepHubPlaceSounds(world: World, audio: PlaceAudioTarget, dt: number, st: PlaceSoundState): void {
  const hub = getCityHubState(world);
  if (!hub || world.players.length === 0) return;
  const me = world.getLocalPlayer();
  const visitorAbroad = isVisitorAbroad(hub.visitor);
  const furnaceDoused = getFurnaceFate() === 'doused';
  const raining = hub.evolutionTier === 0;
  let kidsActive = false;
  for (let i = 0; i < hub.livingStations.length; i++) {
    if (hub.livingStations[i].id === 'square_kids') {
      kidsActive = true;
      break;
    }
  }

  for (let i = 0; i < AMARRA_PLACE_EMITTERS.length; i++) {
    const em = AMARRA_PLACE_EMITTERS[i];
    st.emitterTimers[i] -= dt;
    if (st.emitterTimers[i] > 0) continue;
    st.emitterTimers[i] = em.everySec[0] + st.rng.next() * (em.everySec[1] - em.everySec[0]);

    if (visitorAbroad && em.sound !== 'hull' && em.sound !== 'rigging') continue;
    if (em.gate === 'forge' && furnaceDoused) continue;
    if (em.gate === 'rain' && !raining) continue;
    if (em.gate === 'kids' && !kidsActive) continue;

    const gain = placeDistanceGain(Math.hypot(me.x - em.x, me.y - em.y), em.reach);
    if (gain <= 0) continue;
    tryPlayPlace(audio, st, em.sound, em.x, gain);
  }
}

function stepRoomPlaceSounds(
  world: World,
  audio: PlaceAudioTarget,
  dt: number,
  prevClock: number,
  nextClock: number,
  st: PlaceSoundState,
): void {
  const active = getActiveWorldRegion(world);
  if (!active || world.players.length === 0) return;
  const { sector } = active;

  if (st.roomLife === null || st.sectorId !== sector.id || st.layoutKey !== sector.layoutKey) {
    st.sectorId = sector.id;
    st.layoutKey = sector.layoutKey;
    st.roomLife = planRoomLife(sector);
    st.crowCalledForRoom = false;
    st.mothTimer = 1.4 + st.rng.next() * 2.2;
  }

  const life = st.roomLife;
  const animals = life.animals;
  let calmMask = 0;
  for (let i = 0; i < animals.length && i < 31; i++) {
    if (animals[i].fled < 0) calmMask |= 1 << i;
  }
  stepRoomLife(life, world, sector, Math.min(0.05, dt));
  const me = world.getLocalPlayer();

  // Animals: rats scuttling, crows lifting off (wings + at most one call).
  let crowDist = Infinity;
  let crowX = 0;
  for (let i = 0; i < animals.length && i < 31; i++) {
    if ((calmMask & (1 << i)) === 0) continue;
    const a = animals[i];
    if (a.fled < 0) continue;
    const dist = Math.hypot(me.x - a.x, me.y - a.y);
    if (a.kind === 'rat') {
      const gain = placeDistanceGain(dist, ROOM_REACH.rat);
      if (gain > 0) tryPlayPlace(audio, st, 'rat', a.x, gain);
    } else if (dist < crowDist) {
      crowDist = dist;
      crowX = a.x;
    }
  }
  if (crowDist < Infinity) {
    const gain = placeDistanceGain(crowDist, ROOM_REACH.crow);
    if (gain > 0) {
      tryPlayPlace(audio, st, 'crow_wings', crowX, gain);
      if (!st.crowCalledForRoom && tryPlayPlace(audio, st, 'crow_call', crowX, gain)) {
        st.crowCalledForRoom = true;
      }
    }
  }

  // Water drops landing in wet rooms.
  const drips = life.drips;
  let dripDist = Infinity;
  let dripX = 0;
  for (let i = 0; i < drips.length; i++) {
    if (!didDripLand(prevClock, nextClock, i)) continue;
    const d = drips[i];
    const dist = Math.hypot(me.x - d.x, me.y - d.y);
    if (dist < dripDist) {
      dripDist = dist;
      dripX = d.x;
    }
  }
  if (dripDist < Infinity) {
    const gain = placeDistanceGain(dripDist, ROOM_REACH.drip);
    if (gain > 0) tryPlayPlace(audio, st, 'drip', dripX, gain);
  }

  // Distant shell shaking dust loose from indoor ceilings.
  const dust = life.dust;
  if (dust.length > 0 && didDustFall(prevClock, nextClock)) {
    let dustDist = Infinity;
    let dustX = 0;
    for (let i = 0; i < dust.length; i++) {
      const d = dust[i];
      const dist = Math.hypot(me.x - d.x, me.y - d.y);
      if (dist < dustDist) {
        dustDist = dist;
        dustX = d.x;
      }
    }
    const gain = placeDistanceGain(dustDist, ROOM_REACH.dust);
    if (gain > 0) tryPlayPlace(audio, st, 'dust', dustX, gain);
  }

  // Moths ticking against glass of a nearby lamp (under 120 px).
  const lights = sector.lights;
  let lightDist = PLACE_MOTH_NEAR_PX;
  let lightX = 0;
  for (let i = 0; i < lights.length; i++) {
    const l = lights[i];
    const dist = Math.hypot(me.x - l.x, me.y - l.y);
    if (dist < lightDist) {
      lightDist = dist;
      lightX = l.x;
    }
  }
  if (lightDist < PLACE_MOTH_NEAR_PX) {
    st.mothTimer -= dt;
    if (st.mothTimer <= 0) {
      st.mothTimer = MOTH_EVERY_SEC[0] + st.rng.next() * (MOTH_EVERY_SEC[1] - MOTH_EVERY_SEC[0]);
      const gain = placeDistanceGain(lightDist, ROOM_REACH.moth);
      if (gain > 0) tryPlayPlace(audio, st, 'moth', lightX, gain);
    }
  } else if (st.mothTimer < 0.7) {
    st.mothTimer = 0.7;
  }
}

/** Per-frame presentation driver for Amarra emitters and room-life sounds. */
export function stepPlaceSounds(
  world: World,
  audio: PlaceAudioTarget,
  realDt: number,
  inHub: boolean,
  playing: boolean,
): void {
  if (!Number.isFinite(realDt) || realDt <= 0) return;
  const st = getOrCreateState(world);
  // Keep clock in lockstep with the renderer's visual pulseClock so drips and dust agree with the picture.
  const prevClock = st.clock;
  st.clock += realDt;
  if (isBlockingSceneActive(world)) return;
  if (inHub) {
    st.roomLife = null;
    st.sectorId = '';
    st.layoutKey = undefined;
    stepHubPlaceSounds(world, audio, realDt, st);
    return;
  }
  if (playing) {
    stepRoomPlaceSounds(world, audio, realDt, prevClock, st.clock, st);
  }
}

/** The air of Amarra by acts finished, the same hours that `amarraSky.ts` paints: rain, soot, fog, ash and dawn. */
const HUB_AIR = [
  { weatherKind: 'humid_drizzle', weatherDensity: 0.8 },
  { weatherKind: 'foundry_embers', weatherDensity: 0.5 },
  { weatherKind: 'bastion_dust', weatherDensity: 0.1 },
  { weatherKind: 'obsidian_ash', weatherDensity: 0.35 },
  { weatherKind: 'bastion_dust', weatherDensity: 0.1 },
] as const;

export function hubAir(actsDone: number): (typeof HUB_AIR)[number] {
  return HUB_AIR[Math.max(0, Math.min(HUB_AIR.length - 1, Math.floor(actsDone) || 0))];
}
