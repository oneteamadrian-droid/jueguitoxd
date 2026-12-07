import { useEffect, useState } from 'react';
import {
  computeMobileLayout,
  parseTouchOverride,
  type MobileLayoutState,
} from './viewportLayout';

function readCurrentLayout(): MobileLayoutState {
  if (typeof window === 'undefined') {
    return computeMobileLayout({
      width: 1280,
      height: 720,
      coarsePointer: false,
      hasTouchPoints: false,
      touchOverride: 'auto',
    });
  }

  const vv = window.visualViewport;
  const width = vv ? Math.round(vv.width) : window.innerWidth;
  const height = vv ? Math.round(vv.height) : window.innerHeight;
  const coarsePointer = window.matchMedia?.('(pointer: coarse)').matches ?? false;
  const hasTouchPoints = 'ontouchstart' in window || (navigator.maxTouchPoints ?? 0) > 0;
  const touchOverride = parseTouchOverride(window.location.search);

  return computeMobileLayout({
    width,
    height,
    coarsePointer,
    hasTouchPoints,
    touchOverride,
  });
}

/**
 * Tracks viewport size, orientation, safe visualViewport changes, and touch capability.
 * Keeps desktop mode completely untouched on wide viewports or when `?touch=0` is set.
 */
export function useMobileViewport(): MobileLayoutState {
  const [layout, setLayout] = useState<MobileLayoutState>(() => readCurrentLayout());

  useEffect(() => {
    let rafId: number | null = null;
    const sync = () => {
      setLayout((prev) => {
        const next = readCurrentLayout();
        if (
          prev.width === next.width &&
          prev.height === next.height &&
          prev.mode === next.mode &&
          prev.isTouchMode === next.isTouchMode &&
          prev.isLowHeightOverlay === next.isLowHeightOverlay
        ) {
          return prev;
        }
        return next;
      });
    };

    const handleOrientation = () => {
      sync();
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      rafId = window.requestAnimationFrame(() => {
        rafId = null;
        sync();
      });
    };

    const mql = window.matchMedia?.('(pointer: coarse)');
    window.addEventListener('resize', sync);
    window.addEventListener('orientationchange', handleOrientation);
    window.visualViewport?.addEventListener('resize', sync);
    mql?.addEventListener?.('change', sync);

    return () => {
      window.removeEventListener('resize', sync);
      window.removeEventListener('orientationchange', handleOrientation);
      window.visualViewport?.removeEventListener('resize', sync);
      mql?.removeEventListener?.('change', sync);
      if (rafId !== null) window.cancelAnimationFrame(rafId);
    };
  }, []);

  return layout;
}
