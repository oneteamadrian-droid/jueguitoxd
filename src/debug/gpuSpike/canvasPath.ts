/** Path B: the world painted on canvases and uploaded, like today, but only with what the GPU path also draws. */
import { CanvasSource, Sprite, Texture } from 'pixi.js';
import { AESTHETIC_THEMES, BIOME_PALETTES } from '../../core/config';
import { BLOOM_LIMITS } from '../../data/combatReadability';
import { beginActorFrame } from '../../renderer/atlas/actorAtlas';
import { drawQueuedActorEmission } from '../../renderer/atlas/actorFrameQueue';
import { drawBakedRoomArchitecture } from '../../renderer/depth/biomeArchitectureBake';
import { drawYSortedWorld } from '../../renderer/depth/ySortedWorldLayer';
import { applyBufferCamera } from '../../renderer/hybrid/bufferCamera';
import { createCombatMaskState, ensureCombatMaskSurface, renderCombatMaskFrame } from '../../renderer/hybrid/combatMaskPass';
import { EMISSIVE_BUFFER_SCALE, getOrBakeRoomEmissiveMask } from '../../renderer/hybrid/emissiveBufferPass';
import { HYBRID_EMPTY_ENEMY } from '../../renderer/hybrid/hybridFallbackHelper';
import { createNormalBufferState, ensureNormalBufferSurface, renderNormalBufferFrame } from '../../renderer/hybrid/roomNormalMapBake';
import { drawFloorDecals } from '../../renderer/layers/arenaFloorLayer';
import { drawParticles, drawProjectiles } from '../../renderer/layers/combatFeedbackLayer';
import { playerProjectileColor } from '../../renderer/layers/drawUtils';
import type { SpikeWorld, Viewport } from './spikePipeline';
import type { SpikeScene } from './spikeScene';

function createSurface(width: number, height: number): CanvasRenderingContext2D {
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(width);
  canvas.height = Math.round(height);
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('No hay canvas 2D');
  return ctx;
}

function requireCanvas(canvas: HTMLCanvasElement | null | undefined): HTMLCanvasElement {
  if (!canvas) throw new Error('No hay canvas 2D');
  return canvas;
}

export function createCanvasWorld({ width, height, dpr }: Viewport): SpikeWorld {
  const color = createSurface(width * dpr, height * dpr);
  const glow = createSurface(width * EMISSIVE_BUFFER_SCALE, height * EMISSIVE_BUFFER_SCALE);
  const normal = createNormalBufferState();
  ensureNormalBufferSurface(normal, width, height, 'high');
  const mask = createCombatMaskState();
  ensureCombatMaskSurface(mask, width, height);

  const data = (resource: HTMLCanvasElement): CanvasSource =>
    new CanvasSource({ resource, resolution: 1, autoDensity: false, alphaMode: 'no-premultiply-alpha' });
  const colorSource = new CanvasSource({ resource: color.canvas, resolution: dpr, autoDensity: false });
  const glowSource = new CanvasSource({ resource: glow.canvas, resolution: 1, autoDensity: false });
  const normals = data(requireCanvas(normal.canvas));
  const maskSource = data(requireCanvas(mask.mask?.canvas));
  const view = new Sprite(new Texture({ source: colorSource }));
  view.setSize(width, height);

  const paintColor = ({ world, camera }: SpikeScene, timeSec: number): void => {
    const palette = BIOME_PALETTES[world.room.biomeIndex % BIOME_PALETTES.length];
    const theme = AESTHETIC_THEMES[world.resolveAesthetic()];
    beginActorFrame(camera.zoom * dpr);
    color.save();
    color.clearRect(0, 0, color.canvas.width, color.canvas.height);
    applyBufferCamera(color, dpr, { camera, cameraView: null, viewportWidth: width, viewportHeight: height });
    drawBakedRoomArchitecture(color, world.room, palette, theme, 0, true);
    drawFloorDecals(color, world, timeSec);
    drawYSortedWorld(color, world, palette, theme, 1, timeSec);
    drawParticles(color, world);
    drawProjectiles(color, world, 1, timeSec);
    color.restore();
  };

  const paintGlow = ({ world, camera }: SpikeScene): void => {
    glow.save();
    glow.fillStyle = '#000000';
    glow.fillRect(0, 0, glow.canvas.width, glow.canvas.height);
    applyBufferCamera(glow, EMISSIVE_BUFFER_SCALE, { camera, cameraView: null, viewportWidth: width, viewportHeight: height });
    const room = getOrBakeRoomEmissiveMask(world.room);
    glow.globalAlpha = BLOOM_LIMITS.roomEmissive;
    if (room) glow.drawImage(room, 0, 0);
    glow.globalCompositeOperation = 'lighter';
    glow.globalAlpha = 0.9;
    drawQueuedActorEmission(glow);
    world.projectiles.forEachActive((shot) => {
      glow.fillStyle = shot.owner === 'enemy' ? shot.color : playerProjectileColor(shot);
      glow.beginPath();
      glow.arc(shot.x, shot.y, shot.radius * 1.2, 0, Math.PI * 2);
      glow.fill();
    });
    glow.restore();
  };

  return {
    view,
    normals,
    emission: new Texture({ source: glowSource }),
    mask: maskSource,
    draw(_renderer, scene, timeSec) {
      const { world, camera } = scene;
      paintColor(scene, timeSec);
      renderNormalBufferFrame(normal, world, camera, width, height, 'high', false, null);
      paintGlow(scene);
      renderCombatMaskFrame(mask, {
        world, camera, cameraView: null, viewportWidth: width, viewportHeight: height, enemyVisualState: HYBRID_EMPTY_ENEMY, alpha: 1, timeSec, isHub: false,
      });
      for (const source of [colorSource, normals, glowSource, maskSource]) source.update();
    },
  };
}
