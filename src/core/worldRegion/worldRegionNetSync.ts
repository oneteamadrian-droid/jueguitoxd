/**
 * Compact co-op snapshot serialization, wire codec, and client-side rehydration for WorldRegionIR.
 * Synchronizes active sector, broken/cracked covers, cleared encounter zones,
 * unlocked shortcuts, used interactables, and SectorGate co-op countdown timers.
 * Pure headless TypeScript (zero DOM, zero Math.random).
 */
import type { World } from '../World';
import { getWorldRegionById } from './ldtkLoader';
import {
  COOP_SECTOR_GATE_COUNTDOWN_SEC,
  type NetWorldRegionSnapshot,
  type WorldRegionRuntimeState,
} from './worldRegionTypes';
import { activateRegionLayout } from '../../systems/regionVariation';
import { packBrine, unpackBrine } from '../../systems/brineFlight';
import { isNetEnding, packEnding, unpackEnding, type NetEnding } from '../../systems/endings/endingState';
import { packDescent, unpackDescent } from '../../systems/descentState';
import { buildSectorRoomLayout } from '../../systems/worldRegionRuntime';

export interface CompactWireWorldRegion {
  r: string;
  ls?: string;
  s: string;
  bc?: number[];
  cc?: number[];
  cz?: string[];
  us?: string[];
  ui?: string[];
  gi?: string;
  gc?: number;
  gs?: number[];
  wg?: [number, number];
  mk?: string[];
  br?: NonNullable<NetWorldRegionSnapshot['brine']>;
  en?: NetEnding;
  ds?: number[];
}

const r2 = (n: number): number => Math.round(n * 100) / 100;

export function buildNetWorldRegionSnapshot(world: World): NetWorldRegionSnapshot | undefined {
  const st = world.runtime.worldRegion;
  if (!st) return undefined;
  const broken = st.brokenCoverBySector[st.activeSectorId] ?? [];
  const cracked = st.crackedCoverBySector[st.activeSectorId] ?? [];
  const gt = st.gateTransition;
  const wagon = st.wagonBySector?.[st.activeSectorId];
  return {
    regionId: st.regionId,
    ...(st.layoutSeed ? { layoutSeed: st.layoutSeed } : {}),
    sectorId: st.activeSectorId,
    brokenCovers: [...broken],
    crackedCovers: [...cracked],
    clearedZoneIds: [...st.clearedZoneIds],
    unlockedShortcuts: [...st.unlockedShortcuts],
    usedInteractableIds: [...st.usedInteractableIds],
    ...(gt
      ? {
          gateId: gt.gateId,
          gateCountdownSec: r2(gt.countdownSec),
          gateInsideSlots: [...gt.insideSlots],
        }
      : {}),
    ...(wagon ? { wagon: [r2(wagon.x), wagon.target] } : {}),
    ...(st.marks?.length ? { marks: [...st.marks] } : {}),
    ...(world.runtime.brine ? { brine: packBrine(world.runtime.brine) } : {}),
    ...(world.runtime.ending ? { ending: packEnding(world.runtime.ending) } : {}),
    ...(world.runtime.descent ? { descent: packDescent(world.runtime.descent) } : {}),
  };
}

export function encodeWorldRegionWire(wr?: NetWorldRegionSnapshot): CompactWireWorldRegion | undefined {
  if (!wr) return undefined;
  return {
    r: wr.regionId,
    ...(wr.layoutSeed ? { ls: wr.layoutSeed } : {}),
    s: wr.sectorId,
    ...(wr.brokenCovers.length > 0 ? { bc: wr.brokenCovers } : {}),
    ...(wr.crackedCovers.length > 0 ? { cc: wr.crackedCovers } : {}),
    ...(wr.clearedZoneIds.length > 0 ? { cz: wr.clearedZoneIds } : {}),
    ...(wr.unlockedShortcuts.length > 0 ? { us: wr.unlockedShortcuts } : {}),
    ...(wr.usedInteractableIds.length > 0 ? { ui: wr.usedInteractableIds } : {}),
    ...(wr.gateId ? { gi: wr.gateId } : {}),
    ...(wr.gateCountdownSec !== undefined ? { gc: r2(wr.gateCountdownSec) } : {}),
    ...(wr.gateInsideSlots && wr.gateInsideSlots.length > 0 ? { gs: wr.gateInsideSlots } : {}),
    ...(wr.wagon ? { wg: wr.wagon } : {}),
    ...(wr.marks ? { mk: wr.marks } : {}),
    ...(wr.brine ? { br: wr.brine } : {}),
    ...(wr.ending ? { en: wr.ending } : {}),
    ...(wr.descent ? { ds: wr.descent } : {}),
  };
}

