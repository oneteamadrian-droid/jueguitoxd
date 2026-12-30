/** The way on from an interlude: the outing goes into the act with the same body, weapons and relics. */
import type { World } from '../../core/World';

const requested = new WeakSet<World>();

export const requestInterludeExit = (world: World): void => void requested.add(world);

/** The controller asks at each step whether to go on to the act. */
export const takeInterludeExit = (world: World): boolean => requested.delete(world);
