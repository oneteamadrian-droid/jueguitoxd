/**
 * What changes between two outings to the same act: the floor plan of every room (`src/data/regionLayouts.ts`) and the
 * state of the lamps. Everything comes from one text, the layout
 * seed, which lives in the region state, in the save and in the co-op snapshot, so everybody stands on the same floor.
 */
import type { World } from '../core/World';
import { BASTION_REGION_ID } from '../core/worldRegion/bastionAct1Loader';
import { isInterludeRegionId } from '../core/worldRegion/interludeRegions';
import { getBaseWorldRegionById, setActiveRegionOverride } from '../core/worldRegion/ldtkLoader';
import { REGION_CELL, type RegionLightIR, type WorldRegionIR, type WorldSectorIR } from '../core/worldRegion/worldRegionTypes';
import { routeOfSeed, seedWithoutRoute } from '../core/worldRegion/routeSeed';
import { pickDescentPlan, withDescent } from '../core/worldRegion/descentRegion';
import { withRouteRoom } from '../core/worldRegion/routeRoomRegion';
import { DESCENT_REGION_ID, DESCENT_ROOMS } from '../data/descent';
import { REGION_LAYOUTS, type RegionLayoutPlan } from '../data/regionLayouts';
import { generateSeedCode, SeededRng } from '../engine/SeededRng';
import { applyBastionStretchVariation } from './bastionVariableStretches';
import { clearBossFloor, findSectorBoss } from './climaxPlan';

const STAMP_CELL: Readonly<Record<string, number>> = {
  W: REGION_CELL.WALL,
  O: REGION_CELL.PIT,
  B: REGION_CELL.BRIDGE,
  C: REGION_CELL.COVER,
  V: REGION_CELL.VOLTAIC_CONDUIT,
  P: REGION_CELL.PHASE_GATE,
  E: REGION_CELL.EMPTY,
};
const MAX_ROLLS = 4000;

/** With the same seed, each route walks another plan of every room. */
const ROUTE_STEP = { la_linea: 0, la_orilla: 1, el_umbral: 2 } as const;

/** What the seed alone chooses, whoever you go with. */
function pickSeedIndex(sectorId: string, layoutSeed: string): number {
  const plans = REGION_LAYOUTS[sectorId];
  return plans ? new SeededRng(`${seedWithoutRoute(layoutSeed)}:layout:${sectorId}`).int(0, plans.length) : 0;
}

/** Which plan a room gets: 0 is the one of the map, 1.. are the hand-made ones. */
export function pickRegionLayoutIndex(sectorId: string, layoutSeed: string): number {
  const plans = REGION_LAYOUTS[sectorId];
  const route = routeOfSeed(layoutSeed);
  return plans ? (pickSeedIndex(sectorId, layoutSeed) + (route ? ROUTE_STEP[route] : 0)) % (plans.length + 1) : 0;
}

/** Cells no plan may touch: whatever people arrive at or use, and the hidden rooms with their walls. */
function buildFixedMask(sector: WorldSectorIR): Uint8Array {
  const { cols, rows, tileSize: ts } = sector;
  const mask = new Uint8Array(cols * rows);
  const keep = (x: number, y: number, r: number): void => {
    for (let row = Math.max(0, y - r); row <= Math.min(rows - 1, y + r); row++) {
      for (let col = Math.max(0, x - r); col <= Math.min(cols - 1, x + r); col++) mask[row * cols + col] = 1;
    }
  };
  for (const p of [...sector.spawns, ...sector.switches, ...sector.interactables]) keep(Math.floor(p.x / ts), Math.floor(p.y / ts), 1);
  for (const g of sector.gates) keep(Math.floor((g.x + g.width / 2) / ts), Math.floor((g.y + g.height / 2) / ts), 2);
  if (!sector.collisionGrid.includes(REGION_CELL.SECRET_WALL)) return mask;
  // Everything the open floor of the room does not reach on foot belongs to the hidden part.
  const start = sector.spawns[0];
  const open = new Uint8Array(cols * rows);
  const queue = [Math.floor(start.y / ts) * cols + Math.floor(start.x / ts)];
  while (queue.length > 0) {
    const i = queue.pop()!;
    const cell = sector.collisionGrid[i];
    if (open[i] || cell === REGION_CELL.WALL || cell === REGION_CELL.SECRET_WALL) continue;
    open[i] = 1;
    queue.push(i - 1, i + 1, i - cols, i + cols);
  }
  for (let row = 1; row < rows - 1; row++) {
    for (let col = 1; col < cols - 1; col++) if (!open[row * cols + col]) keep(col, row, 1);
  }
  return mask;
}

