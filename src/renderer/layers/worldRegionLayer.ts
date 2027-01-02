/**
 * WorldRegionIR Canvas2D Presentation Layer & Zero-Allocation Pooled Light Injector:
 * - Puts the baked ground and walls of the room (`regionArt/yardBake.ts`) on screen
 * - Leaves doors, levers and objects to `regionObjectsLayer.ts`
 * - Injects static LDtk `Lights` by camera proximity into PR #50's pre-allocated 24-light pool (zero allocs/frame)
 * - Builds read-only `WorldRegionVisualState` for `IGameRenderer.getWorldRegionVisualState?()` parity.
 */
import type { BiomePalette } from '../../core/config';
import type { World } from '../../core/World';
import type { WorldRegionVisualState } from '../../core/worldRegion/worldRegionTypes';
import { ORDER_9_NODE_ID } from '../../data/act1CentinelaData';
import { LAMP_LIGHT_HEX } from '../../data/regionThemes';
import { materialsAt, resolveRoomLook } from '../regionArt/roomLook';
import { isInertBastionNode } from '../../systems/bastionCentinelaZone';
import { areRegionDoorsHeld } from '../../systems/regionRoomFight';
import { getActiveWorldRegion, isRegionGateUnlocked } from '../../systems/worldRegionRuntime';
import type { DynamicLightCategory } from '../rendererContract';
import type { PooledDynamicLightBuffer } from './lightingLayer';
import { PROP_GLOW_HEX } from '../../data/visualPalette';
import { injectDescentLights } from './descentLayer';
import { injectLineLights } from './lineSoldierLayer';
import { getPyreSpot } from './interludeLayer';
import { paintRoom } from '../regionArt/yardBake';
import { injectEndingLights } from './endingsLayer';
import { drawOrder9Plaque } from './order9PlaqueLayer';
import { drawRoomMachineFloor, injectRoomMachineLights } from './roomMachineLayer';
import { drawRegionThresholds } from './regionObjectsLayer';
import {
  clearWorldRegionTileCache,
  drawWorldRegionSurfaceShimmer,
  getOrBakeWorldRegionSector,
} from './worldRegionTileCache';

export { clearWorldRegionTileCache };

// Pre-allocated scratch buffers for zero-allocation camera-proximity light sorting
const MAX_REGION_LIGHT_SCRATCH = 64;
const scratchLightIdx = new Int16Array(MAX_REGION_LIGHT_SCRATCH);
const scratchLightDistSq = new Float32Array(MAX_REGION_LIGHT_SCRATCH);

export type WritePooledLightFn = (
  pool: PooledDynamicLightBuffer,
  x: number,
  y: number,
  radius: number,
  color: string,
  alpha: number,
  priority: number,
  category: DynamicLightCategory,
) => void;

/**
 * Feeds static LDtk `Lights` emitters sorted by camera proximity into the pre-allocated 24-light pool.
 * Strictly zero per-frame heap allocations.
 */
export function injectWorldRegionLightsPooled(
  world: World,
  pulseClock: number,
  pool: PooledDynamicLightBuffer,
  cameraX: number | undefined,
  cameraY: number | undefined,
  writeLight: WritePooledLightFn,
): void {
  const ctx = getActiveWorldRegion(world);
  if (!ctx) return;
  const pyre = getPyreSpot(world, ctx.sector);
  if (pyre && pyre.state !== 'cold') {
    const burning = pyre.state === 'burning';
    writeLight(pool, pyre.x, pyre.y - 40, (burning ? 640 : 220) * (1 + Math.sin(pulseClock * 7.7) * 0.03), PROP_GLOW_HEX.flame, burning ? 0.24 : 0.16, 60, 'brazier');
  }
  injectRoomMachineLights(world, pool, writeLight);
  injectEndingLights(world, pool, pulseClock, writeLight);
  injectDescentLights(world, ctx.sector, pulseClock, pool, writeLight);
  injectLineLights(world, pulseClock, pool, writeLight);
  const lights = ctx.sector.lights;
  const count = Math.min(lights.length, MAX_REGION_LIGHT_SCRATCH);
  if (count === 0) return;

  const refX = cameraX ?? world.getLocalPlayer().x;
  const refY = cameraY ?? world.getLocalPlayer().y;

  for (let i = 0; i < count; i++) {
    const l = lights[i];
    const dx = l.x - refX;
    const dy = l.y - refY;
    scratchLightIdx[i] = i;
    scratchLightDistSq[i] = dx * dx + dy * dy;
  }

  // In-place insertion sort by proximity (N <= 64, zero allocs)
  for (let i = 1; i < count; i++) {
    const keyIdx = scratchLightIdx[i];
    const keyDist = scratchLightDistSq[i];
    let j = i - 1;
    while (j >= 0 && scratchLightDistSq[j] > keyDist) {
      scratchLightIdx[j + 1] = scratchLightIdx[j];
      scratchLightDistSq[j + 1] = scratchLightDistSq[j];
      j -= 1;
    }
    scratchLightIdx[j + 1] = keyIdx;
    scratchLightDistSq[j + 1] = keyDist;
  }

  const look = resolveRoomLook(ctx.sector);
  const maxInject = Math.min(count, 10);
  for (let i = 0; i < maxInject; i++) {
    const l = lights[scratchLightIdx[i]];
    const flickerWave = Math.sin(pulseClock * (7.2 + (i % 3) * 1.4) + i * 2.1) * l.flicker;
    const radius = l.radius * (1 + flickerWave * 0.14);
    const alpha = Math.max(0.1, Math.min(0.34, 0.22 + flickerWave * 0.08));
    // Priority 38..29 descending by camera proximity so nearest torches always win pool slots
    writeLight(pool, l.x, l.y, radius, LAMP_LIGHT_HEX[materialsAt(ctx.sector, look, l.x, l.y).cover], alpha, 38 - i, 'brazier');
  }
}

