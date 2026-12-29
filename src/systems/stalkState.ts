/** Readers of the dark room of Act 1. The scene itself is in `stalkRoom.ts`. */
import type { World } from '../core/World';
import { isRoomPacified } from './corpseRising';

/** The room without lamps (host/solo authoritative; clients receive mirrored darkness). */
export function isStalkRoom(world: World): boolean {
  return (
    world.netRole !== 'client' &&
    world.room.lightKind === 'oscura' &&
    !world.room.isBossRoom &&
    !world.room.isBonusRoom
  );
}

/** The dark room while somebody is still in there. */
export function isStalkHunt(world: World): boolean {
  return isStalkRoom(world) && !isRoomPacified(world);
}
