/** The cures of the squad, for the scenes that ask for one or give one. */
import type { World } from '../../core/World';
import { getPlayerMedkitState, refillPlayerMedkits } from '../medkitSystem';

export const giveCures = (world: World): void => world.livingPlayers().forEach((p) => refillPlayerMedkits(world, p, 1, 'supply_cache'));

/** Of the whole squad, whoever has most gives one. */
export function spendCure(world: World): void {
  const [giver] = [...world.livingPlayers()].map((p) => getPlayerMedkitState(world, p)).sort((a, b) => b.charges - a.charges);
  if (giver && giver.charges > 0) giver.charges -= 1;
}

export const hasCure = (world: World): boolean => world.livingPlayers().some((p) => getPlayerMedkitState(world, p).charges > 0);
