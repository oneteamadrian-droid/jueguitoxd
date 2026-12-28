import type { GamePhase, PlayerEntity } from '../core/types';
import type { PointerState } from '../engine/InputManager';
import { createCombatCameraChoreographyState } from './combatCameraChoreography';
import { createBossSpectacleState } from './layers/bossSpectacleAndComboFeedback';
import type { CanvasWorldPassMutableState } from './layers/canvasWorldPass';
import { createCombatPhysicsDebrisState } from './layers/combatPhysicsDebrisLayer';
import { createEmptyCoopAndBossVisualState } from './layers/coopAndBossLayer';
import { createDramaticLightmapState } from './layers/dramaticLightingLayer';
import { createHeroGaugeState } from './layers/heroGaugeLayer';
import { createDynamicLightPool } from './layers/lightingLayer';
import { createLivingFloorSurfacesState } from './layers/livingFloorSurfacesLayer';
import { createSubBiomeBannerTracker } from './layers/subBiomeBanner';

export function createInitialCanvasWorldPassState(): CanvasWorldPassMutableState {
  return {
    pulseClock: 0,
    dpr: 1,
    viewportWidth: 1280,
    viewportHeight: 720,
    lowQualityLighting: false,
    deferredLightingActive: false,
    externalDegradeTier: null,
    localHitstopSec: 0,
    hitstopTargetId: null,
    parryPulseSec: 0,
    peakBurst: null,
    dynamicLightPool: createDynamicLightPool(),
    dramaticLightmap: createDramaticLightmapState(),
    livingFloorState: createLivingFloorSurfacesState(),
    combatPhysicsState: createCombatPhysicsDebrisState(),
    cameraChoreography: createCombatCameraChoreographyState(),
    bossSpectacle: createBossSpectacleState(),
    heroGauge: createHeroGaugeState(),
    cameraView: null,
    activeDeployableLinks: [],
    enemyVisualState: {
      telegraphs: [],
      directionalShields: [],
      channels: [],
      tethers: [],
      eliteAffixes: [],
    },
    worldRegionVisualState: null,
    factionWorldVisualState: null,
    coopAndBossVisualState: createEmptyCoopAndBossVisualState(),
    systemicWorldVisualState: { steamClouds: [], recoveryEcho: null, waypoints: [] },
    subBiomeTracker: createSubBiomeBannerTracker(),
    subBiomeAmbienceState: null,
    crucibleEndgameVisualState: null,
    atmosphereSnapshot: null,
    voltaicTerrainVisualState: null,
    lastCameraFeedback: {
      shakeX: 0, shakeY: 0, kickX: 0, kickY: 0, trauma: 0,
      localHitstopSec: 0, hitstopTargetId: null, parryPulseSec: 0, lowHpPulse: 0,
    },
  };
}

export function measureCanvasViewport(
  canvas: HTMLCanvasElement,
  fallbackWidth: number,
  fallbackHeight: number,
  width?: number,
  height?: number,
): { width: number; height: number; dpr: number } {
  const hasWindow = typeof window !== 'undefined';
  const dpr = hasWindow ? Math.max(1, Math.min(window.devicePixelRatio || 1, 2)) : 1;
  let nextWidth: number;
  let nextHeight: number;
  if (
    typeof width === 'number' &&
    Number.isFinite(width) &&
    width > 0 &&
    typeof height === 'number' &&
    Number.isFinite(height) &&
    height > 0
  ) {
    nextWidth = Math.max(1, Math.round(width));
    nextHeight = Math.max(1, Math.round(height));
  } else {
    const parent = canvas.parentElement;
    const vv = hasWindow ? window.visualViewport : null;
    const fallbackW = hasWindow ? window.innerWidth : fallbackWidth;
    const fallbackH = hasWindow ? window.innerHeight : fallbackHeight;
    const measuredW = parent?.clientWidth || (vv ? Math.round(vv.width) : fallbackW);
    const measuredH = parent?.clientHeight || (vv ? Math.round(vv.height) : fallbackH);
    nextWidth = Math.max(1, Math.round(measuredW || fallbackW));
    nextHeight = Math.max(1, Math.round(measuredH || fallbackH));
  }
  return { width: nextWidth, height: nextHeight, dpr };
}

export function resolveRenderAimDirection(
  me: PlayerEntity,
  pointer: PointerState,
  phase: GamePhase,
  isHub: boolean,
): { aimDirX: number; aimDirY: number; aimWeight: number } {
  if (isHub || phase !== 'playing' || me.hp <= 0) {
    return { aimDirX: 0, aimDirY: 0, aimWeight: 0 };
  }
  if (pointer.inside) {
    const dx = pointer.worldX - me.x;
    const dy = pointer.worldY - me.y;
    const dist = Math.hypot(dx, dy);
    if (dist > 6) {
      return { aimDirX: dx / dist, aimDirY: dy / dist, aimWeight: Math.min(1, dist / 150) };
    }
    return { aimDirX: 0, aimDirY: 0, aimWeight: 0 };
  }
  return { aimDirX: Math.cos(me.aimAngle), aimDirY: Math.sin(me.aimAngle), aimWeight: 0.72 };
}
