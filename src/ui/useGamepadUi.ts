import { type RefObject, useEffect, useRef, useState } from 'react';
import { registerModalNav } from '../engine/input/gamepadNavigation';
import { attachGlobalInputDeviceListeners, globalInputDeviceTracker } from '../engine/input/inputDeviceTracker';
import type { InputGlyphMode } from '../systems/diegeticOnboarding';

/** Lets a pad walk a panel for as long as it is on screen. The ref goes on the element that holds its controls. */
export function useModalNav<T extends HTMLElement = HTMLDivElement>(
  id: string,
  onClose: () => void,
  { enabled = true, onTabSwitch }: { enabled?: boolean; onTabSwitch?: (dir: -1 | 1) => void } = {},
): RefObject<T | null> {
  const containerRef = useRef<T | null>(null);
  const latest = useRef({ onClose, onTabSwitch });
  latest.current = { onClose, onTabSwitch };
  useEffect(() => {
    if (!enabled) return undefined;
    return registerModalNav({
      id,
      getContainer: () => containerRef.current,
      onClose: () => latest.current.onClose(),
      onTabSwitch: (dir) => latest.current.onTabSwitch?.(dir),
    });
  }, [id, enabled]);
  return containerRef;
}

/** The tab `dir` steps away, going round. */
export function stepTab<T>(tabs: readonly T[], current: T, dir: -1 | 1): T {
  return tabs[(tabs.indexOf(current) + dir + tabs.length) % tabs.length];
}

/** The glyphs of whatever player 1 touched last. */
export function useInputGlyphMode(): InputGlyphMode {
  const [mode, setMode] = useState<InputGlyphMode>(() => globalInputDeviceTracker.getGlyphMode());
  useEffect(() => {
    const detach = attachGlobalInputDeviceListeners();
    const unsubscribe = globalInputDeviceTracker.subscribe(() => setMode(globalInputDeviceTracker.getGlyphMode()));
    return () => {
      unsubscribe();
      detach();
    };
  }, []);
  return mode;
}
