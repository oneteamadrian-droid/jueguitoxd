import React, { useEffect, useRef, useState } from 'react';
import type { TitleActView } from '../../data/titleTable';
import {
  createFocusState,
  paintTitleLive,
  paintTitleStill,
  stepFocusState,
  TITLE_STAGE_H,
  TITLE_STAGE_W,
  type TableTraces,
  type TitleSceneState,
} from '../../renderer/title/titlePainting';
import type { TitleOptionId } from './titleMenu';

export type { TableTraces };

export interface MaraTableSceneProps {
  readonly view: TitleActView;
  readonly traces: TableTraces;
  readonly focus: TitleOptionId;
  readonly moving: boolean;
}

const MAX_DPR = 2;
const FRAME_MS = 1000 / 30;

interface BackingSize {
  readonly width: number;
  readonly height: number;
}

function measureBacking(el: HTMLElement | null): BackingSize {
  const dpr = Math.min(MAX_DPR, typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1);
  const cssW = el?.clientWidth || (typeof window !== 'undefined' ? window.innerWidth : TITLE_STAGE_W) || TITLE_STAGE_W;
  const cssH = el?.clientHeight || (typeof window !== 'undefined' ? window.innerHeight : TITLE_STAGE_H) || TITLE_STAGE_H;
  return {
    width: Math.max(1, Math.round(cssW * dpr)),
    height: Math.max(1, Math.round(cssH * dpr)),
  };
}

/** Mara's table painted on a cached still canvas plus a 30 fps live canvas. Nothing here is a button. */
export const MaraTableScene: React.FC<MaraTableSceneProps> = ({ view, traces, focus, moving }) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stillRef = useRef<HTMLCanvasElement | null>(null);
  const [size, setSize] = useState<BackingSize>(() => measureBacking(null));

  const sceneRef = useRef<TitleSceneState>({ view, traces });
  sceneRef.current = { view, traces };
  const focusRef = useRef<TitleOptionId>(focus);
  focusRef.current = focus;
  const movingRef = useRef(moving);
  movingRef.current = moving;
  const focusStateRef = useRef(createFocusState(focus));
  const clockRef = useRef(0);

  // Track viewport / container size changes (capped to devicePixelRatio 2).
  useEffect(() => {
    const el = containerRef.current;
    const sync = (): void => {
      const next = measureBacking(el);
      setSize((prev) => (prev.width === next.width && prev.height === next.height ? prev : next));
    };
    sync();
    if (el && typeof ResizeObserver !== 'undefined') {
      const observer = new ResizeObserver(sync);
      observer.observe(el);
      return () => observer.disconnect();
    }
    window.addEventListener('resize', sync);
    return () => window.removeEventListener('resize', sync);
  }, []);

  // Repaint the cached `still` canvas ONLY when act, traces or backing size change.
  useEffect(() => {
    const liveCanvas = canvasRef.current;
    if (!liveCanvas) return;
    if (liveCanvas.width !== size.width || liveCanvas.height !== size.height) {
      liveCanvas.width = size.width;
      liveCanvas.height = size.height;
    }
    let still = stillRef.current;
    if (!still) {
      still = document.createElement('canvas');
      stillRef.current = still;
    }
    if (still.width !== size.width || still.height !== size.height) {
      still.width = size.width;
      still.height = size.height;
    }
    const state: TitleSceneState = { view, traces };
    paintTitleStill(still, state);

    const ctx = liveCanvas.getContext('2d');
    if (!ctx) return;
    if (!movingRef.current) {
      stepFocusState(focusStateRef.current, focusRef.current, 0, true);
      paintTitleLive(ctx, still, state, { clock: 0, weights: focusStateRef.current.eased });
    } else {
      paintTitleLive(ctx, still, state, { clock: clockRef.current, weights: focusStateRef.current.eased });
    }
  }, [view.id, view.litWindows, traces.plates, traces.corrections, traces.hotCoffee, size.width, size.height]);

  // With reduced motion (`moving === false`), repaint a single live frame when `focus` changes.
  useEffect(() => {
    if (moving) return;
    const still = stillRef.current;
    const ctx = canvasRef.current?.getContext('2d');
    if (!still || !ctx) return;
    stepFocusState(focusStateRef.current, focus, 0, true);
    paintTitleLive(ctx, still, sceneRef.current, { clock: 0, weights: focusStateRef.current.eased });
  }, [focus, moving]);

  // Live animation loop: capped at 30 fps, stops on unmount or when `document.hidden`.
  useEffect(() => {
    if (!moving) return undefined;
    let rafId = 0;
    let lastPaintAt = 0;
    let lastStepAt = 0;

    const tick = (now: number): void => {
      rafId = 0;
      if (document.hidden) return;
      if (lastPaintAt !== 0 && now - lastPaintAt < FRAME_MS - 0.5) {
        rafId = window.requestAnimationFrame(tick);
        return;
      }
      const dtSec = lastStepAt === 0 ? 0 : Math.min(0.1, Math.max(0, (now - lastStepAt) / 1000));
      lastStepAt = now;
      lastPaintAt = now;
      clockRef.current += dtSec;

      stepFocusState(focusStateRef.current, focusRef.current, dtSec, false);
      const still = stillRef.current;
      const ctx = canvasRef.current?.getContext('2d');
      if (still && ctx) {
        paintTitleLive(ctx, still, sceneRef.current, {
          clock: clockRef.current,
          weights: focusStateRef.current.eased,
        });
      }
      rafId = window.requestAnimationFrame(tick);
    };

    const start = (): void => {
      if (rafId !== 0 || document.hidden) return;
      lastStepAt = 0;
      lastPaintAt = 0;
      rafId = window.requestAnimationFrame(tick);
    };

    const onVisibility = (): void => {
      if (document.hidden) {
        if (rafId !== 0) {
          window.cancelAnimationFrame(rafId);
          rafId = 0;
        }
      } else {
        start();
      }
    };

    document.addEventListener('visibilitychange', onVisibility);
    start();
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      if (rafId !== 0) window.cancelAnimationFrame(rafId);
    };
  }, [moving]);

  return (
    <div ref={containerRef} className="absolute inset-0 w-full h-full overflow-hidden" aria-hidden="true">
      <canvas ref={canvasRef} className="block w-full h-full" />
    </div>
  );
};
