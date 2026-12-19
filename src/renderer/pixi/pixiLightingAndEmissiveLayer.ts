import { Container, Graphics, RenderTexture, Sprite, Texture, type Renderer } from 'pixi.js';
import { ARENA_CONFIG, type AestheticThemeConfig, type BiomePalette } from '../../core/config';
import { getCityHubState } from '../../core/hub/cityHubState';
import type { GamePhase, RoomLayout } from '../../core/types';
import type { World } from '../../core/World';
import type { PointerState } from '../../engine/InputManager';
import { getBiomeAtmosphereProfile } from '../depth/biomeAmbientAtmosphere';
import { getRoomArchitectureDescriptor } from '../depth/biomeArchitectureBake';
import { collectRoomLightSources } from '../layers/lightingLayer';
import { resolveRoomLightingMood } from '../layers/roomAtmosphere';
import {
  computePixiPerformanceBudget,
  getRadialLightTexture,
  parseColorHex,
  PIXI_BONE_HEX,
  PIXI_GOLD_HEX,
} from './pixiColorAndTextureUtils';
import { drawPixiEmissiveCombatLayer, drawPixiScreenOverlay } from './pixiEmissiveCombatDrawing';
import {
  createBloom,
  drawSelectiveEmissiveBloom,
  type BloomController,
  type BloomQuality,
} from '../visualStyle/bloomPipeline';

/** Computes ambient 2D LightMap clear color (NO PBR normal maps; pure 2D GPU multiply). */
export function resolveAmbientLightMapColor(room: RoomLayout, phase: GamePhase): [number, number, number, number] {
  if (phase === 'hub') return [0.74, 0.76, 0.82, 1];
  const mood = resolveRoomLightingMood(room);
  const base = mood === 'bright_atrium' ? 0.8 : mood === 'balanced' ? 0.56 : 0.36;
  if (room.biomeId === 'lava') return [Math.min(1, base + 0.08), base * 0.88, base * 0.82, 1];
  if (room.biomeId === 'ice') return [base * 0.86, Math.min(1, base + 0.04), Math.min(1, base + 0.1), 1];
  if (room.biomeId === 'toxic') return [base * 0.9, Math.min(1, base + 0.06), base * 0.82, 1];
  if (room.biomeId === 'void') return [base * 0.92, base * 0.8, Math.min(1, base + 0.08), 1];
  return [base, base + 0.02, Math.min(1, base + 0.06), 1];
}

/**
 * 2D GPU LightMap (`RenderTexture` + `multiply`) with radial additive lights & diagonal
 * volumetric light shafts (`add`), plus an un-darkened Emissive Layer rendered ABOVE
 * darkness for projectiles, 2-HP heavy telegraphs, and strict 0.16s parry arcs (60 FPS mobile budget).
 */
export class PixiLightingAndEmissiveLayer {
  public readonly lightMapSprite = new Sprite(Texture.EMPTY);
  public readonly volumetricGfx = new Graphics();
  public readonly bloomContainer = new Container();
  public readonly emissiveWorldContainer = new Container();
  public readonly screenOverlayGfx = new Graphics();

  private readonly lightPassScene = new Container();
  private readonly lightSpritePool: Sprite[] = [];
  private readonly emissiveGfx = new Graphics();
  private readonly emissiveBloomGfx = new Graphics();
  private readonly bloom: BloomController;

  private lightMapRT: RenderTexture | null = null;
  private rtWidth = 0;
  private rtHeight = 0;
  private rtScale = 0.75;

  constructor() {
    this.lightMapSprite.label = 'pixi_lightmap_multiply';
    this.lightMapSprite.blendMode = 'multiply';

    this.volumetricGfx.label = 'pixi_volumetric_shafts';
    this.volumetricGfx.blendMode = 'add';

    this.bloomContainer.label = 'pixi_bloom_additive';
    this.emissiveBloomGfx.label = 'pixi_emissive_bloom_gfx';
    this.bloom = createBloom(this.bloomContainer, 'high');
    this.bloomContainer.addChild(this.volumetricGfx, this.emissiveBloomGfx);

    this.emissiveWorldContainer.label = 'pixi_emissive_above_darkness';
    this.emissiveGfx.label = 'pixi_emissive_combat_gfx';
    this.emissiveWorldContainer.addChild(this.emissiveGfx);

    this.screenOverlayGfx.label = 'pixi_screen_overlay';
  }

  public get hasLightMapRenderTexture(): boolean {
    return this.lightMapRT !== null && !this.lightMapRT.destroyed;
  }

  public get bloomQuality(): BloomQuality {
    return this.bloom.quality;
  }

  public setBloomQuality(quality: BloomQuality): void {
    this.bloom.setQuality(quality);
  }

  public update(
    renderer: Renderer | null,
    world: World,
    palette: BiomePalette,
    theme: AestheticThemeConfig,
    pointer: PointerState,
    phase: GamePhase,
    viewportWidth: number,
    viewportHeight: number,
    alpha: number,
    clock: number,
  ): void {
    const budget = computePixiPerformanceBudget(viewportWidth);
    const hub = phase === 'hub' ? getCityHubState(world) : null;
    const isHub = hub !== null;
    const roomW = hub ? hub.width : world.room.width;
    const roomH = hub ? hub.height : world.room.height;

    this.updateLightMapPass(renderer, world, palette, phase, roomW, roomH, budget.lightMapScale, budget.maxLights, clock);
    this.drawVolumetricShafts(world, isHub, clock);
    if (this.bloom.quality === 'off') {
      this.emissiveBloomGfx.clear();
    } else {
      drawSelectiveEmissiveBloom(this.emissiveBloomGfx, world, alpha);
    }
    drawPixiEmissiveCombatLayer(this.emissiveGfx, world, alpha, budget.maxParticles);
    drawPixiScreenOverlay(this.screenOverlayGfx, world, pointer, theme, phase, viewportWidth, viewportHeight);
  }

