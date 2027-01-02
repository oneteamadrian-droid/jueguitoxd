import type { GamePhase } from '../core/types';
import type { World } from '../core/World';
import type { WorldRegionVisualState } from '../core/worldRegion/worldRegionTypes';
import type { CatalystId, RunFantasyId } from '../data/runFantasies';
import type { BloomQuality, GraphicsQualitySetting } from '../data/visualPalette';
import { RENDER_LAYER_ORDER, SYNERGY_VFX_POLICY } from '../data/synergyBalance';
import type { Camera } from '../engine/Camera';
import type { PointerState } from '../engine/InputManager';
import type { DeployableNetworkLinkState } from '../systems/synergyDeployableNetwork';
import type { FactionWorldVisualState } from '../systems/factionWorldState';
import type { SystemicWorldVisualState } from './layers/systemicWorldLayer';
import type { CoopAndBossVisualState } from './layers/coopAndBossLayer';
import type { SubBiomeAmbienceState } from './layers/subBiomeBanner';
import type { CrucibleEndgameVisualState } from '../core/crucibleEndgameTypes';
import type { AtmosphereAndCameraSnapshot } from '../systems/atmosphereAndCamera';
import type { VoltaicTerrainVisualState } from './layers/voltaicTerrainLayer';
import type { CombatCameraView, CombatCameraZoomReason } from './combatCameraChoreography';
import type {
  BossSpectacleTriggerInput,
  CombatChainBurstInput,
  CombatChainBurstResult,
} from './layers/bossSpectacleAndComboFeedback';
import type {
  EnemyChannelProgressVisual,
  EnemyDirectionalShieldVisual,
  EnemyEliteAffixVisual,
  EnemyEncounterVisualSnapshot,
  EnemyTetherLinkVisual,
  UnifiedTelegraphVisual,
} from '../systems/telegraphSystem';
import { CanvasRenderer } from './CanvasRenderer';

export { RENDER_LAYER_ORDER, SYNERGY_VFX_POLICY };
export type {
  DeployableNetworkLinkState,
  EnemyChannelProgressVisual,
  EnemyDirectionalShieldVisual,
  EnemyEliteAffixVisual,
  EnemyEncounterVisualSnapshot,
  EnemyTetherLinkVisual,
  UnifiedTelegraphVisual,
  WorldRegionVisualState,
  FactionWorldVisualState,
  SystemicWorldVisualState,
  CoopAndBossVisualState,
  SubBiomeAmbienceState,
  CrucibleEndgameVisualState,
  AtmosphereAndCameraSnapshot,
  VoltaicTerrainVisualState,
  CombatCameraView,
  CombatCameraZoomReason,
  BossSpectacleTriggerInput,
  CombatChainBurstInput,
  CombatChainBurstResult,
};

/** Structured Fantasy tier unlock event exposed on IGameRenderer for Canvas2D & Pixi parity. */
export interface FantasyTierVisualEvent {
  readonly slot: number;
  readonly fantasyId: RunFantasyId;
  readonly tier: 2 | 3 | 5;
  readonly name: string;
  readonly color: string;
  readonly x: number;
  readonly y: number;
}

/** Structured Cross-Fantasy Catalyst trigger event exposed on IGameRenderer for Canvas2D & Pixi parity. */
export interface CatalystVisualEvent {
  readonly slot: number;
  readonly catalystId: CatalystId;
  readonly name: string;
  readonly color: string;
  readonly x: number;
  readonly y: number;
}

/** Structured Peak Moment trigger event exposed on IGameRenderer for Canvas2D & Pixi parity. */
export interface PeakMomentVisualEvent {
  readonly slot: number;
  readonly fantasyId: RunFantasyId;
  readonly name: string;
  readonly color: string;
  readonly x: number;
  readonly y: number;
  readonly durationSec: number;
}

