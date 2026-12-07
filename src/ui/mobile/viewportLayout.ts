export type ViewportMode = 'desktop' | 'mobile-landscape' | 'mobile-portrait';
export type ViewportOrientation = 'landscape' | 'portrait';
export type TouchOverride = 'auto' | 'force-on' | 'force-off';
export type TitleLayoutMode = 'landscape-compact' | 'desktop-two-col' | 'stacked';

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
  readonly actionGapPx: number;
  readonly clusterStickGapPx: number;
  readonly utilityGapPx: number;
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
  readonly titleLayoutMode: TitleLayoutMode;
  readonly isMobileCompactHud: boolean;
  readonly isLowHeightOverlay: boolean;
  readonly hudTopBarHeightPx: number;
  readonly combatClearanceRatio: number;
  readonly touchMetrics: TouchControlMetrics;
}

export interface RectBox {
  readonly left: number;
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
}

export interface TouchClusterGeometry {
  readonly moveStick: RectBox;
  readonly aimStick: RectBox;
  readonly utilityCluster: RectBox;
  readonly actionButtons: {
    readonly classSkill: RectBox;
    readonly pulse: RectBox;
    readonly melee: RectBox;
    readonly dash: RectBox;
  };
  readonly centerCorridorWidthPx: number;
  readonly topClearancePx: number;
  readonly minRightClusterGapPx: number;
  readonly hasAnyOverlap: boolean;
}

/** Threshold below which overlays activate low-height landscape compact layout & scrolling. */
export const LOW_HEIGHT_OVERLAY_MAX_PX = 500;

/** Minimum comfortable touch target size (HIG / WCAG ergonomic floor). */
export const MIN_TOUCH_TARGET_PX = 44;

/** Minimum edge-to-edge gap between buttons in the right combat cluster. */
export const MIN_ACTION_GAP_PX = 8;

/** Minimum edge-to-edge gap between the 2x2 action cluster and the aim/fire stick. */
export const MIN_CLUSTER_STICK_GAP_PX = 12;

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
 * Classifies the title screen layout matching the CSS media queries in `mobileLayout.css`.
 */
export function computeTitleLayoutMode(width: number, height: number): TitleLayoutMode {
  if (height <= LOW_HEIGHT_OVERLAY_MAX_PX && width >= 560) {
    return 'landscape-compact';
  }
  if (width >= 960 && height > LOW_HEIGHT_OVERLAY_MAX_PX) {
    return 'desktop-two-col';
  }
  return 'stacked';
}

/**
 * Computes ergonomic touch control sizing for the active mobile mode.
 * Guarantees comfortable >= 44px touch targets with crisp separation and open center combat space.
 */
