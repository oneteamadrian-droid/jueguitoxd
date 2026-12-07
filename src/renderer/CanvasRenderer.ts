import { AESTHETIC_THEMES, BIOME_PALETTES } from '../core/config';
import type { GamePhase, ResolvedAesthetic } from '../core/types';
import type { World } from '../core/World';
import type { Camera } from '../engine/Camera';
import type { PointerState } from '../engine/InputManager';
import { drawPet, drawPlayer } from './layers/actorsLayer';
import { drawCityHubWorld } from './layers/cityHubLayer';
import { drawBiomeTraps, drawFloorDecals, drawStyledFloor } from './layers/arenaFloorLayer';
import { drawArenaFloorProps } from './layers/arenaFloorPropsLayer';
import { drawArenaProps } from './layers/arenaPropsLayer';
import { drawWallsAndBlocks } from './layers/arenaWallsLayer';
import {
  drawNarrativeShrine,
  drawRouteDoorsAndTooltips,
  drawSecretWallAndDust,
} from './layers/doorsAndSecretsLayer';
import {
  drawBeamFlashes,
  drawHazards,
  drawMortarTelegraphs,
  drawPickups,
  drawShockwaves,
  drawSlashes,
  drawStatusZones,
  drawTrackingBeam,
} from './layers/combatFieldLayer';
import {
  drawFloatingTexts,
  drawParticles,
  drawProjectiles,
} from './layers/combatFeedbackLayer';
import {
  drawAmbientMotes,
  drawDashGhosts,
  drawMuzzleFlashes,
  drawReticle,
} from './layers/effectsOverlayLayer';
import { drawAtmosphericVignette, drawSceneLighting } from './layers/lightingLayer';
import { drawBossBeamTelegraphs } from './layers/bossTelegraphsLayer';
import {
  drawClassPlayerOverlays,
  drawClassSkillZones,
  drawEnemyClassStatuses,
} from './layers/classSkillsLayer';
import { drawEnemies } from './layers/enemiesLayer';
import { drawTurretPods, drawWeaponChargeIndicator } from './layers/exoticProjectilesLayer';
import { drawRoomNpc, drawWeaponDrop } from './layers/npcStationsLayer';
import { drawOffscreenIndicators } from './layers/offscreenIndicatorsLayer';
import { drawChainArcs, drawOrbitalOrbs } from './layers/relicEffectsLayer';
import {
  drawBonusAltar,
  drawChallengeObelisk,
  drawGashaponMachine,
} from './layers/sanctuaryStationsLayer';

/**
 * Pure presentation layer with sharp, mature, aggressive high-contrast visuals
 * supporting 8 switchable & biome-fused aesthetics (Brutalism, Gothic, Cyberpunk,
 * Y2K Chrome, Steampunk, Nanopunk, Futurism, Classic Dark).
 */
