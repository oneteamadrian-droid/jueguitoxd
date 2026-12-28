import { useEffect, useSyncExternalStore } from 'react';
import {
  claimScreenText,
  getHudMode,
  getScreenTextOwner,
  type HudMode,
  type ScreenTextOwner,
  subscribeScreenClarity,
} from '../../systems/screenClarity';

export function useHudMode(): HudMode {
  return useSyncExternalStore(subscribeScreenClarity, getHudMode, getHudMode);
}

/** Asks for the single line of text while `wants` is true, and says whether this owner has it. */
export function useScreenText(owner: ScreenTextOwner, wants: boolean): boolean {
  useEffect(() => {
    claimScreenText(owner, wants);
    return () => claimScreenText(owner, false);
  }, [owner, wants]);
  const current = useSyncExternalStore(subscribeScreenClarity, getScreenTextOwner, getScreenTextOwner);
  return wants && (current === owner || current === null);
}