export function decodeWorldRegionWire(w?: CompactWireWorldRegion): NetWorldRegionSnapshot | undefined {
  if (!w) return undefined;
  return {
    regionId: w.r,
    ...(typeof w.ls === 'string' ? { layoutSeed: w.ls } : {}),
    sectorId: w.s,
    brokenCovers: Array.isArray(w.bc) ? [...w.bc] : [],
    crackedCovers: Array.isArray(w.cc) ? [...w.cc] : [],
    clearedZoneIds: Array.isArray(w.cz) ? [...w.cz] : [],
    unlockedShortcuts: Array.isArray(w.us) ? [...w.us] : [],
    usedInteractableIds: Array.isArray(w.ui) ? [...w.ui] : [],
    ...(w.gi ? { gateId: w.gi } : {}),
    ...(w.gc !== undefined ? { gateCountdownSec: w.gc } : {}),
    ...(Array.isArray(w.gs) ? { gateInsideSlots: [...w.gs] } : {}),
    ...(Array.isArray(w.wg) && w.wg.length === 2 ? { wagon: [w.wg[0], w.wg[1]] } : {}),
    ...(Array.isArray(w.mk) ? { marks: [...w.mk] } : {}),
    ...(Array.isArray(w.br) && w.br.length === 5 && w.br.every(Number.isFinite) ? { brine: w.br } : {}),
    ...(isNetEnding(w.en) ? { ending: w.en } : {}),
    ...(Array.isArray(w.ds) && w.ds.length === 13 && w.ds.every(Number.isFinite) ? { descent: w.ds } : {}),
  };
}

export function applyNetWorldRegionSnapshot(world: World, snap?: NetWorldRegionSnapshot): void {
  if (!snap) {
    world.runtime.worldRegion = null;
    world.runtime.brine = null;
    world.runtime.ending = null;
    world.runtime.descent = null;
    return;
  }
  const prev = world.runtime.worldRegion;
  const sectorChanged = !prev || prev.regionId !== snap.regionId || prev.activeSectorId !== snap.sectorId || prev.layoutSeed !== snap.layoutSeed;
  if (sectorChanged) activateRegionLayout(snap.regionId, snap.layoutSeed);
  const brokenBySector = prev && prev.regionId === snap.regionId ? prev.brokenCoverBySector : {};
  const crackedBySector = prev && prev.regionId === snap.regionId ? prev.crackedCoverBySector : {};
  brokenBySector[snap.sectorId] = [...snap.brokenCovers];
  crackedBySector[snap.sectorId] = [...snap.crackedCovers];

  const region = getWorldRegionById(snap.regionId);
  const sector = region?.sectorById[snap.sectorId];
  const gate = snap.gateId && sector ? sector.gates.find((g) => g.id === snap.gateId) : undefined;
  const aliveCount = Math.max(1, world.livingPlayers().length || world.players.length);

  const next: WorldRegionRuntimeState = {
    regionId: snap.regionId,
    ...(snap.layoutSeed ? { layoutSeed: snap.layoutSeed } : {}),
    activeSectorId: snap.sectorId,
    activeSpawnId: prev?.activeSpawnId ?? sector?.spawns[0]?.spawnId ?? 'hub_entry',
    brokenCoverBySector: brokenBySector,
    crackedCoverBySector: crackedBySector,
    clearedZoneIds: [...snap.clearedZoneIds],
    triggeredZoneIds: [...snap.clearedZoneIds],
    activeEncounterZoneId: null,
    unlockedShortcuts: [...snap.unlockedShortcuts],
    usedInteractableIds: [...snap.usedInteractableIds],
    gateTransition:
      snap.gateId && gate
        ? {
            gateId: snap.gateId,
            targetSectorId: gate.targetSectorId,
            targetSpawnId: gate.targetSpawnId,
            countdownSec: snap.gateCountdownSec ?? 0,
            maxCountdownSec: COOP_SECTOR_GATE_COUNTDOWN_SEC,
            insideSlots: snap.gateInsideSlots ? [...snap.gateInsideSlots] : [],
            aliveCount,
          }
        : null,
    ...(snap.marks ? { marks: [...snap.marks] } : {}),
    ...(snap.wagon ? { wagonBySector: { [snap.sectorId]: { x: snap.wagon[0], target: snap.wagon[1] } } } : {}),
  };
  world.runtime.worldRegion = next;
  world.runtime.brine = snap.brine ? unpackBrine(snap.sectorId, snap.brine, world.runtime.brine) : null;
  world.runtime.ending = snap.ending ? unpackEnding(snap.ending, snap.sectorId, world.runtime.ending) : null;
  world.runtime.descent = snap.descent ? unpackDescent(snap.sectorId, snap.descent, world.runtime.descent) : null;

  if (sectorChanged && region && sector) {
    const sp = sector.spawns[0] ?? { x: sector.widthPx * 0.5, y: sector.heightPx * 0.5 };
    world.room = buildSectorRoomLayout(region, sector, { x: sp.x, y: sp.y });
  }
}