  private ensureLightMapRT(roomW: number, roomH: number, scale: number): void {
    const targetW = Math.max(16, Math.round(roomW * scale));
    const targetH = Math.max(16, Math.round(roomH * scale));
    if (this.lightMapRT && !this.lightMapRT.destroyed && this.rtWidth === targetW && this.rtHeight === targetH) {
      return;
    }
    if (this.lightMapRT && !this.lightMapRT.destroyed) {
      this.lightMapRT.destroy(true);
    }
    this.lightMapRT = RenderTexture.create({ width: targetW, height: targetH, resolution: 1 });
    this.rtWidth = targetW;
    this.rtHeight = targetH;
    this.rtScale = scale;
    this.lightMapSprite.texture = this.lightMapRT;
    this.lightMapSprite.position.set(0, 0);
    this.lightMapSprite.scale.set(roomW / targetW, roomH / targetH);
  }

  private acquireLightSprite(index: number): Sprite {
    let sp = this.lightSpritePool[index];
    if (!sp) {
      sp = new Sprite(getRadialLightTexture(128));
      sp.anchor.set(0.5, 0.5);
      sp.blendMode = 'add';
      this.lightSpritePool.push(sp);
      this.lightPassScene.addChild(sp);
    }
    sp.visible = true;
    return sp;
  }

  private updateLightMapPass(
    renderer: Renderer | null,
    world: World,
    palette: BiomePalette,
    phase: GamePhase,
    roomW: number,
    roomH: number,
    scale: number,
    maxLights: number,
    clock: number,
  ): void {
    if (!renderer) return;
    this.ensureLightMapRT(roomW, roomH, scale);
    if (!this.lightMapRT) return;

    let usedSprites = 0;
    const hub = phase === 'hub' ? getCityHubState(world) : null;
    if (hub) {
      const count = Math.min(maxLights, hub.lights.length);
      for (let i = 0; i < count; i++) {
        const l = hub.lights[i];
        const sp = this.acquireLightSprite(usedSprites++);
        sp.position.set(l.x * this.rtScale, l.y * this.rtScale);
        const d = l.radius * 2 * this.rtScale;
        sp.width = d;
        sp.height = d;
        sp.tint = parseColorHex(l.color, PIXI_GOLD_HEX);
        sp.alpha = Math.min(0.95, l.intensity * 1.45);
      }
    } else {
      const sources = collectRoomLightSources(world, palette, clock);
      const count = Math.min(maxLights, sources.length);
      for (let i = 0; i < count; i++) {
        const s = sources[i];
        if (s.alpha <= 0.005) continue;
        const sp = this.acquireLightSprite(usedSprites++);
        sp.position.set(s.x * this.rtScale, s.y * this.rtScale);
        const d = s.radius * 2.15 * this.rtScale;
        sp.width = d;
        sp.height = d;
        sp.tint = parseColorHex(s.color, PIXI_BONE_HEX);
        sp.alpha = Math.min(0.95, s.alpha * 2.4);
      }
    }

    for (let i = usedSprites; i < this.lightSpritePool.length; i++) {
      this.lightSpritePool[i].visible = false;
    }

    renderer.render({
      container: this.lightPassScene,
      target: this.lightMapRT,
      clear: true,
      clearColor: resolveAmbientLightMapColor(world.room, phase),
    });
  }

  private drawVolumetricShafts(world: World, isHub: boolean, clock: number): void {
    const g = this.volumetricGfx;
    g.clear();
    if (isHub) return;

    const room = world.room;
    const w = ARENA_CONFIG.wallThickness;
    const innerW = room.width - w * 2;
    const innerH = room.height - w * 2;
    const profile = getBiomeAtmosphereProfile(room);
    const desc = getRoomArchitectureDescriptor(room);
    const threatDamp = world.bossBeams.length > 0 || world.mortarTelegraphs.length > 0 ? 0.55 : 1.0;
    const shaftCol = parseColorHex(profile.shaftColor, parseColorHex(profile.coolColor, 0x7dd3fc));
    const shaftCount = room.shape === 'gallery' ? 4 : 3;
    const step = innerW / (shaftCount + 0.6);
    const skew = innerH * desc.skylightAngle;

    for (let i = 0; i < shaftCount; i++) {
      const shimmer = 0.84 + 0.16 * Math.sin(clock * 1.15 + i * 2.1);
      const bx = w + step * (i + 0.4);
      const bw = Math.min(128, step * 0.36);
      g.poly([
        bx, w,
        bx + bw, w,
        bx + bw - skew * 0.72, w + innerH * 0.84,
        bx - skew * 0.72, w + innerH * 0.84,
      ]).fill({ color: shaftCol, alpha: 0.085 * shimmer * threatDamp });
    }
  }

  public clearRoomCaches(): void {
    if (this.lightMapRT && !this.lightMapRT.destroyed) this.lightMapRT.destroy(true);
    this.lightMapRT = null;
    this.rtWidth = 0;
    this.rtHeight = 0;
    this.lightMapSprite.texture = Texture.EMPTY;
    this.volumetricGfx.clear();
    this.emissiveBloomGfx.clear();
    this.emissiveGfx.clear();
    this.screenOverlayGfx.clear();
  }

  public dispose(): void {
    this.clearRoomCaches();
    this.bloom.dispose();
    this.lightPassScene.destroy({ children: true });
    this.lightSpritePool.length = 0;
    this.lightMapSprite.destroy();
    this.bloomContainer.destroy({ children: true });
    this.emissiveWorldContainer.destroy({ children: true });
    this.screenOverlayGfx.destroy();
  }
}
