import type { PlayerEntity } from '../core/types';
import type { World } from '../core/World';
import {
  dispatchGoldPickupRelics,
  dispatchMeleeDeflectRelics,
  dispatchPlayerDashRelics,
  dispatchRoomClearedRelics,
  dispatchRoomEnterRelics,
} from './relics/relicHookRegistry';

/**
 * Dash hooks (Relics 1.0 + tag synergies + Relics 2.0 dash & Anchor rules) via RelicHookRegistry.
 */
export function onPlayerDashRelics(
  world: World,
  player: PlayerEntity,
  dirX: number,
  dirY: number,
): void {
  dispatchPlayerDashRelics(world, player, dirX, dirY);
}

/**
 * Melee parry hook dispatched via RelicHookRegistry.
 */
export function onMeleeDeflectRelics(
  world: World,
  player: PlayerEntity,
  deflectedCount: number,
): void {
  dispatchMeleeDeflectRelics(world, player, deflectedCount);
}

/**
 * Gold pickup hook dispatched via RelicHookRegistry.
 */
export function onGoldPickupRelics(
  world: World,
  player: PlayerEntity,
  originX: number,
  originY: number,
): void {
  dispatchGoldPickupRelics(world, player, originX, originY);
}

/**
 * Room clear hook dispatched via RelicHookRegistry.
 */
export function onRoomClearedRelics(world: World): void {
  dispatchRoomClearedRelics(world);
}

/**
 * Called upon entering a new combat room; dispatched via RelicHookRegistry.
 */
export function activatePendingRoomEcho(world: World): void {
  dispatchRoomEnterRelics(world);
}