export function applyRegionLayoutPlan(sector: WorldSectorIR, layout: RegionLayoutPlan): WorldSectorIR {
  const { cols, rows } = sector;
  const fixed = buildFixedMask(sector);
  const grid = new Uint8Array(sector.collisionGrid);
  for (let row = 1; row < rows - 1 && !layout.overMap; row++) {
    for (let col = 1; col < cols - 1; col++) {
      const i = row * cols + col;
      if (!fixed[i] || grid[i] === REGION_CELL.BRIDGE) grid[i] = REGION_CELL.EMPTY;
    }
  }
  for (const stamp of layout.stamps.split(' ')) {
    const [x, y, w, h] = stamp.slice(1).split(',').map(Number);
    for (let row = Math.max(1, y); row < Math.min(rows - 1, y + h); row++) {
      for (let col = Math.max(1, x); col < Math.min(cols - 1, x + w); col++) {
        const i = row * cols + col;
        if (!fixed[i]) grid[i] = STAMP_CELL[stamp[0]];
      }
    }
  }
  return { ...sector, collisionGrid: grid, lights: sector.lights.map((l) => moveLampOutOfWall(sector, grid, l)) };
}

function moveLampOutOfWall(sector: WorldSectorIR, grid: Uint8Array, lamp: RegionLightIR): RegionLightIR {
  const { cols, rows, tileSize: ts } = sector;
  if (grid[Math.floor(lamp.y / ts) * cols + Math.floor(lamp.x / ts)] !== REGION_CELL.WALL) return lamp;
  let best = lamp;
  let bestDist = Infinity;
  for (let i = 0; i < cols * rows; i++) {
    if (grid[i] !== REGION_CELL.EMPTY) continue;
    const x = ((i % cols) + 0.5) * ts;
    const y = (Math.floor(i / cols) + 0.5) * ts;
    const d = Math.hypot(x - lamp.x, y - lamp.y);
    if (d < bestDist) { bestDist = d; best = { ...lamp, x, y }; }
  }
  return best;
}

/** A room somebody fought for since the last time has lamps that fail. One of every three stays as it was. */
function varyLamps(sector: WorldSectorIR, layoutSeed: string): WorldSectorIR {
  if (sector.encounterZones.length === 0 || sector.encounterZones.some((z) => z.bossId)) return sector;
  const rng = new SeededRng(`${layoutSeed}:lamps:${sector.id}`);
  const state = rng.int(0, 2);
  if (state === 0) return sector;
  const failing = rng.int(0, Math.max(0, sector.lights.length - 1));
  return {
    ...sector,
    lights: sector.lights.map((l, i) =>
      state === 1
        ? { ...l, flicker: Math.max(l.flicker, 0.34) }
        : i === failing ? { ...l, flicker: 0.5, radius: Math.round(l.radius * 0.7) } : l),
  };
}

function openBossFloor(regionId: string, original: WorldSectorIR, sector: WorldSectorIR, layoutSeed: string): WorldSectorIR {
  const boss = findSectorBoss(regionId, layoutSeed, sector.id);
  if (!boss?.present) return sector;
  const fixed = buildFixedMask(original);
  const grid = new Uint8Array(sector.collisionGrid);
  clearBossFloor(sector, grid, boss.id, (i) => fixed[i] === 1);
  return { ...sector, collisionGrid: grid };
}

