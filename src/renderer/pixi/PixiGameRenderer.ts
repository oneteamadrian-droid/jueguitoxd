import { Container, WebGLRenderer, type Renderer } from 'pixi.js';
import { AESTHETIC_THEMES, BIOME_PALETTES } from '../../core/config';
import type { GamePhase, ResolvedAesthetic } from '../../core/types';
import type { World } from '../../core/World';
import { defaultAssetRegistry, type AssetRegistry } from '../../engine/assets/assetRegistry';
import type { Camera } from '../../engine/Camera';
import type { PointerState } from '../../engine/InputManager';
import { CanvasRenderer } from '../CanvasRenderer';
import {
  isWebGLAvailable,
  registerRendererBackend,
  type FactionWorldVisualState,
  type IGameRenderer,
  type RendererViewportMetrics,
} from '../rendererContract';
import { buildFactionWorldVisualState } from '../../systems/factionWorldState';
import {
  clearPixiTextureCaches,
  computePixiPerformanceBudget,
  parseColorHex,
} from './pixiColorAndTextureUtils';
import { PixiLightingAndEmissiveLayer } from './pixiLightingAndEmissiveLayer';
import { PixiRoomAndDecalsLayer } from './pixiRoomAndDecalsLayer';
import { PixiYSortedEntitiesLayer } from './pixiYSortedEntitiesLayer';
import type { BloomQuality } from '../../data/visualPalette';
import { BlueprintGridLayer } from '../visualStyle/blueprintGrid';

export type PixiRuntimeFallbackReason = 'webgl_context_lost' | 'pixi_init_failed';

export interface PixiGameRendererOptions {
  readonly assetRegistry?: AssetRegistry;
  readonly fallbackFactory?: (canvas: HTMLCanvasElement) => IGameRenderer;
  readonly webglRendererFactory?: () => WebGLRenderer;
  readonly autoLoadManifest?: boolean;
}

/**
 * PixiJS v8 WebGL 2.5D presentation backend implementing `IGameRenderer`.
 * Combines tileset/procedural rooms + persistent per-room decal RenderTexture,
 * GPU `sortableChildren` Y-sorting by `footY`, 2D multiply LightMap + additive volumetric shafts,
 * un-darkened emissive combat layer (projectiles, 2-HP telegraphs, 0.16s parry arcs),
 * and automatic Canvas2D fallback on WebGL init failure or `webglcontextlost`.
 */
export class PixiGameRenderer implements IGameRenderer {
  public readonly backend = 'pixi' as const;
  public viewportWidth = 1280;
  public viewportHeight = 720;

  private readonly options: PixiGameRendererOptions;
  private factionWorldVisualState: FactionWorldVisualState | null = null;
  private readonly registry: AssetRegistry;
  private readonly stage = new Container();
  private readonly worldCameraContainer = new Container();
  private readonly roomLayer = new PixiRoomAndDecalsLayer();
  private readonly blueprintGrid = new BlueprintGridLayer();
  private readonly ySortedLayer = new PixiYSortedEntitiesLayer();
  private readonly lightingLayer = new PixiLightingAndEmissiveLayer();

  private canvas: HTMLCanvasElement | null = null;
  private replacementCanvas: HTMLCanvasElement | null = null;
  private webglRenderer: WebGLRenderer | null = null;
  private fallbackRenderer: IGameRenderer | null = null;
  private fallbackReason: PixiRuntimeFallbackReason | null = null;
  private mounted = false;
  private webglReady = false;
  private disposed = false;
  private dpr = 1;
  private pulseClock = 0;
  private orientationRafId: number | null = null;
  private initEpoch = 0;

  constructor(canvas?: HTMLCanvasElement, options: PixiGameRendererOptions = {}) {
    this.options = options;
    this.registry = options.assetRegistry ?? defaultAssetRegistry;

    this.stage.label = 'pixi_root_stage';
    this.worldCameraContainer.label = 'pixi_world_camera';
    this.worldCameraContainer.addChild(
      this.roomLayer.container,
      this.blueprintGrid.sprite,
      this.ySortedLayer.container,
      this.lightingLayer.lightMapSprite,
      this.lightingLayer.bloomContainer,
      this.lightingLayer.emissiveWorldContainer,
    );
    this.stage.addChild(this.worldCameraContainer, this.lightingLayer.screenOverlayGfx);

    if (canvas) {
      this.mount(canvas);
    }
  }