export function computeTouchControlMetrics(
  mode: ViewportMode,
  width: number,
  height: number,
): TouchControlMetrics {
  if (mode === 'mobile-landscape') {
    const ultraShort = height <= 390 || width <= 700;
    const stickSizePx = ultraShort ? 84 : 94;
    const knobSizePx = ultraShort ? 34 : 38;
    return {
      stickSizePx,
      knobSizePx,
      stickRadiusPx: Math.round((stickSizePx - knobSizePx) * 0.5 + 8),
      actionButtonPx: ultraShort ? 44 : 46,
      utilityButtonPx: 44,
      actionGapPx: ultraShort ? 10 : 12,
      clusterStickGapPx: ultraShort ? 14 : 18,
      utilityGapPx: 8,
      idleOpacity: 0.56,
      activeOpacity: 0.94,
      edgePaddingX: ultraShort ? 10 : 14,
      edgePaddingBottom: ultraShort ? 8 : 12,
    };
  }

  if (mode === 'mobile-portrait') {
    const veryNarrow = width <= 360;
    const stickSizePx = veryNarrow ? 86 : 96;
    const knobSizePx = veryNarrow ? 34 : 40;
    return {
      stickSizePx,
      knobSizePx,
      stickRadiusPx: Math.round((stickSizePx - knobSizePx) * 0.5 + 8),
      actionButtonPx: 44,
      utilityButtonPx: 44,
      actionGapPx: veryNarrow ? 8 : 10,
      clusterStickGapPx: veryNarrow ? 12 : 14,
      utilityGapPx: 8,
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
    utilityButtonPx: 44,
    actionGapPx: 10,
    clusterStickGapPx: 16,
    utilityGapPx: 8,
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
  // 2 joysticks + 4 right-side circular combat buttons (Q, C, Sword, Dash) + 3 left utility buttons
  const actionCircleArea = Math.PI * (metrics.actionButtonPx * 0.5) * (metrics.actionButtonPx * 0.5);
  const combatButtonsArea = 4 * actionCircleArea;
  const utilityButtonsArea = 3 * metrics.utilityButtonPx * metrics.utilityButtonPx;
  const controlsArea = stickCircleArea * 2 + combatButtonsArea + utilityButtonsArea;

  const occupied = Math.min(totalArea, topBarArea + controlsArea);
  return +Math.max(0, Math.min(1, 1 - occupied / totalArea)).toFixed(4);
}

function rectsOverlap(a: RectBox, b: RectBox): boolean {
  return a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
}

function rectGapPx(a: RectBox, b: RectBox): number {
  const dx = Math.max(0, Math.max(a.left - b.right, b.left - a.right));
  const dy = Math.max(0, Math.max(a.top - b.bottom, b.top - a.bottom));
  if (dx === 0 && dy === 0) return 0;
  return dx > 0 && dy > 0 ? Math.hypot(dx, dy) : Math.max(dx, dy);
}

/**
 * Pure deterministic bounding-box model of `TouchControls` + `TouchActionCluster`,
 * used to verify zero overlaps and generous separation across narrow landscape & portrait phones.
 */
export function computeTouchClusterGeometry(
  layout: MobileLayoutState,
  safeInsets: { left?: number; right?: number; top?: number; bottom?: number } = {},
): TouchClusterGeometry {
  const m = layout.touchMetrics;
  const padL = Math.max(m.edgePaddingX, safeInsets.left ?? 0);
  const padR = Math.max(m.edgePaddingX, safeInsets.right ?? 0);
  const padB = Math.max(m.edgePaddingBottom, safeInsets.bottom ?? 0);
  const padT = Math.max(2, safeInsets.top ?? 0);
  const hudBottom = padT + layout.hudTopBarHeightPx;

  const stick = m.stickSizePx;
  const btn = m.actionButtonPx;
  const gap = m.actionGapPx;
  const gridSize = btn * 2 + gap;
  // Max width of left utility row when 2+ weapons unlocked: Pause + TAB + Swap(btn+10) + 2 gaps
  const utilityW = m.utilityButtonPx * 3 + 10 + m.utilityGapPx * 2;
  const utilityH = m.utilityButtonPx;

  const moveStick: RectBox = {
    left: padL,
    top: layout.height - padB - stick,
    right: padL + stick,
    bottom: layout.height - padB,
  };
  const aimStick: RectBox = {
    left: layout.width - padR - stick,
    top: layout.height - padB - stick,
    right: layout.width - padR,
    bottom: layout.height - padB,
  };

  let utilityCluster: RectBox;
  let gridLeft: number;
  let gridTop: number;

  if (layout.mode === 'mobile-landscape') {
    utilityCluster = {
      left: padL,
      top: moveStick.top - m.utilityGapPx - utilityH,
      right: padL + utilityW,
      bottom: moveStick.top - m.utilityGapPx,
    };
    gridLeft = aimStick.left - m.clusterStickGapPx - gridSize;
    gridTop = layout.height - padB - gridSize;
  } else {
    utilityCluster = {
      left: padL,
      top: moveStick.top - m.clusterStickGapPx - utilityH,
      right: padL + utilityW,
      bottom: moveStick.top - m.clusterStickGapPx,
    };
    gridLeft = layout.width - padR - gridSize;
    gridTop = aimStick.top - m.clusterStickGapPx - gridSize;
  }

  const classSkill: RectBox = { left: gridLeft, top: gridTop, right: gridLeft + btn, bottom: gridTop + btn };
  const pulse: RectBox = { left: gridLeft + btn + gap, top: gridTop, right: gridLeft + gridSize, bottom: gridTop + btn };
  const melee: RectBox = { left: gridLeft, top: gridTop + btn + gap, right: gridLeft + btn, bottom: gridTop + gridSize };
  const dash: RectBox = {
    left: gridLeft + btn + gap,
    top: gridTop + btn + gap,
    right: gridLeft + gridSize,
    bottom: gridTop + gridSize,
  };

  const rightElements = [classSkill, pulse, melee, dash, aimStick];
  const allElements = [moveStick, utilityCluster, ...rightElements];

  let hasAnyOverlap = false;
  for (let i = 0; i < allElements.length; i++) {
    const el = allElements[i];
    if (el.left < 0 || el.top < hudBottom || el.right > layout.width || el.bottom > layout.height) {
      hasAnyOverlap = true;
    }
    for (let j = i + 1; j < allElements.length; j++) {
      if (rectsOverlap(el, allElements[j])) {
        hasAnyOverlap = true;
      }
    }
  }

  let minRightClusterGapPx = Infinity;
  for (let i = 0; i < rightElements.length; i++) {
    for (let j = i + 1; j < rightElements.length; j++) {
      minRightClusterGapPx = Math.min(minRightClusterGapPx, rectGapPx(rightElements[i], rightElements[j]));
    }
  }

  const leftEdgeMax = Math.max(moveStick.right, utilityCluster.right);
  const rightEdgeMin = Math.min(aimStick.left, gridLeft);
  const highestControlTop = Math.min(moveStick.top, utilityCluster.top, aimStick.top, gridTop);

  return {
    moveStick,
    aimStick,
    utilityCluster,
    actionButtons: { classSkill, pulse, melee, dash },
    centerCorridorWidthPx: Math.round(rightEdgeMin - leftEdgeMax),
    topClearancePx: Math.round(highestControlTop - hudBottom),
    minRightClusterGapPx: Number.isFinite(minRightClusterGapPx) ? +minRightClusterGapPx.toFixed(1) : 0,
    hasAnyOverlap,
  };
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
  const titleLayoutMode = computeTitleLayoutMode(width, height);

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
    titleLayoutMode,
    isMobileCompactHud,
    isLowHeightOverlay,
    hudTopBarHeightPx,
    combatClearanceRatio,
    touchMetrics,
  };
}
