/** Turns the hand-drawn interludes (`src/data/interludes.ts`) into regions, and knows which one is still to be walked. */
import { INTERLUDES, type InterludeDef, type InterludeRegionId, type InterludeRoomDef } from '../../data/interludes';
import type { NarrativeMemory } from '../narrative/narrativeMemory';
import type { StoryFactId } from '../narrative/storyFacts';
import {
  REGION_CELL,
  TERRAIN_SURFACE_BY_CODE,
  TERRAIN_SURFACE_CODE,
  WORLD_REGION_TILE_SIZE as TS,
  type SectorGateEntityIR,
  type WorldRegionIR,
  type WorldRegionRuntimeState,
  type WorldSectorIR,
} from './worldRegionTypes';

const DONE_FACT: Readonly<Record<InterludeRegionId, StoryFactId>> = {
  interlude_diques: 'inter.diques.done',
  interlude_cal: 'inter.cal.done',
  interlude_pozo: 'inter.pozo.done',
};
const STAMP_CELL: Readonly<Record<string, number>> = { W: REGION_CELL.WALL, O: REGION_CELL.PIT, B: REGION_CELL.BRIDGE, C: REGION_CELL.COVER, E: REGION_CELL.EMPTY };
const SPAWN_CELLS = 3.5;
const numbers = (text: string): number[] => text.split(',').map(Number);
const cache = new Map<string, WorldRegionIR>();

export const isInterludeRegionId = (id: string | null | undefined): id is InterludeRegionId => INTERLUDES.some((d) => d.id === id);
export const interludeDoneFact = (id: InterludeRegionId): StoryFactId => DONE_FACT[id];

/** The interlude on the way to this act, or null when it was already walked. */
export function pendingInterludeBefore(actId: string, memory: Pick<NarrativeMemory, 'facts'>): InterludeRegionId | null {
  const def = INTERLUDES.find((d) => d.beforeActId === actId);
  return def && !memory.facts.includes(DONE_FACT[def.id]) ? def.id : null;
}

/** What already happened in this region during the outing. Saved with it. */
export const hasRegionMark = (state: WorldRegionRuntimeState | null | undefined, mark: string): boolean => state?.marks?.includes(mark) ?? false;
export function addRegionMark(state: WorldRegionRuntimeState | null | undefined, mark: string): void {
  if (state && !hasRegionMark(state, mark)) (state.marks ??= []).push(mark);
}

function buildGate(room: InterludeRoomDef, text: string, roomName: (id: string) => string, taken: Map<string, number>): { gate: SectorGateEntityIR; spawnId: string; x: number; y: number } {
  const [place, target] = text.split('>');
  const [side, first] = place.split(':');
  const [cols, rows] = room.size;
  const at = Number(first);
  const flat = side === 'n' || side === 's';
  const col = side === 'w' ? 1 : side === 'e' ? cols - 2 : at;
  const row = side === 'n' ? 1 : side === 's' ? rows - 2 : at;
  // The square has four doors to the same street: each needs its own place to arrive at.
  const n = taken.get(target) ?? 0;
  taken.set(target, n + 1);
  return {
    gate: {
      kind: 'SectorGate', id: `gt_${room.id}_${side}${at}`, x: col * TS, y: row * TS, width: flat ? 2 * TS : TS, height: flat ? TS : 2 * TS,
      targetSectorId: target, targetSpawnId: `from_${room.id}`, label: roomName(target),
    },
    spawnId: `from_${target}${n > 0 ? `_${n}` : ''}`,
    x: (side === 'w' ? SPAWN_CELLS : side === 'e' ? cols - SPAWN_CELLS : at + 1) * TS,
    y: (side === 'n' ? SPAWN_CELLS : side === 's' ? rows - SPAWN_CELLS : at + 1) * TS,
  };
}

