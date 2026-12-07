export type ViewportMode = 'desktop' | 'mobile-landscape' | 'mobile-portrait';
export type ViewportOrientation = 'landscape' | 'portrait';
export type TouchOverride = 'auto' | 'force-on' | 'force-off';

export interface ViewportSignals {
  readonly width: number;
  readonly height: number;
  readonly coarsePointer: boolean;
  readonly hasTouchPoints: boolean;
  readonly touchOverride: TouchOverride;
}

export interface TouchControlMetrics {
  readonly stickSizePx: number;
  readonly knobSizePx: number;
  readonly stickRadiusPx: number;
  readonly actionButtonPx: number;
  readonly utilityButtonPx: number;
  readonly idleOpacity: number;
  readonly activeOpacity: number;
  readonly edgePaddingX: number;
  readonly edgePaddingBottom: number;
}

export interface MobileLayoutState {
  readonly width: number;
  readonly height: number;
  readonly orientation: ViewportOrientation;
  readonly isTouchMode: boolean;
  readonly mode: ViewportMode;
  readonly isMobileCompactHud: boolean;
  readonly isLowHeightOverlay: boolean;
  readonly hudTopBarHeightPx: number;
  readonly combatClearanceRatio: number;
  readonly touchMetrics: TouchControlMetrics;
}

/** Threshold below which overlays activate low-height landscape compact scrolling. */
export const LOW_HEIGHT_OVERLAY_MAX_PX = 430;

/** Minimum unobstructed combat viewport area required on mobile/touch layouts. */
export const MIN_MOBILE_COMBAT_CLEARANCE_RATIO = 0.75;

/**
 * Parses URL query override (`?touch=1` or `?touch=0`) without requiring DOM globals.
 */
export function parseTouchOverride(search: string): TouchOverride {
  if (!search) return 'auto';
  const params = new URLSearchParams(search);
  const raw = params.get('touch');
  if (raw === '1') return 'force-on';
  if (raw === '0') return 'force-off';
  return 'auto';
}

/**
 * Computes ergonomic touch control sizing for the active mobile mode.
 * Keeps targets comfortable (40-44px) while preserving open center combat space.
 */
export function computeTouchControlMetrics(
  mode: ViewportMode,
  width: number,
  height: number,
): TouchControlMetrics {
  if (mode === 'mobile-landscape') {
    const ultraShort = height <= 380 || width <= 700;
    const stickSizePx = ultraShort ? 84 : 92;
    const knobSizePx = ultraShort ? 34 : 38;
    return {
      stickSizePx,
      knobSizePx,
      stickRadiusPx: Math.round((stickSizePx - knobSizePx) * 0.5 + 8),
      actionButtonPx: ultraShort ? 40 : 42,
      utilityButtonPx: 40,
      idleOpacity: 0.56,
      activeOpacity: 0.94,
      edgePaddingX: ultraShort ? 10 : 14,
      edgePaddingBottom: ultraShort ? 8 : 10,
    };
  }

  if (mode === 'mobile-portrait') {
    const veryNarrow = width <= 360;
    const stickSizePx = veryNarrow ? 88 : 96;
    const knobSizePx = veryNarrow ? 36 : 40;
    return {
      stickSizePx,
      knobSizePx,
      stickRadiusPx: Math.round((stickSizePx - knobSizePx) * 0.5 + 8),
      actionButtonPx: veryNarrow ? 40 : 44,
      utilityButtonPx: 40,
      idleOpacity: 0.64,
      activeOpacity: 0.95,
      edgePaddingX: veryNarrow ? 10 : 14,
      edgePaddingBottom: 14,
    };
  }

  // Desktop fallback (never rendered when !isTouchMode)
  return {
    stickSizePx: 104,
    knobSizePx: 42,
    stickRadiusPx: 38,
    actionButtonPx: 44,
    utilityButtonPx: 42,
    idleOpacity: 0.72,
    activeOpacity: 0.96,
    edgePaddingX: 20,
    edgePaddingBottom: 20,
  };
}

/**
 * Estimates the fraction of the viewport area left unobstructed for combat on mobile layouts.
 * Accounts for the single-row translucent HUD strip + twin joysticks + action/utility clusters.
 */
export function estimateCombatClearanceRatio(
  width: number,
  height: number,
  mode: ViewportMode,
  hudTopBarHeightPx: number,
  metrics: TouchControlMetrics,
): number {
  const safeW = Math.max(1, width);
  const safeH = Math.max(1, height);
  const totalArea = safeW * safeH;

  if (mode === 'desktop') {
    return 1;
  }

  const topBarArea = safeW * hudTopBarHeightPx;
  const stickCircleArea = Math.PI * (metrics.stickSizePx * 0.5) * (metrics.stickSizePx * 0.5);
  // 2 joysticks + 4 right-side combat buttons (Q, C, Sword, Dash) + 3 left-side utility/swap buttons (Pause, TAB, Swap)
  const combatButtonsArea = 4 * metrics.actionButtonPx * metrics.actionButtonPx;
  const utilityButtonsArea = 3 * metrics.utilityButtonPx * metrics.utilityButtonPx;
  const controlsArea = stickCircleArea * 2 + combatButtonsArea + utilityButtonsArea;

  const occupied = Math.min(totalArea, topBarArea + controlsArea);
  return +Math.max(0, Math.min(1, 1 - occupied / totalArea)).toFixed(4);
}

/**
 * Pure, deterministic responsive layout classifier for desktop, mobile landscape, and mobile portrait.
 * Guarantees desktop (`?touch=0` or wide non-mobile viewport) stays completely untouched.
 */
export function computeMobileLayout(signals: ViewportSignals): MobileLayoutState {
  const width = Math.max(320, Math.round(signals.width));
  const height = Math.max(240, Math.round(signals.height));
  const orientation: ViewportOrientation = width > height ? 'landscape' : 'portrait';
  const isLowHeightOverlay = height <= LOW_HEIGHT_OVERLAY_MAX_PX;

  let isTouchMode = false;
  if (signals.touchOverride === 'force-on') {
    isTouchMode = true;
  } else if (signals.touchOverride === 'force-off') {
    isTouchMode = false;
  } else {
    const isCompactLandscape = orientation === 'landscape' && height <= 500 && width <= 1024;
    const isCompactPortrait = orientation === 'portrait' && width <= 820;
    const isTouchHandheld =
      (signals.coarsePointer && width <= 1180) ||
      (signals.hasTouchPoints && (width <= 1024 || height <= 560));
    isTouchMode = isCompactLandscape || isCompactPortrait || isTouchHandheld;
  }

  const mode: ViewportMode = !isTouchMode
    ? 'desktop'
    : orientation === 'landscape'
      ? 'mobile-landscape'
      : 'mobile-portrait';

  const isMobileCompactHud = mode !== 'desktop';
  const hudTopBarHeightPx =
    mode === 'mobile-landscape' ? 32 : mode === 'mobile-portrait' ? 36 : 0;
  const touchMetrics = computeTouchControlMetrics(mode, width, height);
  const combatClearanceRatio = estimateCombatClearanceRatio(
    width,
    height,
    mode,
    hudTopBarHeightPx,
    touchMetrics,
  );

  return {
    width,
    height,
    orientation,
    isTouchMode,
    mode,
    isMobileCompactHud,
    isLowHeightOverlay,
    hudTopBarHeightPx,
    combatClearanceRatio,
    touchMetrics,
  };
}
