/**
 * What both comparable paths share: the abyss, the filters and the bloom of the hybrid backend, in the same order and
 * with the same settings. Only the world and its three data channels change from one path to the other.
 */
import { Container, Rectangle, Sprite, WebGLRenderer, type Texture, type TextureSource } from 'pixi.js';
import { createDeferredLightingFilter } from '../../renderer/hybrid/deferredLightingFilter';
import { createGlowGuardFilter } from '../../renderer/hybrid/glowGuardFilter';
import { createGpuLivingWorldLayer } from '../../renderer/hybrid/gpuLivingWorldLayer';
import { createParallaxAbyssLayer } from '../../renderer/hybrid/parallaxAbyssLayer';
import { createHybridPostFx } from '../../renderer/hybrid/postFxFilters';
import type { DynamicLightsSnapshot } from '../../renderer/rendererContract';
import { FRAME_SEC, type SpikeScene } from './spikeScene';

export interface Viewport { readonly width: number; readonly height: number; readonly dpr: number }

export interface SpikeWorld {
  /** Goes where the scene goes: under the lighting filter. */
  readonly view: Container;
  readonly normals: TextureSource;
  readonly emission: Texture;
  readonly mask: TextureSource;
  draw(renderer: WebGLRenderer, scene: SpikeScene, timeSec: number): void;
}

/** One way of drawing the scene, start to finish. */
export interface SpikePath {
  readonly canvas: HTMLCanvasElement;
  readonly gl: WebGL2RenderingContext;
  /** `effects` off leaves the bare world: no lighting, bloom or colour filters. */
  render(frame: number, effects?: boolean): void;
  dispose(): void;
}

export async function createSpikePath(
  canvas: HTMLCanvasElement, scene: SpikeScene, viewport: Viewport, lights: DynamicLightsSnapshot,
  createWorld: (renderer: WebGLRenderer) => SpikeWorld,
): Promise<SpikePath> {
  const { width, height, dpr } = viewport;
  const renderer = new WebGLRenderer();
  await renderer.init({
    canvas, width, height, resolution: dpr, autoDensity: false, antialias: false, backgroundColor: 0x05070c, powerPreference: 'high-performance',
  });
  const world = createWorld(renderer);
  const stage = new Container();
  const glow = new Container();
  const core = new Sprite(world.emission);
  const wide = new Sprite(world.emission);
  const abyss = createParallaxAbyssLayer(width, height);
  const living = createGpuLivingWorldLayer(width, height);
  const lighting = createDeferredLightingFilter();
  const guard = createGlowGuardFilter();
  for (const sprite of [core, wide]) sprite.setSize(width, height);
  glow.addChild(living.rays, core, wide);
  stage.addChild(abyss.container, world.view, glow, living.container);
  const postFx = createHybridPostFx(stage, core, { quality: 'high', bloomWideLayer: wide, dedicatedEmissive: true });
  lighting.setNormalSource(world.normals);
  lighting.setCombatMask(world.mask);
  guard.setCombatMask(world.mask);
  if (!lighting.filter || !guard.filter) throw new Error('Los filtros no se han creado');
  world.view.filters = [lighting.filter];
  glow.filters = [guard.filter];
  const screen = new Rectangle(0, 0, width, height);
  world.view.filterArea = glow.filterArea = stage.filterArea = screen;

  return {
    canvas,
    gl: renderer.gl,
    render(frame, effects = true) {
      scene.pose(frame);
      const timeSec = frame * FRAME_SEC;
      const { biomeId } = scene.world.room;
      const projection = scene.camera.getAimProjection();
      const common = { biomeId, camX: projection.aimX, camY: projection.aimY, timeSec, quality: 'high', visible: true } as const;
      living.update({ ...common, localPlayerHp: scene.world.getLocalPlayer().hp });
      world.draw(renderer, scene, timeSec);
      lighting.update({
        world: scene.world, camera: scene.camera, pointer: scene.pointer, lightsSnapshot: lights, viewportWidth: width, viewportHeight: height,
        quality: 'high', alpha: 1, timeSec, isHub: false, cameraProjection: projection,
      });
      abyss.update(common);
      postFx.updateFrame({ dtSec: FRAME_SEC, timeSec, biomeId, hitFlash01: 0, lowHpRatio: 0, degradeTier: 0, aspectRatio: width / height });
      if (effects) {
        renderer.render({ container: stage });
        return;
      }
      const stageFilters = [...(stage.filters ?? [])];
      const viewFilters = [...(world.view.filters ?? [])];
      stage.filters = [];
      world.view.filters = [];
      glow.visible = false;
      renderer.render({ container: stage });
      stage.filters = stageFilters;
      world.view.filters = viewFilters;
      glow.visible = true;
    },
    dispose() { renderer.destroy({ removeView: true }); },
  };
}