/** Unified discriminated synergy visual event stream for renderer inspection & Pixi parity. */
export type SynergyVisualEvent =
  | ({ readonly kind: 'fantasy_tier' } & FantasyTierVisualEvent)
  | ({ readonly kind: 'catalyst' } & CatalystVisualEvent)
  | ({ readonly kind: 'peak_moment' } & PeakMomentVisualEvent);

/** Snapshot of the renderer's active Peak Moment audiovisual state (readable by tests & Pixi parity). */
export interface PeakMomentRenderState {
  readonly fantasyId: RunFantasyId;
  readonly name: string;
  readonly color: string;
  readonly remainingFlashSec: number;
  readonly durationSec: number;
}

/** Snapshot of the renderer's active camera tactile feedback state (Canvas2D & Pixi parity). */
export interface CameraFeedbackState {
  readonly shakeX: number;
  readonly shakeY: number;
  readonly kickX: number;
  readonly kickY: number;
  readonly trauma: number;
  readonly localHitstopSec: number;
  readonly hitstopTargetId: number | null;
  readonly parryPulseSec: number;
  readonly lowHpPulse: number;
}

export type DynamicLightCategory =
  | 'telegraph_t3'
  | 'telegraph_t2'
  | 'explosion'
  | 'peak_moment'
  | 'thermal_zone'
  | 'heavy_projectile'
  | 'boss'
  | 'player'
  | 'brazier'
  | 'portal'
  | 'station'
  /** Of a scene: nothing of the room throws a shadow on it. */
  | 'scene'
  | 'flash'
  | 'secret';

/** Single pooled 2D dynamic light entry (pre-allocated up to 24 lights, zero per-frame allocations). */
export interface DynamicLight2D {
  x: number;
  y: number;
  radius: number;
  color: string;
  alpha: number;
  priority: number;
  category: DynamicLightCategory;
}

/** Read-only snapshot of active prioritized 2D dynamic lights (up to 24 pooled entries). */
export interface DynamicLightsSnapshot {
  readonly enabled: boolean;
  readonly lowQuality: boolean;
  readonly count: number;
  readonly maxLights: number;
  readonly lights: readonly DynamicLight2D[];
}

/**
 * Supported presentation backends selectable via `?renderer=canvas|hybrid|gpu` (`?renderer=pixi` aliases to `'hybrid'`).
 * `'gpu'` is the hybrid one with the fight drawn by the GPU. It is on trial: only the URL turns it on.
 */
export type RendererBackendId = 'canvas' | 'hybrid' | 'gpu';

/** Snapshot of the active renderer viewport dimensions and device pixel ratio. */
export interface RendererViewportMetrics {
  readonly width: number;
  readonly height: number;
  readonly dpr: number;
}

/** Zero-allocation EMA frame timing telemetry snapshot (milliseconds). */
export interface FrameTimingSnapshot {
  readonly frameMs: number;
  readonly canvasMs: number;
  readonly webglMs: number;
  readonly samples: number;
}

/**
 * Backend-agnostic presentation contract implemented by Canvas 2D
 * and PixiJS v8 (WebGL) without touching simulation or React UI.
 */
