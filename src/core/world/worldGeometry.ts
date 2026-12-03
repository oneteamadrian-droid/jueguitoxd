import { ARENA_CONFIG } from '../config';
import type { RoomLayout } from '../types';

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

export function clampEntityToArena(
  entity: { x: number; y: number; radius: number },
  room: RoomLayout,
): boolean {
  const minX = ARENA_CONFIG.wallThickness + entity.radius;
  const maxX = room.width - ARENA_CONFIG.wallThickness - entity.radius;
  const minY = ARENA_CONFIG.wallThickness + entity.radius;
  const maxY = room.height - ARENA_CONFIG.wallThickness - entity.radius;

  const gate = room.exitGate;
  const inNorthDoor =
    gate.unlocked &&
    gate.direction === 'north' &&
    entity.x > gate.x + entity.radius * 0.4 &&
    entity.x < gate.x + gate.width - entity.radius * 0.4;
  const inSouthDoor =
    gate.unlocked &&
    gate.direction === 'south' &&
    entity.x > gate.x + entity.radius * 0.4 &&
    entity.x < gate.x + gate.width - entity.radius * 0.4;
  const inEastDoor =
    gate.unlocked &&
    gate.direction === 'east' &&
    entity.y > gate.y + entity.radius * 0.4 &&
    entity.y < gate.y + gate.height - entity.radius * 0.4;
  const inWestDoor =
    gate.unlocked &&
    gate.direction === 'west' &&
    entity.y > gate.y + entity.radius * 0.4 &&
    entity.y < gate.y + gate.height - entity.radius * 0.4;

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
