import { BIOME_PALETTES } from '../../data/biomes';
import { SHAPE_AESTHETIC_BIAS } from '../../data/roomTemplates';
import { ARENA_CONFIG } from '../config';
import type { ResolvedAesthetic, RoomLayout, RoomShape, Vec2 } from '../types';
import { SeededRng } from '../../engine/SeededRng';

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
 * Dynamic aesthetic driven strictly by the Biome + Procedural Map Generation (room shape + seed).
 */
export function pickDynamicMapAesthetic(
  biomeIndex: number,
  shape: RoomShape,
  isBossRoom: boolean,
  isBonusRoom: boolean,
  rng: SeededRng,
): ResolvedAesthetic {
  const palette = BIOME_PALETTES[biomeIndex % BIOME_PALETTES.length];
  if (isBossRoom) {
    return palette.defaultAesthetic;
  }
  if (isBonusRoom) {
    return rng.chance(0.5) ? palette.secondaryAesthetic : 'gothic';
  }
  const roll = rng.next();
  if (roll < 0.5) return palette.defaultAesthetic;
  if (roll < 0.82) return palette.secondaryAesthetic;
  return SHAPE_AESTHETIC_BIAS[shape];
}

export function describeRoomProgress(roomNumber: number): RoomProgressInfo {
  const safeRoom = Math.max(1, Math.floor(roomNumber));
  const roomsPerNormal = ARENA_CONFIG.roomsPerStage; // 4
  const roomsPerBossStage = roomsPerNormal + 1; // 5
  const cycleLen = roomsPerNormal * 2 + roomsPerBossStage; // 13 rooms per 3 stages

  const cycleIdx = Math.floor((safeRoom - 1) / cycleLen);
  const inCycle = (safeRoom - 1) % cycleLen;

  let stageOffset = 0;
  let roomInStage = 1;
  let roomsInCurrentStage: number = roomsPerNormal;

  if (inCycle < roomsPerNormal) {
    stageOffset = 0;
    roomInStage = inCycle + 1;
    roomsInCurrentStage = roomsPerNormal;
  } else if (inCycle < roomsPerNormal * 2) {
    stageOffset = 1;
    roomInStage = inCycle - roomsPerNormal + 1;
    roomsInCurrentStage = roomsPerNormal;
  } else {
    stageOffset = 2;
    roomInStage = inCycle - roomsPerNormal * 2 + 1;
    roomsInCurrentStage = roomsPerBossStage;
  }

  const stageNumber = cycleIdx * ARENA_CONFIG.stagesPerBoss + stageOffset + 1;
  const isBossRoom = roomsInCurrentStage === roomsPerBossStage && roomInStage === roomsPerBossStage;
  const isLastRoomOfStage = roomInStage === roomsInCurrentStage;
  const isEliteRoom = !isBossRoom && safeRoom % 3 === 0;

  return {
    stageNumber,
    roomInStage,
    roomsInCurrentStage,
    isBossRoom,
    isLastRoomOfStage,
    isEliteRoom,
  };
}

export function validateRoomConnectivity(layout: RoomLayout): boolean {
  const cols = Math.floor((layout.width - ARENA_CONFIG.wallThickness * 2) / GRID_CELL);
  const rows = Math.floor((layout.height - ARENA_CONFIG.wallThickness * 2) / GRID_CELL);
  const originX = ARENA_CONFIG.wallThickness;
  const originY = ARENA_CONFIG.wallThickness;

  const blocked = new Uint8Array(cols * rows);
  const idx = (c: number, r: number) => r * cols + c;
  const allSolids = [...layout.wallBlocks, ...layout.obstacles];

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

  const gate = layout.exitGate;
  const exitPoint: Vec2 =
    gate.direction === 'north'
      ? { x: gate.x + gate.width * 0.5, y: originY + GRID_CELL * 0.6 }
      : gate.direction === 'south'
        ? { x: gate.x + gate.width * 0.5, y: layout.height - originY - GRID_CELL * 0.6 }
        : gate.direction === 'east'
          ? { x: layout.width - originX - GRID_CELL * 0.6, y: gate.y + gate.height * 0.5 }
          : { x: originX + GRID_CELL * 0.6, y: gate.y + gate.height * 0.5 };

  const [exitC, exitR] = toCell(exitPoint);
  if (!visited[idx(exitC, exitR)]) return false;

  for (const spawn of layout.enemySpawns) {
    const [sc, sr] = toCell(spawn);
    if (!visited[idx(sc, sr)]) return false;
  }

  return true;
}