export class CanvasRenderer {
  public viewportWidth = 1280;
  public viewportHeight = 720;

  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private dpr = 1;
  private pulseClock = 0;
  private orientationRafId: number | null = null;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    const context = canvas.getContext('2d');
    if (!context) {
      throw new Error('Could not acquire 2D canvas context');
    }
    this.ctx = context;
    this.resize();
    window.addEventListener('resize', this.handleResize);
    window.addEventListener('orientationchange', this.handleOrientationChange);
    window.visualViewport?.addEventListener('resize', this.handleResize);
  }

  private readonly handleResize = (): void => {
    this.resize();
  };

  private readonly handleOrientationChange = (): void => {
    this.resize();
    if (this.orientationRafId !== null) {
      window.cancelAnimationFrame(this.orientationRafId);
    }
    this.orientationRafId = window.requestAnimationFrame(() => {
      this.orientationRafId = null;
      this.resize();
    });
  };

  public resize(): void {
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    const parent = this.canvas.parentElement;
    const vv = window.visualViewport;
    const measuredW = parent?.clientWidth || (vv ? Math.round(vv.width) : window.innerWidth);
    const measuredH = parent?.clientHeight || (vv ? Math.round(vv.height) : window.innerHeight);
    this.viewportWidth = Math.max(1, Math.round(measuredW || window.innerWidth));
    this.viewportHeight = Math.max(1, Math.round(measuredH || window.innerHeight));
    this.canvas.width = Math.max(1, Math.floor(this.viewportWidth * this.dpr));
    this.canvas.height = Math.max(1, Math.floor(this.viewportHeight * this.dpr));
    this.canvas.style.width = `${this.viewportWidth}px`;
    this.canvas.style.height = `${this.viewportHeight}px`;
  }

  public destroy(): void {
    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('orientationchange', this.handleOrientationChange);
    window.visualViewport?.removeEventListener('resize', this.handleResize);
    if (this.orientationRafId !== null) {
      window.cancelAnimationFrame(this.orientationRafId);
      this.orientationRafId = null;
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
    this.pulseClock += realDt;
    const ctx = this.ctx;
    const palette = BIOME_PALETTES[world.room.biomeIndex % BIOME_PALETTES.length];
    const resolvedStyle: ResolvedAesthetic = world.resolveAesthetic();
    const theme = AESTHETIC_THEMES[resolvedStyle];
    const zoom = Math.max(0.5, camera.zoom);

    ctx.save();
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);

    // Outer abyss backdrop
    ctx.fillStyle = palette.voidFill;
    ctx.fillRect(0, 0, this.viewportWidth, this.viewportHeight);

    ctx.save();
    ctx.translate(
      this.viewportWidth * 0.5 + camera.shakeX * zoom,
      this.viewportHeight * 0.5 + camera.shakeY * zoom,
    );
    ctx.scale(zoom, zoom);
    ctx.translate(-camera.x, -camera.y);

    if (phase === 'hub') {
      drawCityHubWorld(ctx, world, this.pulseClock);
      drawShockwaves(ctx, world);
      drawDashGhosts(ctx, world);
      drawPlayer(ctx, world, alpha, this.pulseClock);
      drawClassPlayerOverlays(ctx, world, alpha, this.pulseClock);
      drawWeaponChargeIndicator(ctx, world, alpha);
      drawMuzzleFlashes(ctx, world);
      drawSlashes(ctx, world);
      drawBeamFlashes(ctx, world);
      drawProjectiles(ctx, world, alpha, this.pulseClock);
      drawParticles(ctx, world);
      drawAmbientMotes(ctx, world, theme);
      drawFloatingTexts(ctx, world);
      ctx.restore();
      if (pointer.inside) drawReticle(ctx, world, pointer, theme);
      ctx.restore();
      return;
    }

    drawStyledFloor(ctx, world, palette, theme, this.pulseClock);
    drawFloorDecals(ctx, world);
    drawBiomeTraps(ctx, world, this.pulseClock);
    drawArenaFloorProps(ctx, world, palette, this.pulseClock);
    drawStatusZones(ctx, world, this.pulseClock);
    drawClassSkillZones(ctx, world, this.pulseClock);
    drawSceneLighting(ctx, world, palette, this.pulseClock);
    drawMortarTelegraphs(ctx, world);
    drawBossBeamTelegraphs(ctx, world, this.pulseClock);
    drawWallsAndBlocks(ctx, world, palette, theme);
    drawSecretWallAndDust(ctx, world, this.pulseClock);
    drawRouteDoorsAndTooltips(ctx, world, palette, theme, this.pulseClock);
    drawArenaProps(ctx, world, palette, theme, this.pulseClock);

    // Sanctuary Landmarks (Gashapon, Sacrifice Altar, Challenge Obelisk, Narrative Event Shrine)
    if (world.room.gashapon) {
      drawGashaponMachine(ctx, world, this.pulseClock);
    }
    if (world.room.bonusAltar) {
      drawBonusAltar(ctx, world, this.pulseClock);
    }
    if (world.room.challengeObelisk) {
      drawChallengeObelisk(ctx, world, this.pulseClock);
    }
    if (world.room.narrativeLandmark) {
      drawNarrativeShrine(ctx, world, this.pulseClock);
    }

    // Occasional Stage NPCs (Herrero / Curandero) & Weapon Pedestals
    if (world.room.npc) {
      drawRoomNpc(ctx, world, this.pulseClock);
    }
    if (world.room.weaponDrop && !world.room.weaponDrop.collected) {
      drawWeaponDrop(ctx, world, this.pulseClock);
    }

    drawHazards(ctx, world, this.pulseClock);
    drawPickups(ctx, world);
    drawShockwaves(ctx, world);
    drawTrackingBeam(ctx, world);
    drawEnemies(ctx, world, alpha, this.pulseClock);
    drawEnemyClassStatuses(ctx, world, alpha, this.pulseClock);
    if (world.pet) {
      drawPet(ctx, world.pet, alpha);
    }
    drawDashGhosts(ctx, world);
    drawTurretPods(ctx, world);
    drawPlayer(ctx, world, alpha, this.pulseClock);
    drawClassPlayerOverlays(ctx, world, alpha, this.pulseClock);
    drawWeaponChargeIndicator(ctx, world, alpha);
    drawOrbitalOrbs(ctx, world, alpha, this.pulseClock);
    drawMuzzleFlashes(ctx, world);
    drawSlashes(ctx, world);
    drawBeamFlashes(ctx, world);
    drawChainArcs(ctx, world, this.pulseClock);
    drawProjectiles(ctx, world, alpha, this.pulseClock);
    drawParticles(ctx, world);
    drawAmbientMotes(ctx, world, theme);
    drawFloatingTexts(ctx, world);

    ctx.restore();

    // Crisp biome- & mood-tuned atmospheric edge vignette + low-HP / boss tension pulse
    drawAtmosphericVignette(ctx, world, theme, this.viewportWidth, this.viewportHeight, this.pulseClock);

    // Discrete Y2K perimeter threat & unlocked-exit indicators for offscreen targets
    if (phase === 'playing') {
      drawOffscreenIndicators(
        ctx,
        world,
        camera,
        this.viewportWidth,
        this.viewportHeight,
        this.pulseClock,
      );
    }

    // Custom sharp tactical crosshair during active play
    if (phase === 'playing' && pointer.inside) {
      drawReticle(ctx, world, pointer, theme);
    }

    ctx.restore();
  }
}