function buildSector(def: InterludeDef, room: InterludeRoomDef): WorldSectorIR {
  const [cols, rows] = room.size;
  const collisionGrid = new Uint8Array(cols * rows);
  const terrainSurfaceGrid = new Uint8Array(cols * rows);
  const fill = (grid: Uint8Array, text: string, value: number): void => {
    const [x, y, w, h] = numbers(text);
    for (let r = Math.max(1, y); r < Math.min(rows - 1, y + h); r++) for (let c = Math.max(1, x); c < Math.min(cols - 1, x + w); c++) grid[r * cols + c] = value;
  };
  for (let i = 0; i < collisionGrid.length; i++) {
    const c = i % cols;
    const r = Math.floor(i / cols);
    if (c === 0 || r === 0 || c === cols - 1 || r === rows - 1) collisionGrid[i] = REGION_CELL.WALL;
  }
  for (const stamp of room.stamps.split(' ')) fill(collisionGrid, stamp.slice(1), STAMP_CELL[stamp[0]]);
  if (room.water) fill(terrainSurfaceGrid, room.water, TERRAIN_SURFACE_CODE.shallow_water);
  const taken = new Map<string, number>();
  const doors = room.doors.map((d) => buildGate(room, d, (id) => def.rooms.find((r) => r.id === id)?.name ?? id, taken));
  const spawns = doors.map((d) => ({ kind: 'PlayerSpawn' as const, id: `sp_${room.id}_${d.spawnId}`, spawnId: d.spawnId, x: d.x, y: d.y }));
  if (room.entry) spawns.unshift({ kind: 'PlayerSpawn', id: `sp_${room.id}_hub`, spawnId: 'hub_entry', x: (room.entry[0] + 0.5) * TS, y: (room.entry[1] + 0.5) * TS });
  return {
    id: room.id, name: room.name, biomeId: def.biomeId, biomeIndex: def.biomeIndex, subBiomeName: def.title, ambientColor: def.ambient,
    mapPos: { x: room.map[0], y: room.map[1] }, cols, rows, tileSize: TS, widthPx: cols * TS, heightPx: rows * TS,
    collisionGrid, terrainSurfaceGrid, terrainTileIds: new Uint16Array(cols * rows),
    terrainTiles: Array.from(terrainSurfaceGrid, (code, i) => ({ col: i % cols, row: Math.floor(i / cols), tileId: 0, surface: TERRAIN_SURFACE_BY_CODE[code] ?? 'stone' })),
    spawns, gates: doors.map((d) => d.gate), switches: [],
    encounterZones: (room.fights ?? []).map(([zoneId, budget, ...squadPool]) => ({
      kind: 'EncounterZone', id: `ez_${zoneId}`, zoneId, x: 5 * TS, y: 3 * TS, width: (cols - 10) * TS, height: (rows - 6) * TS, budget, squadPool, respawnMode: 'never', isElite: false,
    })),
    interactables: (room.nodes ?? []).map(([nodeId, nodeKind, c, r, label]) => ({
      kind: 'InteractableNode', id: `nd_${nodeId}`, nodeId, nodeKind, x: (c + 0.5) * TS, y: (r + 0.5) * TS, radius: 42, label,
    })),
    lights: room.lamps.split(' ').map((l, i) => {
      const [c, r, radius] = numbers(l);
      return { id: `lt_${room.id}_${i}`, x: (c + 0.5) * TS, y: (r + 0.5) * TS, color: def.lamp, radius, flicker: 0.08 + (i % 3) * 0.05 };
    }),
  };
}

export function getInterludeRegion(regionId: string): WorldRegionIR | null {
  const known = cache.get(regionId);
  if (known) return known;
  const def = INTERLUDES.find((d) => d.id === regionId);
  if (!def) return null;
  const sectors = def.rooms.map((r) => buildSector(def, r));
  const region: WorldRegionIR = {
    regionId: def.id, title: def.title, tileSize: TS, entrySectorId: sectors[0].id, entrySpawnId: 'hub_entry',
    sectors, sectorById: Object.fromEntries(sectors.map((s) => [s.id, s])),
  };
  cache.set(regionId, region);
  return region;
}
