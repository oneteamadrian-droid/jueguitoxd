/** Readers of the bright duel rooms of Act 1. The scene itself is in `duelRoom.ts`. */
import type { World } from '../core/World';
import { isWaitingDuelist } from '../data/duelRoom';

/** A booked duel room of Act 1, solo only. */
export function isDuelRoom(world: World): boolean {
  if (world.netRole !== 'solo' || world.players.length !== 1 || world.room.isBossRoom || world.room.isBonusRoom) {
    return false;
  }
  const g = world.runtime.stageGraph;
  return g?.nodes[g.currentNodeId]?.encounterKind === 'duelo';
}

/** True while at least one living duelist is still standing in silence. */
export function isDuelWaiting(world: World): boolean {
  return isDuelRoom(world) && world.enemies.some((e) => isWaitingDuelist(e));
}