export interface IGameRenderer {
  readonly backend: RendererBackendId;
  readonly viewportWidth: number;
  readonly viewportHeight: number;
  mount(canvas: HTMLCanvasElement): void;
  resize(width?: number, height?: number): void;
  render(
    world: World,
    camera: Camera,
    pointer: PointerState,
    phase: GamePhase,
    alpha: number,
    realDt: number,
  ): void;
  getViewportMetrics(): RendererViewportMetrics;
  /** Optional Fantasy Tier unlock visual event hook (Canvas2D & Pixi parity). */
  notifyFantasyTier?(event: FantasyTierVisualEvent): void;
  /** Optional Cross-Fantasy Catalyst visual event hook (Canvas2D & Pixi parity). */
  notifyCatalyst?(event: CatalystVisualEvent): void;
  /** Optional Peak Moment visual event hook (implemented by Canvas2D; structured for Pixi parity). */
  notifyPeakMoment?(event: PeakMomentVisualEvent): void;
  /** Optional read-only accessor for active Peak Moment visual state. */
  getActivePeakMomentState?(): PeakMomentRenderState | null;
  /** Optional read-only accessor for active `zone_deployable` Tier 2 player<->node tether links. */
  getActiveDeployableLinks?(): readonly DeployableNetworkLinkState[];
  /** Optional read-only accessor for recent structured Fantasy/Catalyst/Peak visual events. */
  getRecentSynergyEvents?(): readonly SynergyVisualEvent[];
  /** Optional read-only accessor for unified T1/T2/T3 telegraphs, shields, channels, tethers & elite affixes. */
  getEnemyVisualState?(): EnemyEncounterVisualSnapshot;
  /** Optional read-only accessor for active camera shake, kickback, local hitstop & parry/low-HP pulse. */
  getCameraFeedbackState?(): CameraFeedbackState;
  /** Optional read-only accessor for prioritized pooled 2D dynamic lights (up to 24 lights, zero allocs/frame). */
  getDynamicLightsSnapshot?(): DynamicLightsSnapshot;
  /** Optional read-only accessor for active LDtk WorldRegion terrain, cover, gates, switches & lights (Canvas2D & Pixi parity). */
  getWorldRegionVisualState?(): WorldRegionVisualState | null;
  /** Optional read-only accessor for Faction-Reactive Hub banners, Hub lighting tint & Sector A field NPC (Canvas2D & Pixi parity). */
  getFactionWorldVisualState?(): FactionWorldVisualState | null;
  /** Optional read-only accessor for systemic steam clouds, Recovery Echo beacon & Waypoints. */
  getSystemicWorldVisualState?(): SystemicWorldVisualState;
  /** Optional read-only accessor for co-op sync arcs, revive rings, world pings & dynamic boss arena hazards. */
  getCoopAndBossVisualState?(): CoopAndBossVisualState;
  /** Optional read-only accessor for active Region sub-biome ambience and 2.2s sector transition banner. */
  getSubBiomeAmbienceState?(): SubBiomeAmbienceState | null;
  /** Optional read-only accessor for Rift Crisis endgame visuals (rift tint, Rift Crystals, Crucible badge, Pressure). */
  getCrucibleEndgameVisualState?(): CrucibleEndgameVisualState | null;
  /** Optional read-only accessor for Atmosphere & Cinematic Camera state (Canvas2D & PixiJS 64x64 parity). */
  getAtmosphereAndCameraState?(): AtmosphereAndCameraSnapshot | null;
  /** Optional read-only accessor for Region 2 voltaic conduits, phase gates, arc tethers, stasis domes & phase nodes. */
  getVoltaicTerrainVisualState?(): VoltaicTerrainVisualState | null;
  /** Optional toggle for low-quality mode (disables additive 2D lighting cleanly). */
  setLowQualityLighting?(enabled: boolean): void;
  /** Optional quality level for selective emissive bloom ('high' | 'low' | 'off'). */
  setBloomQuality?(quality: BloomQuality): void;
  /** Optional unified graphics quality preset ('auto' | 'high' | 'low' | 'off'). */
  setGraphicsQuality?(quality: GraphicsQualitySetting): void;
  /** Optional external degrade tier override fed by a host adaptive controller (null = internal guard). */
  setExternalDegradeTier?(tier: number | null): void;
  /** Optional toggle indicating GPU deferred lighting owns room-wide shading & transparent outer void. */
  setDeferredLightingActive?(enabled: boolean): void;
  /** Optional accessor for whether deferred GPU lighting mode is currently active. */
  isDeferredLightingActive?(): boolean;
  /** Optional visual parry rim pulse notification. */
  notifyParryPulse?(durationSec?: number): void;
  /** Optional directional recoil impulse for dynamic combat camera choreography. */
  notifyCameraRecoil?(shotDirX: number, shotDirY: number, strengthPx: number): void;
  /** Optional tactical micro-zoom pulse for parry, multi-kill, or boss phase break. */
  notifyCameraMicroZoom?(reason: CombatCameraZoomReason | number): void;
  /** Optional resolved effective camera view (aim + zoom + shake + choreography) for 100% UV/aim parity. */
  getEffectiveCameraView?(): CombatCameraView | null;
  /** Optional boss intro / phase-break radial emissive & diegetic banner spectacle hook. */
  notifyBossSpectacle?(input: BossSpectacleTriggerInput): void;
  /** Optional kill-chain / parry-chain directional emissive burst & pitch-step tracker hook. */
  notifyCombatChainBurst?(input: CombatChainBurstInput): CombatChainBurstResult | null;
  /** Optional sync of local presentation hitstop freeze state (co-op safe). */
  setLocalHitstopState?(remainingSec: number, targetEntityId: number | null): void;
  /** Optional GPU shockwave distortion impulse at normalized screen UV `[0..1]` coordinates. */
  triggerShockwave?(normX?: number, normY?: number, intensity?: number): void;
  /** Optional zero-allocation EMA frame timing telemetry snapshot (ms). */
  getFrameTimingSnapshot?(): FrameTimingSnapshot;
  /** True while WebGL context is lost and neither restored nor replaced by the first canvas fallback frame. */
  isContextLost?(): boolean;
  /** Optional listener invoked when context loss begins (`true`) or clears on recovery/fallback (`false`). */
  setContextLossListener?(listener: ((lost: boolean) => void) | null): void;
  /** Optional listener invoked when the renderer falls back to canvas at runtime. */
  setFallbackListener?(listener: ((selection: RendererSelectionResult) => void) | null): void;
  /** Optional live runtime diagnostics reflecting active backend and any fallback cause. */
  getRuntimeDiagnostics?(): RendererSelectionResult;
  clearRoomCaches(): void;
  dispose(): void;
}

