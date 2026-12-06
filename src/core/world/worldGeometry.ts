import { ARENA_CONFIG } from '../config';
import { pointInsideObstacles } from '../room/roomGeometry';
import type { RoomLayout, Vec2 } from '../types';

export function findSafeArenaPosition(
  room: RoomLayout,
  x: number,
  y: number,
  radius = 20,
  fallback?: Vec2,
): Vec2 {
  const wall = ARENA_CONFIG.wallThickness;
  const margin = wall + Math.max(8, radius + 8);
  const minX = Math.min(margin, room.width * 0.5);
  const maxX = Math.max(minX, room.width - margin);
  const minY = Math.min(margin, room.height * 0.5);
  const maxY = Math.max(minY, room.height - margin);

  const rawX = Number.isFinite(x) ? x : room.width * 0.5;
  const rawY = Number.isFinite(y) ? y : room.height * 0.5;
  const cx = Math.max(minX, Math.min(maxX, rawX));
  const cy = Math.max(minY, Math.min(maxY, rawY));
  const solids = [...room.wallBlocks, ...room.obstacles];
  const clearR = Math.max(8, radius + 4);

  if (!pointInsideObstacles(cx, cy, clearR, solids)) {
    return { x: cx, y: cy };
  }

  for (const dist of [36, 72, 108, 144, 180]) {
    for (let k = 0; k < 8; k++) {
      const a = (k * Math.PI) / 4;
      const tx = Math.max(minX, Math.min(maxX, cx + Math.cos(a) * dist));
      const ty = Math.max(minY, Math.min(maxY, cy + Math.sin(a) * dist));
      if (!pointInsideObstacles(tx, ty, clearR, solids)) {
        return { x: tx, y: ty };
      }
    }
  }

  if (fallback && Number.isFinite(fallback.x) && Number.isFinite(fallback.y)) {
    const fx = Math.max(minX, Math.min(maxX, fallback.x));
    const fy = Math.max(minY, Math.min(maxY, fallback.y));
    if (!pointInsideObstacles(fx, fy, clearR, solids)) {
      return { x: fx, y: fy };
    }
  }

  for (let i = 0; i < room.enemySpawns.length; i++) {
    const sp = room.enemySpawns[i];
    if (!pointInsideObstacles(sp.x, sp.y, clearR, solids)) {
      return { x: sp.x, y: sp.y };
    }
  }

  if (!pointInsideObstacles(room.playerSpawn.x, room.playerSpawn.y, clearR, solids)) {
    return { x: room.playerSpawn.x, y: room.playerSpawn.y };
  }

  return { x: room.width * 0.5, y: room.height * 0.5 };
}

export function resolveCircleVsRect(
  entity: { x: number; y: number; radius: number },
  rect: { x: number; y: number; w: number; h: number },
): boolean {
  const closestX = Math.max(rect.x, Math.min(entity.x, rect.x + rect.w));
  const closestY = Math.max(rect.y, Math.min(entity.y, rect.y + rect.h));
  const dx = entity.x - closestX;
  const dy = entity.y - closestY;
  const distSq = dx * dx + dy * dy;
  const r = entity.radius;

  if (distSq >= r * r) return false;

  if (distSq > 0.0001) {
    const dist = Math.sqrt(distSq);
    const overlap = r - dist;
    entity.x += (dx / dist) * overlap;
    entity.y += (dy / dist) * overlap;
  } else {
    const left = entity.x - rect.x;
    const right = rect.x + rect.w - entity.x;
    const top = entity.y - rect.y;
    const bottom = rect.y + rect.h - entity.y;
    const m = Math.min(left, right, top, bottom);
    if (m === left) entity.x = rect.x - r;
    else if (m === right) entity.x = rect.x + rect.w + r;
    else if (m === top) entity.y = rect.y - r;
    else entity.y = rect.y + rect.h + r;
  }
  return true;
}

export function resolveCircleVsCircle(
  entity: { x: number; y: number; radius: number },
  other: { x: number; y: number; radius: number },
): boolean {
  const dx = entity.x - other.x;
  const dy = entity.y - other.y;
  const minDist = entity.radius + other.radius;
  const distSq = dx * dx + dy * dy;
  if (distSq >= minDist * minDist) return false;
  const dist = Math.sqrt(distSq) || 0.01;
  const overlap = minDist - dist;
  entity.x += (dx / dist) * overlap;
  entity.y += (dy / dist) * overlap;
  return true;
}

function isInDoorwayOpening(
  entity: { x: number; y: number; radius: number },
  door: { direction: string; x: number; y: number; width: number; height: number },
  dir: 'north' | 'south' | 'east' | 'west',
): boolean {
  if (door.direction !== dir) return false;
  if (dir === 'north' || dir === 'south') {
    return entity.x > door.x + entity.radius * 0.4 && entity.x < door.x + door.width - entity.radius * 0.4;
  }
  return entity.y > door.y + entity.radius * 0.4 && entity.y < door.y + door.height - entity.radius * 0.4;
}

export function clampEntityToArena(
  entity: { x: number; y: number; radius: number },
  room: RoomLayout,
): boolean {
  const minX = ARENA_CONFIG.wallThickness + entity.radius;
  const maxX = room.width - ARENA_CONFIG.wallThickness - entity.radius;
  const minY = ARENA_CONFIG.wallThickness + entity.radius;
  const maxY = room.height - ARENA_CONFIG.wallThickness - entity.radius;

  const unlocked = room.exitGate.unlocked;
  const doors = room.routeDoors ?? [];
  const matchesDoor = (dir: 'north' | 'south' | 'east' | 'west'): boolean =>
    unlocked &&
    (isInDoorwayOpening(entity, room.exitGate, dir) ||
      doors.some((d) => isInDoorwayOpening(entity, d, dir)));

  const inNorthDoor = matchesDoor('north');
  const inSouthDoor = matchesDoor('south');
  const inEastDoor = matchesDoor('east');
  const inWestDoor = matchesDoor('west');

  let hit = false;
  if (!inWestDoor && entity.x < minX) {
    entity.x = minX;
    hit = true;
  } else if (inWestDoor && entity.x < entity.radius) {
    entity.x = entity.radius;
  }

  if (!inEastDoor && entity.x > maxX) {
    entity.x = maxX;
    hit = true;
  } else if (inEastDoor && entity.x > room.width - entity.radius) {
    entity.x = room.width - entity.radius;
  }

  if (!inNorthDoor && entity.y < minY) {
    entity.y = minY;
    hit = true;
  } else if (inNorthDoor && entity.y < entity.radius) {
    entity.y = entity.radius;
  }

  if (!inSouthDoor && entity.y > maxY) {
    entity.y = maxY;
    hit = true;
  } else if (inSouthDoor && entity.y > room.height - entity.radius) {
    entity.y = room.height - entity.radius;
  }

  return hit;
}