/** Builds a backend-agnostic read-only visual snapshot of the active WorldRegion sector (Canvas2D & Pixi parity). */
export function buildWorldRegionVisualState(world: World): WorldRegionVisualState | null {
  const active = getActiveWorldRegion(world);
  if (!active) return null;
  const { region, sector, state } = active;
  const brokenCovers = state.brokenCoverBySector[sector.id] ?? [];
  const crackedCovers = state.crackedCoverBySector[sector.id] ?? [];
  const openedSecrets = state.openedSecretCellsBySector?.[sector.id] ?? [];
  const gt = state.gateTransition;
  const doorsHeld = areRegionDoorsHeld(world);

  return {
    regionId: region.regionId,
    sectorId: sector.id,
    sectorName: sector.name,
    cols: sector.cols,
    rows: sector.rows,
    tileSize: sector.tileSize,
    terrainTiles: sector.terrainTiles,
    brokenCovers: [...brokenCovers],
    crackedCovers: [...crackedCovers],
    openedSecrets: [...openedSecrets],
    ...(sector.subBiomeName ? { subBiomeName: sector.subBiomeName } : {}),
    ...(sector.ambientColor ? { ambientColor: sector.ambientColor } : {}),
    gates: sector.gates.map((g) => ({
      id: g.id,
      x: g.x,
      y: g.y,
      width: g.width,
      height: g.height,
      label: g.label,
      locked: doorsHeld || !isRegionGateUnlocked(state, g.lockKey),
      ...(g.lockKey ? { lockKey: g.lockKey } : {}),
      countdownSec: gt && gt.gateId === g.id ? gt.countdownSec : 0,
      insideCount: gt && gt.gateId === g.id ? gt.insideSlots.length : 0,
      aliveCount: gt && gt.gateId === g.id ? gt.aliveCount : 0,
    })),
    switches: sector.switches.map((sw) => ({
      id: sw.id,
      shortcutId: sw.shortcutId,
      unlocksGateKey: sw.unlocksGateKey,
      x: sw.x,
      y: sw.y,
      unlocked: state.unlockedShortcuts.includes(sw.unlocksGateKey),
      label: sw.label,
    })),
    interactables: sector.interactables.map((n) => ({
      id: n.id,
      nodeId: n.nodeId,
      nodeKind: n.nodeKind,
      x: n.x,
      y: n.y,
      radius: n.radius,
      label: n.label,
      used: state.usedInteractableIds.includes(n.nodeId),
    })),
    lights: sector.lights,
  };
}

/** Draws the LDtk ground and walls, the thresholds of the doors and the names of what is near. */
export function drawWorldRegionSector(
  ctx: CanvasRenderingContext2D,
  world: World,
  palette: BiomePalette,
  pulseClock: number,
): boolean {
  const active = getActiveWorldRegion(world);
  if (!active) return false;
  const { region, sector, state } = active;
  const local = world.getLocalPlayer();

  // 1. Baked ground and walls (1 drawImage/frame) and the water that moves
  const baked = getOrBakeWorldRegionSector(region.regionId, sector, state, palette);
  if (baked) {
    ctx.drawImage(baked.canvas, 0, 0);
    drawWorldRegionSurfaceShimmer(ctx, baked, sector, pulseClock);
  } else {
    paintRoom(ctx, sector, 'color', state);
  }

  drawRoomMachineFloor(ctx, world, sector, pulseClock);

  // 2. Thresholds and the engraved plate; what stands is in the depth queue (`regionObjectsLayer.ts`)
  drawRegionThresholds(ctx, world);
  const plate = sector.interactables.find((n) => n.nodeId === ORDER_9_NODE_ID);
  if (plate) {
    const near = !isInertBastionNode(state, plate.nodeId) && Math.hypot(local.x - plate.x, local.y - plate.y) <= plate.radius + 54;
    drawOrder9Plaque(ctx, plate, near, pulseClock);
  }
  return true;
}
