/**
 * Light of the Rift, shared by every renderer through the pooled light list: the lamps of a Rift room beat twice
 * when somebody walks in, and each beating body lights the floor under it so it can be found in the dark.
 */
import type { World } from '../../core/World';
import type { RoomLayout } from '../../core/types';
import { getRiftPreWarningState } from '../../core/world/riftRoom';
import { CORPSE_RULES } from '../../data/levantados';
import { ELEMENTAL_LIGHT_HEX } from '../../data/visualPalette';
import { evaluateRiftDoubleBeat } from '../../systems/activeReload';
import type { DynamicLightCategory } from '../rendererContract';
import type { PooledDynamicLightBuffer } from './lightingLayer';

/** The entry wipe has to be over before the first beat. */
const ENTRY_DELAY_SEC = 0.6;
const ENTRY_BEATS_SEC = 2;
const ENTRY_ALPHA = 0.34;

type WriteLight = (
  pool: PooledDynamicLightBuffer, x: number, y: number, radius: number, color: string, alpha: number,
  priority: number, category: DynamicLightCategory,
) => void;

/** Renderer clock when each room was first seen. Kept here because guests do not share the host's room clock. */
const enteredAt = new WeakMap<RoomLayout, number>();

/** Extra alpha of the lamps, 0 except during the two beats after entering a Rift room. */
export function readRiftEntryPulse(world: World, clock: number): number {
  const entered = enteredAt.get(world.room);
  if (entered === undefined || clock < entered) {
    enteredAt.set(world.room, clock);
    return 0;
  }
  const t = clock - entered - ENTRY_DELAY_SEC;
  const warning = getRiftPreWarningState(world);
  if (t < 0 || t > ENTRY_BEATS_SEC || !warning.lampDoubleBeat) return 0;
  return evaluateRiftDoubleBeat(Math.min(0.999, t / ENTRY_BEATS_SEC)) * ENTRY_ALPHA * warning.intensity;
}

export function injectCorpseLightsPooled(world: World, pool: PooledDynamicLightBuffer, write: WriteLight): void {
  for (const c of world.runtime.risingCorpses) {
    const beat = evaluateRiftDoubleBeat(c.elapsed / CORPSE_RULES.beatSec);
    write(pool, c.x, c.y, c.radius + 44, ELEMENTAL_LIGHT_HEX.void, 0.07 + beat * 0.11, 65, 'station');
  }
}
