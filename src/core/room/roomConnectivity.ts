import { BIOME_PALETTES } from '../../data/biomes';
import { ARENA_CONFIG } from '../config';
import type { ResolvedAesthetic, RoomLayout, RoomShape, Vec2 } from '../types';
import { SeededRng } from '../../engine/SeededRng';
import { pointInsideObstacles } from './roomGeometry';

const GRID_CELL = ARENA_CONFIG.tileSize;

export interface RoomProgressInfo {
  stageNumber: number;
  roomInStage: number;
  roomsInCurrentStage: number;
  isBossRoom: boolean;
  isLastRoomOfStage: boolean;
  isEliteRoom: boolean;
}

/**
 * Macro-cohesive dynamic aesthetic tied to the active Biome palette so stages transition
 * cleanly at ecosystem scale instead of snapping abruptly between unrelated themes room-by-room.
 */
export function pickDynamicMapAesthetic(
  biomeIndex: number,
  _shape: RoomShape,
  isBossRoom: boolean,
  isBonusRoom: boolean,
  rng: SeededRng,
): ResolvedAesthetic {
  const palette = BIOME_PALETTES[biomeIndex % BIOME_PALETTES.length];
  if (isBossRoom) {
    return palette.defaultAesthetic;
  }
  if (isBonusRoom) {
    return palette.secondaryAesthetic;
  }
  return rng.chance(0.7) ? palette.defaultAesthetic : palette.secondaryAesthetic;
}

/**
 * Long-run stage cadence: every stage spans 5 rooms (4 progression rooms + 1 Biome Boss finale).
 * Room 3 of each stage is the mid-stage Elite encounter.
 */
export function describeRoomProgress(roomNumber: number): RoomProgressInfo {
  const safeRoom = Math.max(1, Math.floor(roomNumber));
  const roomsPerStage = ARENA_CONFIG.roomsPerStage; // 5 (4 progression + 1 Boss)
  const stageNumber = Math.floor((safeRoom - 1) / roomsPerStage) + 1;
  const roomInStage = ((safeRoom - 1) % roomsPerStage) + 1;
  const isBossRoom = stageNumber % ARENA_CONFIG.stagesPerBoss === 0 && roomInStage === roomsPerStage;
  const isLastRoomOfStage = roomInStage === roomsPerStage;
  const isEliteRoom = !isBossRoom && roomInStage === 3;

  return {
    stageNumber,
    roomInStage,
    roomsInCurrentStage: roomsPerStage,
    isBossRoom,
    isLastRoomOfStage,
    isEliteRoom,
  };
}

export function validateRoomConnectivity(layout: RoomLayout): boolean {
  const wall = ARENA_CONFIG.wallThickness;
  const cols = Math.floor((layout.width - wall * 2) / GRID_CELL);
  const rows = Math.floor((layout.height - wall * 2) / GRID_CELL);
  const originX = wall;
  const originY = wall;

  const blocked = new Uint8Array(cols * rows);
  const idx = (c: number, r: number) => r * cols + c;
  const propSolids = (layout.tacticalPropSpawns ?? [])
    .filter((p) => p.kind === 'collapsible_pillar' || p.kind === 'destructible_barricade')
    .map((p) => ({ x: p.x - p.radius, y: p.y - p.radius, w: p.radius * 2, h: p.radius * 2 }));
  const allSolids = [...layout.wallBlocks, ...layout.obstacles, ...propSolids];

  // Zero tolerance: playerSpawn must never sit inside any solid wall block or obstacle
  if (pointInsideObstacles(layout.playerSpawn.x, layout.playerSpawn.y, 16, allSolids)) {
    return false;
  }

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const cellX = originX + c * GRID_CELL;
      const cellY = originY + r * GRID_CELL;
      const pad = 6;
      for (const obs of allSolids) {
        if (
          cellX + GRID_CELL - pad > obs.x &&
          cellX + pad < obs.x + obs.w &&
          cellY + GRID_CELL - pad > obs.y &&
          cellY + pad < obs.y + obs.h
        ) {
          blocked[idx(c, r)] = 1;
          break;
        }
      }
    }
  }

  const toCell = (pt: Vec2): [number, number] => [
    Math.max(0, Math.min(cols - 1, Math.floor((pt.x - originX) / GRID_CELL))),
    Math.max(0, Math.min(rows - 1, Math.floor((pt.y - originY) / GRID_CELL))),
  ];

  const [startC, startR] = toCell(layout.playerSpawn);
  if (blocked[idx(startC, startR)] === 1) return false;

  const visited = new Uint8Array(cols * rows);
  const queueC: number[] = [startC];
  const queueR: number[] = [startR];
  visited[idx(startC, startR)] = 1;

  const dirs = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ];

  let head = 0;
  while (head < queueC.length) {
    const c = queueC[head];
    const r = queueR[head];
    head += 1;

    for (const [dc, dr] of dirs) {
      const nc = c + dc;
      const nr = r + dr;
      if (nc < 0 || nc >= cols || nr < 0 || nr >= rows) continue;
      const nextIndex = idx(nc, nr);
      if (visited[nextIndex] || blocked[nextIndex]) continue;
      visited[nextIndex] = 1;
      queueC.push(nc);
      queueR.push(nr);
    }
  }

  const isReachable = (pt: Vec2, clearRadius: number): boolean => {
    if (pointInsideObstacles(pt.x, pt.y, clearRadius, allSolids)) return false;
    const [pc, pr] = toCell(pt);
    if (visited[idx(pc, pr)]) return true;
    // Allow 1-cell neighbor reachability when an entity sits near the bevel of a grid cell
    for (const [dc, dr] of dirs) {
      const nc = pc + dc;
      const nr = pr + dr;
      if (nc >= 0 && nc < cols && nr >= 0 && nr < rows && visited[idx(nc, nr)]) {
        return true;
      }
    }
    return false;
  };

  const gate = layout.exitGate;
  const exitPoint: Vec2 =
    gate.direction === 'north'
      ? { x: gate.x + gate.width * 0.5, y: originY + GRID_CELL * 0.6 }
      : gate.direction === 'south'
        ? { x: gate.x + gate.width * 0.5, y: layout.height - originY - GRID_CELL * 0.6 }
        : gate.direction === 'east'
          ? { x: layout.width - originX - GRID_CELL * 0.6, y: gate.y + gate.height * 0.5 }
          : { x: originX + GRID_CELL * 0.6, y: gate.y + gate.height * 0.5 };

  if (!isReachable(exitPoint, 16)) return false;

  for (const spawn of layout.enemySpawns) {
    if (!isReachable(spawn, 18)) return false;
  }

  for (const hz of layout.hazardSpawns) {
    if (!isReachable(hz, 16)) return false;
  }

  for (const tp of layout.tacticalPropSpawns ?? []) {
    const [pc, pr] = toCell(tp);
    const propReachable =
      visited[idx(pc, pr)] === 1 ||
      dirs.some(([dc, dr]) => {
        const nc = pc + dc;
        const nr = pr + dr;
        return nc >= 0 && nc < cols && nr >= 0 && nr < rows && visited[idx(nc, nr)] === 1;
      });
    if (!propReachable) return false;
  }

  if (layout.npc && !isReachable(layout.npc, 22)) return false;
  if (layout.weaponDrop && !isReachable(layout.weaponDrop, 20)) return false;

  return true;
}