export function resolveRegionForOuting(base: WorldRegionIR, layoutSeed: string): WorldRegionIR {
  const whole = withDescent(withRouteRoom(base, routeOfSeed(layoutSeed)), layoutSeed);
  const sectors = whole.sectors.map((sector): WorldSectorIR => {
    const index = pickRegionLayoutIndex(sector.id, layoutSeed);
    const shaped = index > 0 ? applyRegionLayoutPlan(sector, REGION_LAYOUTS[sector.id][index - 1]) : sector;
    const dressed = base.regionId === BASTION_REGION_ID && index === 0 ? applyBastionStretchVariation(shaped, layoutSeed, 0) : shaped;
    return { ...varyLamps(openBossFloor(base.regionId, sector, dressed, layoutSeed), layoutSeed), layoutKey: layoutSeed };
  });
  return { ...base, sectors, sectorById: Object.fromEntries(sectors.map((s) => [s.id, s])) };
}

let active = '';
/** The last floor plans walked in each region, so that the next ones are different. */
const lastSeedByRegion = new Map<string, string>();

/** Makes `getWorldRegionById` answer with the rooms of this outing. Without a seed, with those of the map. */
export function activateRegionLayout(regionId: string, layoutSeed: string | undefined): void {
  const base = layoutSeed ? getBaseWorldRegionById(regionId) : null;
  if (!base || !layoutSeed) {
    active = '';
    setActiveRegionOverride(null);
    return;
  }
  lastSeedByRegion.delete(base.regionId);
  // An interlude is walked once: it does not take the place of an act that will be walked again.
  if (!isInterludeRegionId(base.regionId)) lastSeedByRegion.set(base.regionId, seedWithoutRoute(layoutSeed));
  const key = `${base.regionId}|${layoutSeed}`;
  if (key === active && setActiveRegionOverride(undefined)?.regionId === base.regionId) return;
  active = key;
  setActiveRegionOverride(resolveRegionForOuting(base, layoutSeed));
}

function everyRoomDiffers(regionId: string, a: string, b: string): boolean {
  const region = getBaseWorldRegionById(regionId);
  if (!region || a === b) return false;
  if (regionId === DESCENT_REGION_ID && DESCENT_ROOMS.some((r) => r.plans.length > 1 && pickDescentPlan(r.id, a) === pickDescentPlan(r.id, b))) return false;
  return region.sectors.every((s) => !REGION_LAYOUTS[s.id] || pickSeedIndex(s.id, a) !== pickSeedIndex(s.id, b));
}

/** The seed after dying in a region: same outing, but the Rift put the rooms together again another way. */
export function nextLayoutSeedAfterDeath(regionId: string, layoutSeed: string): string {
  const [root, count] = layoutSeed.split('~');
  let next = layoutSeed;
  for (let n = Number(count ?? 0) + 1, tries = 0; tries < MAX_ROLLS; n++, tries++) {
    next = `${root}~${n}`;
    if (everyRoomDiffers(regionId, layoutSeed, next)) break;
  }
  return next;
}

/**
 * A new seed for the next outing. Every room of the two acts walked last gets another plan; the rest of the campaign
 * changes as much as the best of the seeds tried allows.
 */
export function rollOutingSeed(world: World, regionIdOfAct: (actId: string) => string | undefined): string {
  const previous = new Map<string, string>([...lastSeedByRegion].reverse());
  for (const entry of world.rpgProfile.campaignState?.expeditionLog ?? []) {
    const regionId = getBaseWorldRegionById(regionIdOfAct(entry.actId) ?? '')?.regionId;
    if (regionId && !previous.has(regionId)) previous.set(regionId, entry.seed);
  }
  const regions = [...previous];
  let best = generateSeedCode();
  let bestScore = -1;
  for (let i = 0; i < MAX_ROLLS; i++) {
    const seed = generateSeedCode();
    if (previous.size > 0 && regions.some(([, old]) => old === seed)) continue;
    if (!regions.slice(0, 2).every(([id, old]) => everyRoomDiffers(id, seed, old))) continue;
    const score = regions.reduce((n, [id, old]) => n + countRoomsThatDiffer(id, seed, old), 0);
    if (score > bestScore) { best = seed; bestScore = score; }
    if (regions.length <= 2) break;
  }
  return best;
}

function countRoomsThatDiffer(regionId: string, a: string, b: string): number {
  return getBaseWorldRegionById(regionId)?.sectors.filter((s) => pickSeedIndex(s.id, a) !== pickSeedIndex(s.id, b)).length ?? 0;
}