  public get isFallbackActive(): boolean {
    return this.fallbackRenderer !== null;
  }

  public get activeFallbackReason(): PixiRuntimeFallbackReason | null {
    return this.fallbackReason;
  }

  public get isWebGLReady(): boolean {
    return this.webglReady && this.fallbackRenderer === null;
  }

  public mount(canvas: HTMLCanvasElement): void {
    if (this.mounted && this.canvas === canvas) return;
    if (this.mounted) {
      this.dispose();
    }
    if (!this.options.webglRendererFactory && !isWebGLAvailable()) {
      throw new Error('WebGL unavailable for PixiGameRenderer');
    }

    this.disposed = false;
    this.canvas = canvas;
    this.mounted = true;
    this.fallbackRenderer = null;
    this.fallbackReason = null;
    this.webglReady = false;
    this.updateViewportMetrics();

    if (typeof window !== 'undefined') {
      window.addEventListener('resize', this.handleResize);
      window.addEventListener('orientationchange', this.handleOrientationChange);
      window.visualViewport?.addEventListener('resize', this.handleResize);
    }
    if (typeof canvas.addEventListener === 'function') {
      canvas.addEventListener('webglcontextlost', this.handleWebGLContextLost, false);
      canvas.addEventListener('webglcontextrestored', this.handleWebGLContextRestored, false);
    }

    this.startManifestPreloadIfNeeded();
    this.initWebGLRenderer(canvas);
  }

  private startManifestPreloadIfNeeded(): void {
    if (this.options.autoLoadManifest === false) return;
    if (typeof window === 'undefined' || this.registry.status !== 'idle') return;
    void this.registry
      .loadManifest()
      .then((res) => {
        if (res.status === 'ready') {
          return this.registry.preloadTextures();
        }
        return undefined;
      })
      .catch(() => {
        // AssetRegistry degrades cleanly to procedural placeholder rendering.
      });
  }

  private initWebGLRenderer(canvas: HTMLCanvasElement): void {
    const epoch = ++this.initEpoch;
    const renderer = this.options.webglRendererFactory
      ? this.options.webglRendererFactory()
      : new WebGLRenderer();
    this.webglRenderer = renderer;

    const initPromise = renderer.init({
      canvas,
      width: this.viewportWidth,
      height: this.viewportHeight,
      resolution: this.dpr,
      autoDensity: false,
      antialias: !computePixiPerformanceBudget(this.viewportWidth).isMobile,
      backgroundColor: 0x07080d,
      powerPreference: 'high-performance',
    });

    void Promise.resolve(initPromise)
      .then(() => {
        if (this.disposed || this.initEpoch !== epoch || this.fallbackRenderer !== null) {
          this.safeDestroyWebGLRenderer(renderer);
          return;
        }
        this.webglReady = true;
        this.applyCanvasStyle();
        renderer.resize(this.viewportWidth, this.viewportHeight, this.dpr);
      })
      .catch(() => {
        if (this.disposed || this.initEpoch !== epoch) return;
        this.activateCanvasFallback('pixi_init_failed');
      });
  }

  private readonly handleResize = (): void => {
    this.resize();
  };

  private readonly handleOrientationChange = (): void => {
    this.resize();
    if (typeof window === 'undefined') return;
    if (this.orientationRafId !== null) {
      window.cancelAnimationFrame(this.orientationRafId);
    }
    this.orientationRafId = window.requestAnimationFrame(() => {
      this.orientationRafId = null;
      this.resize();
    });
  };

  private readonly handleWebGLContextLost = (event: Event): void => {
    if (typeof event.preventDefault === 'function') {
      event.preventDefault();
    }
    this.handleContextLoss();
  };

  private readonly handleWebGLContextRestored = (): void => {
    // Once fallen back cleanly to Canvas2D, stay deterministic without mid-run GPU thrashing.
  };

  /** Public hook invoked on `webglcontextlost` (also callable in unit tests). */
  public handleContextLoss(): boolean {
    return this.activateCanvasFallback('webgl_context_lost');
  }

