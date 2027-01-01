/** The own build of each one in the squad. The host runs everybody, and nobody fights with somebody else's numbers. */
import type { RpgProfileV4 } from '../../data/rpgCore';
import type { SquadLoadoutSnapshot } from '../net/netTypes';
import type { PlayerEntity } from '../types';
import type { World } from '../World';
import { hydrateRpgProfileFromLoadout } from './squadLoadout';

const hydrated = new WeakMap<SquadLoadoutSnapshot, RpgProfileV4>();

export function profileOf(world: World, player: Pick<PlayerEntity, 'slot'>): RpgProfileV4 {
  if (player.slot === world.localSlot) return world.rpgProfile;
  const loadout = world.squadRoster.find((seat) => seat.slot === player.slot)?.loadout;
  if (!loadout) return world.rpgProfile;
  let profile = hydrated.get(loadout);
  if (!profile) hydrated.set(loadout, (profile = hydrateRpgProfileFromLoadout(loadout, world.rpgProfile)));
  return profile;
}