/** A renderer that another one hosts. It can paint on a surface that is not its canvas. */
export interface HostedRenderer extends IGameRenderer {
  /** Takes the next frames instead of the own canvas. Null goes back to it. */
  setSurface?(surface: CanvasRenderingContext2D | null): void;
}

export type RendererFactory = (canvas: HTMLCanvasElement) => IGameRenderer;

export type RendererFallbackReason =
  | 'hybrid_backend_not_registered'
  | 'webgl_unavailable'
  | 'pixi_init_failed'
  | 'webgl_context_lost'
  | 'shader_link_failed'
  | 'webgl_render_failed';

export interface RendererSelectionResult {
  readonly requested: RendererBackendId;
  readonly active: RendererBackendId;
  readonly fallbackReason: RendererFallbackReason | null;
  readonly fallbackDetail?: string | null;
}

export interface RendererBackendOptions {
  readonly search?: string | null;
  readonly preferredBackend?: RendererBackendId;
  readonly webglSupported?: boolean;
  readonly canvasFactory?: RendererFactory;
}

export interface CreateGameRendererResult {
  readonly renderer: IGameRenderer;
  readonly selection: RendererSelectionResult;
}

const registeredBackends = new Map<RendererBackendId, RendererFactory>();

function defaultCanvasFactory(canvas: HTMLCanvasElement): IGameRenderer {
  return new CanvasRenderer(canvas);
}

/** Registers a pluggable renderer backend factory (e.g. PixiJS v8). */
export function registerRendererBackend(backend: RendererBackendId, factory: RendererFactory): void {
  registeredBackends.set(backend, factory);
}

/** Removes a previously registered backend factory (primarily for tests/teardown). */
export function unregisterRendererBackend(backend: RendererBackendId): void {
  registeredBackends.delete(backend);
}

/** Returns true if a factory is currently registered for the given backend. */
export function hasRendererBackend(backend: RendererBackendId): boolean {
  if (backend === 'canvas') return true;
  return registeredBackends.has(backend);
}

/**
 * Deterministically parses `?renderer=canvas|hybrid|gpu` from a URL query string.
 * Missing/empty query strings or omitted `?renderer=` default to `'hybrid'`.
 * Legacy `?renderer=pixi` aliases to `'hybrid'`.
 * Explicit `?renderer=canvas` or invalid/empty `?renderer=` values fall back safely to `'canvas'`.
 */