  private resolveFallbackCanvas(sourceCanvas: HTMLCanvasElement): HTMLCanvasElement {
    try {
      if (sourceCanvas.getContext('2d')) {
        return sourceCanvas;
      }
    } catch {
      // Fall through to replacement canvas when original canvas is bound to a lost WebGL context.
    }

    if (typeof document !== 'undefined' && sourceCanvas.parentElement) {
      const replacement = document.createElement('canvas');
      replacement.className = sourceCanvas.className;
      if (sourceCanvas.style) {
        replacement.style.cssText = sourceCanvas.style.cssText;
      }
      replacement.width = Math.max(1, Math.floor(this.viewportWidth * this.dpr));
      replacement.height = Math.max(1, Math.floor(this.viewportHeight * this.dpr));
      sourceCanvas.parentElement.insertBefore(replacement, sourceCanvas);
      if (sourceCanvas.style) {
        sourceCanvas.style.display = 'none';
      }
      this.replacementCanvas = replacement;
      return replacement;
    }

    return sourceCanvas;
  }

  private activateCanvasFallback(reason: PixiRuntimeFallbackReason): boolean {
    if (this.fallbackRenderer) return true;
    const canvas = this.canvas;
    if (!canvas) return false;

    this.initEpoch += 1;
    this.webglReady = false;
    this.fallbackReason = reason;

    this.roomLayer.clearRoomCaches();
    this.ySortedLayer.clear();
    this.lightingLayer.clearRoomCaches();
    if (this.webglRenderer) {
      this.safeDestroyWebGLRenderer(this.webglRenderer);
      this.webglRenderer = null;
    }

    try {
      const targetCanvas = this.resolveFallbackCanvas(canvas);
      const factory = this.options.fallbackFactory ?? ((c: HTMLCanvasElement) => new CanvasRenderer(c));
      const fallback = factory(targetCanvas);
      fallback.mount(targetCanvas);
      fallback.resize(this.viewportWidth, this.viewportHeight);
      this.fallbackRenderer = fallback;
      return true;
    } catch {
      this.fallbackRenderer = null;
      return false;
    }
  }

  private safeDestroyWebGLRenderer(renderer: WebGLRenderer): void {
    try {
      renderer.destroy({ removeView: false });
    } catch {
      // Ignore WebGL context-lost teardown errors.
    }
  }

  private updateViewportMetrics(width?: number, height?: number): void {
    const hasWindow = typeof window !== 'undefined';
    if (
      typeof width === 'number' &&
      Number.isFinite(width) &&
      width > 0 &&
      typeof height === 'number' &&
      Number.isFinite(height) &&
      height > 0
    ) {
      this.viewportWidth = Math.max(1, Math.round(width));
      this.viewportHeight = Math.max(1, Math.round(height));
    } else if (this.canvas) {
      const parent = this.canvas.parentElement;
      const vv = hasWindow ? window.visualViewport : null;
      const fallbackW = hasWindow ? window.innerWidth : this.viewportWidth;
      const fallbackH = hasWindow ? window.innerHeight : this.viewportHeight;
      const measuredW = parent?.clientWidth || (vv ? Math.round(vv.width) : fallbackW);
      const measuredH = parent?.clientHeight || (vv ? Math.round(vv.height) : fallbackH);
      this.viewportWidth = Math.max(1, Math.round(measuredW || fallbackW));
      this.viewportHeight = Math.max(1, Math.round(measuredH || fallbackH));
    }
    const mobileBudget = computePixiPerformanceBudget(this.viewportWidth).isMobile;
    const rawDpr = hasWindow ? window.devicePixelRatio || 1 : 1;
    this.dpr = Math.min(rawDpr, mobileBudget ? 1.5 : 2);
  }

  private applyCanvasStyle(): void {
    if (!this.canvas?.style) return;
    this.canvas.style.width = `${this.viewportWidth}px`;
    this.canvas.style.height = `${this.viewportHeight}px`;
  }

  public getFactionWorldVisualState(): FactionWorldVisualState | null {
    if (this.fallbackRenderer?.getFactionWorldVisualState) {
      return this.fallbackRenderer.getFactionWorldVisualState();
    }
    return this.factionWorldVisualState;
  }

  public getViewportMetrics(): RendererViewportMetrics {
    if (this.fallbackRenderer) {
      return this.fallbackRenderer.getViewportMetrics();
    }
    return {
      width: this.viewportWidth,
      height: this.viewportHeight,
      dpr: this.dpr,
    };
  }

