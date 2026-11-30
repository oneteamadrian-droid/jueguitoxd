import type { PickupEntity } from '../core/types';

export function createPickup(
  id: number,
  kind: 'vitality' | 'shard',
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
    radius: kind === 'vitality' ? 11 : 9,
    value,
    life: 16,
    bobPhase: (id * 1.37) % (Math.PI * 2),
  };
}
