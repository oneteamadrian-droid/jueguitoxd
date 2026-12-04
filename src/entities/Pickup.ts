import type { PickupEntity } from '../core/types';
import { SeededRng } from '../engine/SeededRng';

export function createPickup(
  id: number,
  kind: 'vitality' | 'shard' | 'mana',
  x: number,
  y: number,
  vx: number,
  vy: number,
  value: number,
): PickupEntity {
  return {
    id,
    kind,
    x,
    y,
    vx,
    vy,
    radius: kind === 'vitality' ? 11 : kind === 'mana' ? 10 : 8.5,
    value,
    life: 16,
    bobPhase: new SeededRng(`pickup:${id}`).range(0, Math.PI * 2),
  };
}