  public resize(width?: number, height?: number): void {
    this.updateViewportMetrics(width, height);
    if (this.fallbackRenderer) {
      this.fallbackRenderer.resize(this.viewportWidth, this.viewportHeight);
      return;
    }
    this.applyCanvasStyle();
    if (this.webglRenderer && this.webglReady) {
      this.webglRenderer.resize(this.viewportWidth, this.viewportHeight, this.dpr);
    }
  }

  public render(
    world: World,
    camera: Camera,
    pointer: PointerState,
    phase: GamePhase,
    alpha: number,
    realDt: number,
  ): void {
    if (this.fallbackRenderer) {
      this.fallbackRenderer.render(world, camera, pointer, phase, alpha, realDt);
      return;
    }
    this.factionWorldVisualState = buildFactionWorldVisualState(world);
    if (!this.webglRenderer || !this.webglReady) return;

    this.pulseClock += realDt;
    const palette = BIOME_PALETTES[world.room.biomeIndex % BIOME_PALETTES.length];
    const resolvedStyle: ResolvedAesthetic = world.resolveAesthetic();
    const theme = AESTHETIC_THEMES[resolvedStyle];
    const zoom = Math.max(0.5, camera.zoom);
    const renderer: Renderer = this.webglRenderer;

    this.roomLayer.update(renderer, world, palette, theme, phase, this.pulseClock, this.registry);
    this.blueprintGrid.update(camera.x, camera.y, this.viewportWidth, this.viewportHeight, zoom, world.room.biomeId);
    this.ySortedLayer.update(world, palette, theme, phase, alpha, this.pulseClock, this.registry);
    this.lightingLayer.update(
      renderer,
      world,
      palette,
      theme,
      pointer,
      phase,
      this.viewportWidth,
      this.viewportHeight,
      alpha,
      this.pulseClock,
    );

    // Camera transform matching CanvasRenderer world-to-screen projection
    this.worldCameraContainer.position.set(
      this.viewportWidth * 0.5 + camera.shakeX * zoom - camera.x * zoom,
      this.viewportHeight * 0.5 + camera.shakeY * zoom - camera.y * zoom,
    );
    this.worldCameraContainer.scale.set(zoom, zoom);

    renderer.render({
      container: this.stage,
      clear: true,
      clearColor: parseColorHex(palette.voidFill, 0x07080d),
    });
  }

  public setBloomQuality(quality: BloomQuality): void {
    this.lightingLayer.setBloomQuality(quality);
  }

  public clearRoomCaches(): void {
    if (this.fallbackRenderer) {
      this.fallbackRenderer.clearRoomCaches();
      return;
    }
    this.roomLayer.clearRoomCaches();
    this.ySortedLayer.clear();
    this.lightingLayer.clearRoomCaches();
  }

  public dispose(): void {
    this.disposed = true;
    this.initEpoch += 1;
    if (typeof window !== 'undefined') {
      window.removeEventListener('resize', this.handleResize);
      window.removeEventListener('orientationchange', this.handleOrientationChange);
      window.visualViewport?.removeEventListener('resize', this.handleResize);
      if (this.orientationRafId !== null) {
        window.cancelAnimationFrame(this.orientationRafId);
        this.orientationRafId = null;
      }
    }
    if (this.canvas && typeof this.canvas.removeEventListener === 'function') {
      this.canvas.removeEventListener('webglcontextlost', this.handleWebGLContextLost, false);
      this.canvas.removeEventListener('webglcontextrestored', this.handleWebGLContextRestored, false);
    }
    if (this.fallbackRenderer) {
      this.fallbackRenderer.dispose();
      this.fallbackRenderer = null;
    }
    if (this.replacementCanvas) {
      this.replacementCanvas.remove();
      if (this.canvas?.style) {
        this.canvas.style.display = '';
      }
      this.replacementCanvas = null;
    }
    this.roomLayer.dispose();
    this.blueprintGrid.dispose();
    this.ySortedLayer.dispose();
    this.lightingLayer.dispose();
    clearPixiTextureCaches();
    if (this.webglRenderer) {
      this.safeDestroyWebGLRenderer(this.webglRenderer);
      this.webglRenderer = null;
    }
    this.webglReady = false;
    this.mounted = false;
    this.canvas = null;
  }
}

/** Registers the PixiJS v8 WebGL 2.5D backend under `'pixi'` in `rendererContract`. */
export function registerPixiRendererBackend(): void {
  registerRendererBackend('pixi', (canvas) => new PixiGameRenderer(canvas));
}

registerPixiRendererBackend();