export function parseRendererBackend(search?: string | null): RendererBackendId {
  if (!search || typeof search !== 'string') return 'hybrid';
  try {
    const normalized = search.startsWith('?') ? search.slice(1) : search;
    if (!normalized) return 'hybrid';
    const params = new URLSearchParams(normalized);
    if (!params.has('renderer')) return 'hybrid';
    const raw = params.get('renderer')?.trim().toLowerCase();
    if (raw === 'gpu') return 'gpu';
    if (raw === 'hybrid' || raw === 'pixi') return 'hybrid';
    return 'canvas';
  } catch {
    return 'canvas';
  }
}

/**
 * Headless-safe WebGL capability probe.
 * Uses a detached temporary canvas so the primary game canvas context is never poisoned.
 */
export function isWebGLAvailable(): boolean {
  if (typeof window === 'undefined' || typeof document === 'undefined') return false;
  if (typeof WebGL2RenderingContext === 'undefined' && typeof WebGLRenderingContext === 'undefined') {
    return false;
  }
  try {
    const probe = document.createElement('canvas');
    if (typeof probe.getContext !== 'function') return false;
    const gl = probe.getContext('webgl2') || probe.getContext('webgl');
    if (!gl) return false;
    try {
      (gl as WebGLRenderingContext).getExtension?.('WEBGL_lose_context')?.loseContext();
    } catch {
      /* ignore extension teardown issues */
    }
    return true;
  } catch {
    return false;
  }
}

/** Resolves which renderer backend should be activated, with deterministic fallback to `'canvas'`. */
export function resolveRendererSelection(options?: RendererBackendOptions): RendererSelectionResult {
  const requested: RendererBackendId =
    options?.preferredBackend ?? parseRendererBackend(options?.search);

  if (requested === 'canvas') {
    return { requested: 'canvas', active: 'canvas', fallbackReason: null };
  }

  if (!registeredBackends.has(requested)) {
    return {
      requested,
      active: 'canvas',
      fallbackReason: 'hybrid_backend_not_registered',
    };
  }

  const webglOk = options?.webglSupported ?? isWebGLAvailable();
  if (!webglOk) {
    return {
      requested,
      active: 'canvas',
      fallbackReason: 'webgl_unavailable',
    };
  }

  return { requested, active: requested, fallbackReason: null };
}

/**
 * Instantiates and mounts the active renderer backend.
 * If `'hybrid'` is unavailable or fails during initialization, falls back cleanly to `'canvas'`.
 */
export function createGameRenderer(
  canvas: HTMLCanvasElement,
  options?: RendererBackendOptions,
): CreateGameRendererResult {
  const selection = resolveRendererSelection(options);
  const canvasFactory = options?.canvasFactory ?? registeredBackends.get('canvas') ?? defaultCanvasFactory;

  if (selection.active !== 'canvas') {
    const factory = registeredBackends.get(selection.active);
    if (factory) {
      try {
        const renderer = factory(canvas);
        renderer.mount(canvas);
        return { renderer, selection };
      } catch (error: unknown) {
        const detail = error instanceof Error ? error.message : String(error);
        console.warn(`[renderer] Hybrid fallback to canvas: pixi_init_failed (${detail})`);
        const fallbackRenderer = canvasFactory(canvas);
        fallbackRenderer.mount(canvas);
        return {
          renderer: fallbackRenderer,
          selection: {
            requested: selection.requested,
            active: 'canvas',
            fallbackReason: 'pixi_init_failed',
            ...(detail ? { fallbackDetail: detail } : {}),
          },
        };
      }
    }
  }

  if (selection.fallbackReason) {
    console.warn(`[renderer] Hybrid fallback to canvas: ${selection.fallbackReason}`);
  }
  const renderer = canvasFactory(canvas);
  renderer.mount(canvas);
  return { renderer, selection };
}
