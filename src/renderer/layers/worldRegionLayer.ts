/**
 * WorldRegionIR Canvas2D Presentation Layer & Zero-Allocation Pooled Light Injector:
 * - Renders 64x64 LDtk Terrain tiles (`stone`, `embers`, `shallow_water`)
 * - Renders Collision cells (walls `1`, abyssal pits `2`, intact/cracked/broken cover `3`, bridges `4`)
 * - Renders SectorGates (locked bars vs unlocked portals + co-op countdown), ShortcutSwitches & InteractableNodes
 * - Injects static LDtk `Lights` by camera proximity into PR #50's pre-allocated 24-light pool (zero allocs/frame)
 * - Builds read-only `WorldRegionVisualState` for `IGameRenderer.getWorldRegionVisualState?()` parity.
 */
import type { BiomePalette } from '../../core/config';
import type { World } from '../../core/World';
import {
  REGION_CELL,
  TERRAIN_SURFACE_BY_CODE,
  type WorldRegionVisualState,
} from '../../core/worldRegion/worldRegionTypes';
import { getRegionCoverHp, getRegionSecretWallHits } from '../../systems/worldRegionCollision';
import { getActiveWorldRegion, isRegionGateUnlocked } from '../../systems/worldRegionRuntime';
import type { DynamicLightCategory } from '../rendererContract';
import type { PooledDynamicLightBuffer } from './lightingLayer';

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

  const maxInject = Math.min(count, 10);
  for (let i = 0; i < maxInject; i++) {
    const l = lights[scratchLightIdx[i]];
    const flickerWave = Math.sin(pulseClock * (7.2 + (i % 3) * 1.4) + i * 2.1) * l.flicker;
    const radius = l.radius * (1 + flickerWave * 0.14);
    const alpha = Math.max(0.1, Math.min(0.34, 0.22 + flickerWave * 0.08));
    // Priority 38..29 descending by camera proximity so nearest torches always win pool slots
    writeLight(pool, l.x, l.y, radius, l.color, alpha, 38 - i, 'brazier');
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
      locked: !isRegionGateUnlocked(state, g.lockKey),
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

/** Draws 64x64 LDtk Terrain, Collision (walls/pits/cover/bridges), SectorGates, Switches, and Interactables. */
export function drawWorldRegionSector(
  ctx: CanvasRenderingContext2D,
  world: World,
  palette: BiomePalette,
  pulseClock: number,
): boolean {
  const active = getActiveWorldRegion(world);
  if (!active) return false;
  const { sector, state } = active;
  const ts = sector.tileSize;
  const local = world.getLocalPlayer();

  // 1. Base 64x64 Terrain pass (`stone`, `embers`, `shallow_water`) & Collision cells (`1..4`)
  for (let row = 0; row < sector.rows; row++) {
    for (let col = 0; col < sector.cols; col++) {
      const idx = row * sector.cols + col;
      const x = col * ts;
      const y = row * ts;
      const surf = TERRAIN_SURFACE_BY_CODE[sector.terrainSurfaceGrid[idx]] ?? 'stone';
      const rawCell = sector.collisionGrid[idx];

      // Floor surface base
      if (surf === 'embers') {
        ctx.fillStyle = (col + row) % 2 === 0 ? '#241816' : '#2a1b17';
      } else if (surf === 'shallow_water') {
        ctx.fillStyle = (col + row) % 2 === 0 ? '#112533' : '#142c3c';
      } else {
        ctx.fillStyle = (col + row) % 2 === 0 ? palette.floorBase : palette.floorSubtle;
      }
      ctx.fillRect(x, y, ts, ts);
      ctx.strokeStyle = 'rgba(255,255,255,0.035)';
      ctx.lineWidth = 1;
      ctx.strokeRect(x + 0.5, y + 0.5, ts - 1, ts - 1);

      if (surf === 'embers') {
        const glow = 0.25 + 0.15 * Math.sin(pulseClock * 3.5 + col + row);
        ctx.fillStyle = `rgba(249, 115, 22, ${glow.toFixed(2)})`;
        ctx.fillRect(x + 12, y + 28, ts - 24, 3);
      } else if (surf === 'shallow_water') {
        const wave = Math.sin(pulseClock * 2.6 + col * 0.9) * 3;
        ctx.fillStyle = 'rgba(56, 189, 248, 0.16)';
        ctx.fillRect(x + 10 + wave, y + 22, ts - 22, 2);
      }

      if (rawCell === REGION_CELL.WALL) {
        ctx.fillStyle = '#1b1e28';
        ctx.fillRect(x, y, ts, ts);
        ctx.fillStyle = '#2d3343';
        ctx.fillRect(x + 3, y + 3, ts - 6, ts - 14);
        ctx.strokeStyle = 'rgba(229, 223, 210, 0.16)';
        ctx.strokeRect(x + 2, y + 2, ts - 4, ts - 4);
      } else if (rawCell === REGION_CELL.PIT) {
        ctx.fillStyle = '#050609';
        ctx.fillRect(x + 2, y + 2, ts - 4, ts - 4);
        ctx.strokeStyle = 'rgba(244, 63, 94, 0.45)';
        ctx.lineWidth = 2;
        ctx.strokeRect(x + 3, y + 3, ts - 6, ts - 6);
        ctx.fillStyle = 'rgba(15, 23, 42, 0.7)';
        ctx.fillRect(x + 8, y + 8, ts - 16, ts - 16);
      } else if (rawCell === REGION_CELL.BRIDGE) {
        ctx.fillStyle = '#3c4252';
        ctx.fillRect(x + 2, y + 2, ts - 4, ts - 4);
        ctx.fillStyle = '#525b70';
        ctx.fillRect(x + 6, y + 6, ts - 12, ts - 12);
        ctx.strokeStyle = '#94a3b8';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(x + 3, y + 3, ts - 6, ts - 6);
      } else if (rawCell === REGION_CELL.COVER) {
        const hp = getRegionCoverHp(sector, state, col, row);
        if (hp === 0) {
          ctx.fillStyle = 'rgba(120, 113, 108, 0.35)';
          ctx.fillRect(x + 12, y + 16, 16, 10);
          ctx.fillRect(x + 34, y + 36, 18, 12);
        } else {
          ctx.fillStyle = hp === 1 ? '#7c2d12' : '#92400e';
          ctx.fillRect(x + 6, y + 8, ts - 12, ts - 16);
          ctx.strokeStyle = hp === 1 ? '#fbbf24' : '#f59e0b';
          ctx.lineWidth = 2;
          ctx.strokeRect(x + 6, y + 8, ts - 12, ts - 16);
          if (hp === 1) {
            ctx.strokeStyle = '#fde047';
            ctx.beginPath();
            ctx.moveTo(x + 12, y + 14);
            ctx.lineTo(x + 32, y + 34);
            ctx.lineTo(x + 48, y + 22);
            ctx.stroke();
          }
        }
      } else if (rawCell === REGION_CELL.SECRET_WALL) {
        const hits = getRegionSecretWallHits(sector, state, col, row);
        if (hits >= 3) {
          ctx.fillStyle = 'rgba(253, 224, 71, 0.14)';
          ctx.fillRect(x + 6, y + 6, ts - 12, ts - 12);
          ctx.fillStyle = 'rgba(120, 113, 108, 0.45)';
          ctx.fillRect(x + 10, y + 10, 14, 10);
          ctx.fillRect(x + 38, y + 40, 16, 12);
        } else {
          ctx.fillStyle = '#1b1e28';
          ctx.fillRect(x, y, ts, ts);
          ctx.fillStyle = '#2d3343';
          ctx.fillRect(x + 3, y + 3, ts - 6, ts - 14);
          ctx.strokeStyle = hits > 0 ? '#fde047' : 'rgba(251, 191, 36, 0.34)';
          ctx.lineWidth = hits > 0 ? 2 : 1.2;
          ctx.beginPath();
          ctx.moveTo(x + 14, y + 10);
          ctx.lineTo(x + 30, y + 28);
          ctx.lineTo(x + 24, y + 44);
          ctx.moveTo(x + 30, y + 28);
          ctx.lineTo(x + 48, y + 36);
          ctx.stroke();
        }
      } else if (rawCell === REGION_CELL.VOLTAIC_CONDUIT) {
        ctx.fillStyle = '#0f2234';
        ctx.fillRect(x + 4, y + 4, ts - 8, ts - 8);
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.55)';
        ctx.lineWidth = 2;
        ctx.strokeRect(x + 6, y + 6, ts - 12, ts - 12);
        ctx.fillStyle = 'rgba(125, 211, 252, 0.35)';
        ctx.fillRect(x + 14, y + ts * 0.5 - 2, ts - 28, 4);
      } else if (rawCell === REGION_CELL.PHASE_GATE) {
        ctx.fillStyle = '#1b1230';
        ctx.fillRect(x + 4, y + 4, ts - 8, ts - 8);
        ctx.fillStyle = '#a855f7';
        ctx.fillRect(x + 6, y + 6, 8, 8);
        ctx.fillRect(x + ts - 14, y + ts - 14, 8, 8);
      }
    }
  }

  // 2. EncounterZone boundary highlight when active
  for (let i = 0; i < sector.encounterZones.length; i++) {
    const z = sector.encounterZones[i];
    if (state.activeEncounterZoneId === z.zoneId) {
      ctx.save();
      ctx.strokeStyle = z.isElite ? 'rgba(192, 132, 252, 0.55)' : 'rgba(244, 63, 94, 0.45)';
      ctx.lineWidth = 2;
      ctx.setLineDash([10, 8]);
      ctx.strokeRect(z.x, z.y, z.width, z.height);
      ctx.restore();
    }
  }

  // 3. SectorGates (locked crimson bars vs unlocked glowing portal + co-op countdown)
  ctx.save();
  ctx.textAlign = 'center';
  ctx.font = 'bold 11px monospace';
  for (let i = 0; i < sector.gates.length; i++) {
    const g = sector.gates[i];
    const unlocked = isRegionGateUnlocked(state, g.lockKey);
    const pulse = 0.65 + 0.35 * Math.sin(pulseClock * 4.5 + i);
    ctx.fillStyle = unlocked ? `rgba(56, 189, 248, ${(0.22 * pulse).toFixed(2)})` : 'rgba(217, 38, 56, 0.22)';
    ctx.fillRect(g.x, g.y, g.width, g.height);
    ctx.strokeStyle = unlocked ? '#38bdf8' : '#d92638';
    ctx.lineWidth = 2.5;
    ctx.strokeRect(g.x + 2, g.y + 2, g.width - 4, g.height - 4);
    if (!unlocked) {
      ctx.strokeStyle = '#f43f5e';
      for (let b = 12; b < g.height; b += 18) {
        ctx.beginPath();
        ctx.moveTo(g.x + 6, g.y + b);
        ctx.lineTo(g.x + g.width - 6, g.y + b);
        ctx.stroke();
      }
    }
    const cx = g.x + g.width * 0.5;
    const cy = g.y - 10;
    ctx.fillStyle = unlocked ? '#bae6fd' : '#fda4af';
    const gt = state.gateTransition;
    const caption =
      !unlocked
        ? `🔒 ${g.label}`
        : gt && gt.gateId === g.id
          ? `⏳ ${gt.countdownSec.toFixed(1)}s (${gt.insideSlots.length}/${gt.aliveCount})`
          : `⇢ ${g.label}`;
    ctx.fillText(caption, cx, cy);
  }

  // 4. ShortcutSwitches
  for (let i = 0; i < sector.switches.length; i++) {
    const sw = sector.switches[i];
    const open = state.unlockedShortcuts.includes(sw.unlocksGateKey);
    const near = Math.hypot(local.x - sw.x, local.y - sw.y) <= 90;
    ctx.fillStyle = open ? '#064e3b' : '#3f2e12';
    ctx.beginPath();
    ctx.arc(sw.x, sw.y, 20, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = open ? '#34d399' : '#fbbf24';
    ctx.lineWidth = near ? 3 : 2;
    ctx.stroke();
    ctx.fillStyle = open ? '#34d399' : '#fde047';
    ctx.fillText(open ? '✓ ATAJO ABIERTO' : near ? `[E] ${sw.label}` : '⚙ PALANCA', sw.x, sw.y - 26);
  }

  // 5. InteractableNodes
  for (let i = 0; i < sector.interactables.length; i++) {
    const n = sector.interactables[i];
    const used = state.usedInteractableIds.includes(n.nodeId);
    const near = Math.hypot(local.x - n.x, local.y - n.y) <= n.radius + 54;
    const col =
      n.nodeKind === 'region_portal'
        ? '#38bdf8'
        : n.nodeKind === 'expedition_portal'
        ? (n.incursionProfile === 'abyssal_furnace' ? '#f97316' : '#38bdf8')
        : n.nodeKind === 'reactive_event'
          ? '#c084fc'
          : n.nodeKind === 'shrine'
            ? (used ? '#64748b' : '#fbbf24')
            : n.nodeKind === 'camp_forge'
              ? '#fb923c'
              : '#2ea893';
    ctx.fillStyle = 'rgba(9, 11, 16, 0.85)';
    ctx.beginPath();
    ctx.arc(n.x, n.y, n.radius * 0.72, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = col;
    ctx.lineWidth = near ? 3.5 : 2;
    ctx.stroke();
    ctx.fillStyle = col;
    ctx.fillText(near ? `[E] ${n.label}` : n.label, n.x, n.y - n.radius * 0.85 - 8);
  }

  // 6. Subtle torch braziers for static Lights
  for (let i = 0; i < sector.lights.length; i++) {
    const l = sector.lights[i];
    ctx.fillStyle = l.color;
    ctx.beginPath();
    ctx.arc(l.x, l.y, 5 + Math.sin(pulseClock * 8 + i) * 1.2, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
  return true;
}
