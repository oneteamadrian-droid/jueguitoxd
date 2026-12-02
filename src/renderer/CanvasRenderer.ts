import {
  AESTHETIC_THEMES,
  ARENA_CONFIG,
  BIOME_PALETTES,
  PET_CONFIGS,
  WEAPON_META_MAP,
  type AestheticThemeConfig,
  type BiomePalette,
} from '../core/config';
import type {
  EnemyEntity,
  GamePhase,
  HazardEntity,
  ObstacleRect,
  PetEntity,
  PlayerEntity,
  ResolvedAesthetic,
} from '../core/types';
import type { World } from '../core/World';
import type { Camera } from '../engine/Camera';
import type { PointerState } from '../engine/InputManager';
import { ENEMY_CONFIGS } from '../entities/Enemy';
import { drawCharacterSprite } from './CharacterSprite';

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

const INK = '#09090d';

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

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    const context = canvas.getContext('2d');
    if (!context) {
      throw new Error('Could not acquire 2D canvas context');
    }
    this.ctx = context;
    this.resize();
    window.addEventListener('resize', this.handleResize);
  }

  private readonly handleResize = (): void => {
    this.resize();
  };

  public resize(): void {
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.viewportWidth = window.innerWidth;
    this.viewportHeight = window.innerHeight;
    this.canvas.width = Math.max(1, Math.floor(this.viewportWidth * this.dpr));
    this.canvas.height = Math.max(1, Math.floor(this.viewportHeight * this.dpr));
    this.canvas.style.width = `${this.viewportWidth}px`;
    this.canvas.style.height = `${this.viewportHeight}px`;
  }

  public destroy(): void {
    window.removeEventListener('resize', this.handleResize);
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

    ctx.save();
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);

    // Outer abyss backdrop
    ctx.fillStyle = palette.voidFill;
    ctx.fillRect(0, 0, this.viewportWidth, this.viewportHeight);

    const viewLeft = this.viewportWidth * 0.5 - camera.x + camera.shakeX;
    const viewTop = this.viewportHeight * 0.5 - camera.y + camera.shakeY;

    ctx.save();
    ctx.translate(viewLeft, viewTop);

    this.drawStyledFloor(ctx, world, palette, theme);
    this.drawFloorDecals(ctx, world);
    this.drawBiomeTraps(ctx, world);
    this.drawStatusZones(ctx, world);
    this.drawDynamicLighting(ctx, world, palette);
    this.drawMortarTelegraphs(ctx, world);
    this.drawWallsAndBlocks(ctx, world, palette, theme);
    this.drawExitGate(ctx, world, palette, theme);
    this.drawObstacles(ctx, world, palette, theme);

    // Sanctuary Landmarks (Gashapon, Sacrifice Altar, Challenge Obelisk)
    if (world.room.gashapon) {
      this.drawGashaponMachine(ctx, world);
    }
    if (world.room.bonusAltar) {
      this.drawBonusAltar(ctx, world);
    }
    if (world.room.challengeObelisk) {
      this.drawChallengeObelisk(ctx, world);
    }

    // Occasional Stage NPCs (Herrero / Curandero) & Weapon Pedestals
    if (world.room.npc) {
      this.drawRoomNpc(ctx, world);
    }
    if (world.room.weaponDrop && !world.room.weaponDrop.collected) {
      this.drawWeaponDrop(ctx, world);
    }

    this.drawHazards(ctx, world);
    this.drawPickups(ctx, world);
    this.drawShockwaves(ctx, world);
    this.drawTrackingBeam(ctx, world);
    this.drawEnemies(ctx, world, alpha);
    if (world.pet) {
      this.drawPet(ctx, world.pet, alpha);
    }
    this.drawDashGhosts(ctx, world);
    this.drawPlayer(ctx, world, alpha);
    this.drawMuzzleFlashes(ctx, world);
    this.drawSlashes(ctx, world);
    this.drawBeamFlashes(ctx, world);
    this.drawProjectiles(ctx, world, alpha);
    this.drawParticles(ctx, world);
    this.drawAmbientMotes(ctx, world, theme);
    this.drawFloatingTexts(ctx, world);

    ctx.restore();

    // Crisp atmospheric edge vignette + low-HP / boss tension pulse
    this.drawVignette(ctx, world, theme);

    // Custom sharp tactical crosshair during active play
    if (phase === 'playing' && pointer.inside) {
      this.drawReticle(ctx, world, pointer, theme);
    }

    ctx.restore();
  }

  private drawStyledFloor(
    ctx: CanvasRenderingContext2D,
    world: World,
    palette: BiomePalette,
    theme: AestheticThemeConfig,
  ): void {
    const { width, height, floorDetails, isBonusRoom } = world.room;
    const wall = ARENA_CONFIG.wallThickness;
    const innerW = width - wall * 2;
    const innerH = height - wall * 2;

    // 1. Coherent base floor surface
    ctx.fillStyle = isBonusRoom ? '#181422' : palette.floorBase;
    ctx.fillRect(wall, wall, innerW, innerH);

    // 2. Aesthetic tint glaze
    ctx.fillStyle = theme.floorOverlay;
    ctx.fillRect(wall, wall, innerW, innerH);

    // 3. Dramatic central pool of light for high figure-ground readability
    const cx = width * 0.5;
    const cy = height * 0.5;
    const floorGrad = ctx.createRadialGradient(cx, cy, 70, cx, cy, Math.max(width, height) * 0.62);
    floorGrad.addColorStop(0, isBonusRoom ? 'rgba(251, 191, 36, 0.09)' : 'rgba(255, 255, 255, 0.055)');
    floorGrad.addColorStop(0.65, 'rgba(0, 0, 0, 0)');
    floorGrad.addColorStop(1, 'rgba(0, 0, 0, 0.36)');
    ctx.fillStyle = floorGrad;
    ctx.fillRect(wall, wall, innerW, innerH);

    // 4. Distinct architectural floor motifs per Aesthetic Style
    ctx.save();
    ctx.beginPath();
    ctx.rect(wall, wall, innerW, innerH);
    ctx.clip();

    if (theme.pattern === 'brutalism') {
      // Raw monolithic concrete seam blocks + subtle industrial hazard bands near perimeter
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.05)';
      ctx.lineWidth = 1.5;
      for (let x = wall + 128; x < width - wall; x += 128) {
        ctx.beginPath();
        ctx.moveTo(x, wall);
        ctx.lineTo(x, height - wall);
        ctx.stroke();
      }
      for (let y = wall + 128; y < height - wall; y += 128) {
        ctx.beginPath();
        ctx.moveTo(wall, y);
        ctx.lineTo(width - wall, y);
        ctx.stroke();
      }
      // Corner amber hazard stripes
      ctx.strokeStyle = 'rgba(245, 158, 11, 0.16)';
      ctx.lineWidth = 5;
      for (let k = 0; k < 6; k++) {
        const off = k * 20;
        ctx.beginPath();
        ctx.moveTo(wall + off, wall + 16);
        ctx.lineTo(wall + 16 + off, wall);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(width - wall - off, height - wall - 16);
        ctx.lineTo(width - wall - 16 - off, height - wall);
        ctx.stroke();
      }
    } else if (theme.pattern === 'gothic') {
      // Pointed cathedral floor tracery & crimson ritual lines
      ctx.strokeStyle = 'rgba(225, 29, 72, 0.15)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(cx, wall + 20);
      ctx.lineTo(cx, height - wall - 20);
      ctx.moveTo(wall + 20, cy);
      ctx.lineTo(width - wall - 20, cy);
      ctx.stroke();

      // Gothic diamond cathedral rosette
      ctx.strokeStyle = 'rgba(212, 175, 55, 0.16)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(cx, cy - 160);
      ctx.lineTo(cx + 160, cy);
      ctx.lineTo(cx, cy + 160);
      ctx.lineTo(cx - 160, cy);
      ctx.closePath();
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(cx, cy, 112, 0, Math.PI * 2);
      ctx.stroke();
    } else if (theme.pattern === 'cyberpunk') {
      // Glowing perimeter neon data rails + diagonal tech inlays
      ctx.strokeStyle = 'rgba(0, 240, 255, 0.22)';
      ctx.lineWidth = 2;
      ctx.strokeRect(wall + 16, wall + 16, innerW - 32, innerH - 32);
      ctx.strokeStyle = 'rgba(255, 42, 133, 0.15)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(wall + 16, cy);
      ctx.lineTo(cx - 120, cy);
      ctx.lineTo(cx - 80, cy - 40);
      ctx.lineTo(cx + 80, cy - 40);
      ctx.lineTo(cx + 120, cy);
      ctx.lineTo(width - wall - 16, cy);
      ctx.stroke();
    } else if (theme.pattern === 'y2k') {
      // Sharp Y2K liquid-chrome chevrons & star vector crosshairs
      ctx.strokeStyle = 'rgba(226, 232, 240, 0.16)';
      ctx.lineWidth = 2;
      for (const dir of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(cx + dir * 210, cy - 55);
        ctx.lineTo(cx + dir * 155, cy);
        ctx.lineTo(cx + dir * 210, cy + 55);
        ctx.stroke();
      }
      ctx.strokeStyle = 'rgba(163, 230, 53, 0.17)';
      ctx.beginPath();
      ctx.ellipse(cx, cy, 175, 68, -0.22, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(cx, cy, 175, 68, 0.22, 0, Math.PI * 2);
      ctx.stroke();
    } else if (theme.pattern === 'steampunk') {
      // Engraved brass clockwork gear & riveted copper border
      ctx.strokeStyle = 'rgba(217, 119, 6, 0.2)';
      ctx.lineWidth = 2;
      ctx.strokeRect(wall + 14, wall + 14, innerW - 28, innerH - 28);
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(this.pulseClock * 0.08);
      ctx.beginPath();
      ctx.arc(0, 0, 120, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, 82, 0, Math.PI * 2);
      ctx.stroke();
      for (let g = 0; g < 12; g++) {
        const a = (g * Math.PI * 2) / 12;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * 116, Math.sin(a) * 116);
        ctx.lineTo(Math.cos(a) * 134, Math.sin(a) * 134);
        ctx.stroke();
      }
      ctx.restore();
    } else if (theme.pattern === 'nanopunk') {
      // Hexagonal bio-circuit nodes on floor
      ctx.strokeStyle = 'rgba(52, 211, 153, 0.13)';
      ctx.lineWidth = 1.5;
      const hexR = 64;
      for (let row = 0; row < 5; row++) {
        for (let col = 0; col < 8; col++) {
          if ((row + col) % 2 !== 0) continue;
          const hx = wall + 95 + col * 145;
          const hy = wall + 95 + row * 135;
          ctx.beginPath();
          for (let s = 0; s < 6; s++) {
            const a = (s * Math.PI) / 3;
            const px = hx + Math.cos(a) * hexR;
            const py = hy + Math.sin(a) * hexR;
            if (s === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          }
          ctx.closePath();
          ctx.stroke();
        }
      }
    } else if (theme.pattern === 'futurism') {
      // Aerospace chamfered titanium deck plates & luminous lane guides
      ctx.strokeStyle = 'rgba(125, 211, 252, 0.18)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(wall + 40, wall + 20);
      ctx.lineTo(width - wall - 40, wall + 20);
      ctx.moveTo(wall + 40, height - wall - 20);
      ctx.lineTo(width - wall - 40, height - wall - 20);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(248, 250, 252, 0.08)';
      ctx.strokeRect(cx - 210, cy - 130, 420, 260);
    }

    // 5. Angular stone/plate details (never soft blobs)
    for (let i = 0; i < floorDetails.length; i++) {
      const d = floorDetails[i];
      ctx.save();
      ctx.translate(d.x, d.y);
      ctx.rotate(d.rotation);
      if (d.variant === 'stone') {
        ctx.fillStyle = palette.floorSubtle;
        ctx.fillRect(-d.size * 0.55, -d.size * 0.34, d.size * 1.1, d.size * 0.68);
      } else if (d.variant === 'crack') {
        ctx.strokeStyle = 'rgba(6, 6, 10, 0.42)';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(-d.size * 0.5, 0);
        ctx.lineTo(0, -d.size * 0.22);
        ctx.lineTo(d.size * 0.5, d.size * 0.14);
        ctx.stroke();
      } else {
        ctx.fillStyle = palette.floorAccent;
        ctx.fillRect(-2.5, -2.5, 5, 5);
      }
      ctx.restore();
    }

    // 6. Sharp inner perimeter shadow
    const shadowSize = 18;
    ctx.fillStyle = 'rgba(5, 5, 10, 0.4)';
    ctx.fillRect(wall, wall, innerW, shadowSize);
    ctx.fillRect(wall, wall, shadowSize * 0.7, innerH);
    ctx.fillRect(width - wall - shadowSize * 0.7, wall, shadowSize * 0.7, innerH);

    // 7. Boss Arena sigil
    if (world.room.isBossRoom) {
      ctx.strokeStyle = 'rgba(244, 63, 94, 0.3)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(cx, cy, 134, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(cx - 148, cy);
      ctx.lineTo(cx + 148, cy);
      ctx.moveTo(cx, cy - 148);
      ctx.lineTo(cx, cy + 148);
      ctx.stroke();
    }

    ctx.restore();
  }

  private drawFloorDecals(ctx: CanvasRenderingContext2D, world: World): void {
    for (let i = 0; i < world.floorDecals.length; i++) {
      const d = world.floorDecals[i];
      ctx.save();
      ctx.translate(d.x, d.y);
      ctx.rotate(d.rotation);
      ctx.globalAlpha = d.alpha;

      if (d.kind === 'scorch') {
        const g = ctx.createRadialGradient(0, 0, 2, 0, 0, d.radius);
        g.addColorStop(0, d.color);
        g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(0, 0, d.radius, 0, Math.PI * 2);
        ctx.fill();
      } else if (d.kind === 'slash') {
        ctx.strokeStyle = d.color;
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.moveTo(-d.radius, -3);
        ctx.lineTo(d.radius, 3);
        ctx.stroke();
      } else if (d.kind === 'crack') {
        ctx.strokeStyle = d.color;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(-d.radius * 0.8, -d.radius * 0.4);
        ctx.lineTo(0, 0);
        ctx.lineTo(d.radius * 0.8, d.radius * 0.3);
        ctx.moveTo(0, 0);
        ctx.lineTo(-d.radius * 0.3, d.radius * 0.7);
        ctx.stroke();
      } else {
        // Sharp angular battle splatter
        ctx.fillStyle = d.color;
        ctx.beginPath();
        ctx.moveTo(d.radius * 0.7, 0);
        ctx.lineTo(0, d.radius * 0.45);
        ctx.lineTo(-d.radius * 0.65, d.radius * 0.2);
        ctx.lineTo(-d.radius * 0.4, -d.radius * 0.55);
        ctx.lineTo(d.radius * 0.35, -d.radius * 0.4);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }
  }

  private drawBiomeTraps(ctx: CanvasRenderingContext2D, world: World): void {
    for (let i = 0; i < world.biomeTraps.length; i++) {
      const trap = world.biomeTraps[i];
      ctx.save();
      ctx.translate(trap.x, trap.y);

      if (trap.kind === 'spikes') {
        const cycle = trap.cycleTimer % 3.6;
        const warning = cycle >= 1.55 && cycle < 2.2;
        ctx.fillStyle = '#18181b';
        ctx.strokeStyle = trap.active ? '#f43f5e' : warning ? '#f59e0b' : '#3f3f46';
        ctx.lineWidth = 2;
        ctx.fillRect(-trap.radius * 0.78, -trap.radius * 0.78, trap.radius * 1.56, trap.radius * 1.56);
        ctx.strokeRect(-trap.radius * 0.78, -trap.radius * 0.78, trap.radius * 1.56, trap.radius * 1.56);

        for (let sx = -1; sx <= 1; sx++) {
          for (let sy = -1; sy <= 1; sy++) {
            const px = sx * (trap.radius * 0.46);
            const py = sy * (trap.radius * 0.46);
            if (trap.active) {
              ctx.fillStyle = '#f8fafc';
              ctx.beginPath();
              ctx.moveTo(px, py - 10);
              ctx.lineTo(px + 6, py + 5);
              ctx.lineTo(px - 6, py + 5);
              ctx.closePath();
              ctx.fill();
            } else {
              ctx.fillStyle = warning ? '#f59e0b' : '#27272a';
              ctx.fillRect(px - 3, py - 3, 6, 6);
            }
          }
        }
      } else if (trap.kind === 'lava_vent') {
        const cycle = trap.cycleTimer % 3.6;
        const warning = cycle >= 1.55 && cycle < 2.2;
        ctx.fillStyle = trap.active ? 'rgba(249, 115, 22, 0.55)' : warning ? 'rgba(249, 115, 22, 0.24)' : 'rgba(20, 8, 6, 0.55)';
        ctx.strokeStyle = trap.active ? '#fde047' : '#ea580c';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.arc(0, 0, trap.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      } else if (trap.kind === 'ice_patch') {
        ctx.fillStyle = 'rgba(56, 189, 248, 0.16)';
        ctx.strokeStyle = 'rgba(186, 230, 253, 0.45)';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        for (let s = 0; s < 6; s++) {
          const a = (s * Math.PI) / 3 + 0.25;
          const x = Math.cos(a) * trap.radius;
          const y = Math.sin(a) * trap.radius;
          if (s === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      } else if (trap.kind === 'acid_pool') {
        ctx.fillStyle = 'rgba(132, 204, 22, 0.22)';
        ctx.strokeStyle = 'rgba(163, 230, 53, 0.55)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, 0, trap.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      } else {
        // Void Rift
        const cycle = trap.cycleTimer % 3.6;
        const warning = cycle >= 1.55 && cycle < 2.2;
        ctx.fillStyle = trap.active ? 'rgba(236, 72, 153, 0.45)' : warning ? 'rgba(168, 85, 247, 0.24)' : 'rgba(15, 6, 26, 0.6)';
        ctx.strokeStyle = trap.active ? '#f43f5e' : '#a855f7';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(0, -trap.radius);
        ctx.lineTo(trap.radius * 0.85, 0);
        ctx.lineTo(0, trap.radius);
        ctx.lineTo(-trap.radius * 0.85, 0);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  private drawWallsAndBlocks(
    ctx: CanvasRenderingContext2D,
    world: World,
    palette: BiomePalette,
    theme: AestheticThemeConfig,
  ): void {
    const { width, height, wallBlocks } = world.room;
    const w = ARENA_CONFIG.wallThickness;

    ctx.fillStyle = palette.wallFill;
    ctx.fillRect(0, 0, width, w);
    ctx.fillRect(0, height - w, width, w);
    ctx.fillRect(0, 0, w, height);
    ctx.fillRect(width - w, 0, w, height);

    ctx.fillStyle = palette.wallTop;
    ctx.fillRect(5, 5, width - 10, w - 14);
    ctx.fillRect(5, height - w + 4, width - 10, w - 10);
    ctx.fillRect(5, 5, w - 12, height - 10);
    ctx.fillRect(width - w + 7, 5, w - 12, height - 10);

    // Sharp aesthetic accent trim line framing the arena
    ctx.strokeStyle = theme.trimStroke;
    ctx.globalAlpha = 0.55;
    ctx.lineWidth = 2;
    ctx.strokeRect(w - 3, w - 3, width - w * 2 + 6, height - w * 2 + 6);
    ctx.globalAlpha = 1;

    ctx.strokeStyle = INK;
    ctx.lineWidth = 3;
    ctx.strokeRect(w, w, width - w * 2, height - w * 2);

    for (let i = 0; i < wallBlocks.length; i++) {
      this.drawSharpBlock(ctx, wallBlocks[i], palette, theme, true);
    }
  }

  private drawSharpBlock(
    ctx: CanvasRenderingContext2D,
    rect: ObstacleRect,
    palette: BiomePalette,
    theme: AestheticThemeConfig,
    isPerimeterWall: boolean,
  ): void {
    const cut = 7; // aggressive 45° chamfered corners (NO soft rounded pills!)

    const traceChamfer = (x: number, y: number, w: number, h: number, c: number) => {
      ctx.beginPath();
      ctx.moveTo(x + c, y);
      ctx.lineTo(x + w - c, y);
      ctx.lineTo(x + w, y + c);
      ctx.lineTo(x + w, y + h - c);
      ctx.lineTo(x + w - c, y + h);
      ctx.lineTo(x + c, y + h);
      ctx.lineTo(x, y + h - c);
      ctx.lineTo(x, y + c);
      ctx.closePath();
    };

    // Hard drop shadow
    ctx.fillStyle = 'rgba(4, 4, 8, 0.5)';
    traceChamfer(rect.x + 5, rect.y + 8, rect.w, rect.h, cut);
    ctx.fill();

    // Base armor/concrete body
    ctx.fillStyle = isPerimeterWall ? palette.wallFill : palette.pillarFill;
    traceChamfer(rect.x, rect.y, rect.w, rect.h, cut);
    ctx.fill();

    // Raised bevel cap
    const capH = Math.max(12, rect.h - 12);
    ctx.fillStyle = isPerimeterWall ? palette.wallTop : palette.pillarHighlight;
    ctx.globalAlpha = isPerimeterWall ? 0.85 : 0.24;
    traceChamfer(rect.x + 3, rect.y + 3, rect.w - 6, capH, Math.max(3, cut - 2));
    ctx.fill();
    ctx.globalAlpha = 1;

    // Aesthetic corner accent trim
    ctx.strokeStyle = theme.accentOverride;
    ctx.globalAlpha = isPerimeterWall ? 0.32 : 0.55;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(rect.x + cut + 4, rect.y + 4);
    ctx.lineTo(rect.x + rect.w - cut - 4, rect.y + 4);
    ctx.stroke();
    ctx.globalAlpha = 1;

    // Crisp heavy ink outline
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.6;
    traceChamfer(rect.x, rect.y, rect.w, rect.h, cut);
    ctx.stroke();
  }

  private drawObstacles(
    ctx: CanvasRenderingContext2D,
    world: World,
    palette: BiomePalette,
    theme: AestheticThemeConfig,
  ): void {
    for (let i = 0; i < world.room.obstacles.length; i++) {
      const obs = world.room.obstacles[i];
      this.drawSharpBlock(ctx, obs, palette, theme, false);
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.45)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(obs.x + 8, obs.y + obs.h * 0.5);
      ctx.lineTo(obs.x + obs.w - 8, obs.y + obs.h * 0.5);
      ctx.stroke();
    }
  }

  private drawExitGate(
    ctx: CanvasRenderingContext2D,
    world: World,
    palette: BiomePalette,
    theme: AestheticThemeConfig,
  ): void {
    const gate = world.room.exitGate;
    const pulse = 0.65 + 0.35 * Math.sin(this.pulseClock * 5.2);
    const unlockedColor = world.room.isBonusRoom
      ? theme.accentOverride
      : world.room.isBossRoom
        ? '#fde047'
        : '#10b981';
    const isHorizontal = gate.direction === 'north' || gate.direction === 'south';

    ctx.save();
    ctx.fillStyle = '#18181f';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3;
    ctx.fillRect(gate.x - 4, gate.y - 4, gate.width + 8, gate.height + 8);
    ctx.strokeRect(gate.x - 4, gate.y - 4, gate.width + 8, gate.height + 8);

    ctx.fillStyle = gate.unlocked ? unlockedColor : '#111118';
    ctx.globalAlpha = gate.unlocked ? 0.25 + pulse * 0.35 : 0.94;
    ctx.fillRect(gate.x + 4, gate.y + 4, gate.width - 8, gate.height - 8);
    ctx.globalAlpha = 1;

    if (!gate.unlocked) {
      ctx.strokeStyle = '#64748b';
      ctx.lineWidth = 4;
      if (isHorizontal) {
        const bars = 5;
        for (let b = 1; b <= bars; b++) {
          const bx = gate.x + (gate.width / (bars + 1)) * b;
          ctx.beginPath();
          ctx.moveTo(bx, gate.y + 6);
          ctx.lineTo(bx, gate.y + gate.height - 6);
          ctx.stroke();
        }
      } else {
        const bars = 5;
        for (let b = 1; b <= bars; b++) {
          const by = gate.y + (gate.height / (bars + 1)) * b;
          ctx.beginPath();
          ctx.moveTo(gate.x + 6, by);
          ctx.lineTo(gate.x + gate.width - 6, by);
          ctx.stroke();
        }
      }
      ctx.strokeStyle = '#ef4444';
      ctx.lineWidth = 2;
      ctx.strokeRect(gate.x + 4, gate.y + 4, gate.width - 8, gate.height - 8);
    } else {
      ctx.strokeStyle = unlockedColor;
      ctx.lineWidth = 3;
      ctx.strokeRect(gate.x + 3, gate.y + 3, gate.width - 6, gate.height - 6);

      const bob = Math.sin(this.pulseClock * 7) * 5;
      const cx = gate.x + gate.width * 0.5;
      const cy = gate.y + gate.height * 0.5;
      let ax = cx;
      let ay = cy;
      let rot = 0;
      if (gate.direction === 'north') {
        ay = gate.y + gate.height + 24 - bob;
        rot = -Math.PI * 0.5;
      } else if (gate.direction === 'south') {
        ay = gate.y - 24 + bob;
        rot = Math.PI * 0.5;
      } else if (gate.direction === 'east') {
        ax = gate.x - 24 + bob;
        rot = 0;
      } else {
        ax = gate.x + gate.width + 24 - bob;
        rot = Math.PI;
      }

      ctx.save();
      ctx.translate(ax, ay);
      ctx.rotate(rot);
      ctx.fillStyle = unlockedColor;
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(13, 0);
      ctx.lineTo(-9, -10);
      ctx.lineTo(-5, 0);
      ctx.lineTo(-9, 10);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    ctx.fillStyle = palette.accent;
    ctx.fillRect(gate.x + 1, gate.y + 1, 6, 6);
    ctx.fillRect(gate.x + gate.width - 7, gate.y + gate.height - 7, 6, 6);
    ctx.restore();
  }

  private drawGashaponMachine(ctx: CanvasRenderingContext2D, world: World): void {
    const g = world.room.gashapon;
    if (!g) return;
    const shakeX = g.shakeTimer > 0 ? Math.sin(this.pulseClock * 65) * 4 : 0;

    ctx.save();
    ctx.translate(g.x + shakeX, g.y);

    // Shadow
    ctx.fillStyle = 'rgba(0,0,0,0.48)';
    ctx.fillRect(-30, 14, 60, 16);

    if (g.exploded) {
      ctx.fillStyle = '#27272a';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2.6;
      ctx.fillRect(-24, -8, 48, 28);
      ctx.strokeRect(-24, -8, 48, 28);
      ctx.font = '800 11px ui-sans-serif, system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#94a3b8';
      ctx.fillText('EXPLOTADA', 0, -20);
      ctx.restore();
      return;
    }

    // Angular crimson-amber arcade cabinet base
    ctx.fillStyle = '#9f1239';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.8;
    ctx.fillRect(-24, -6, 48, 30);
    ctx.strokeRect(-24, -6, 48, 30);

    // Coin slot + crank
    ctx.fillStyle = '#fbbf24';
    ctx.fillRect(-10, 2, 20, 12);
    ctx.strokeRect(-10, 2, 20, 12);
    ctx.fillStyle = INK;
    ctx.fillRect(-2, 5, 4, 6);

    // Upper glass capsule chamber
    ctx.fillStyle = 'rgba(56, 189, 248, 0.24)';
    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 2.4;
    ctx.fillRect(-22, -40, 44, 34);
    ctx.strokeRect(-22, -40, 44, 34);

    // Capsules inside
    const caps = [
      { x: -11, y: -15, c: '#fbbf24' },
      { x: 0, y: -14, c: '#f43f5e' },
      { x: 11, y: -16, c: '#38bdf8' },
      { x: -5, y: -25, c: '#a855f7' },
      { x: 7, y: -26, c: '#10b981' },
    ];
    for (const c of caps) {
      ctx.fillStyle = c.c;
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(c.x, c.y, 5.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // Top crown cap
    ctx.fillStyle = '#fbbf24';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.4;
    ctx.fillRect(-25, -47, 50, 8);
    ctx.strokeRect(-25, -47, 50, 8);

    const near = world.isNearGashapon();
    ctx.font = '900 12px ui-sans-serif, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.strokeStyle = 'rgba(6, 6, 10, 0.94)';
    ctx.lineWidth = 4;
    ctx.fillStyle = near ? '#fde047' : '#fcd34d';
    const label = near
      ? `[E] GASHAPON · ${g.cost} ORO (${g.usesLeft})`
      : `GASHAPON · ${g.cost} ORO`;
    ctx.strokeText(label, 0, -58);
    ctx.fillText(label, 0, -58);

    ctx.restore();
  }

  private drawBonusAltar(ctx: CanvasRenderingContext2D, world: World): void {
    const altar = world.room.bonusAltar;
    if (!altar) return;
    const pulse = 0.7 + 0.3 * Math.sin(this.pulseClock * 4);
    const bob = Math.sin(this.pulseClock * 3.5) * 4;

    ctx.save();
    ctx.fillStyle = 'rgba(0, 0, 0, 0.48)';
    ctx.fillRect(altar.x - 36, altar.y + 14, 72, 14);

    // Brutalist obsidian pedestal
    ctx.fillStyle = '#271e36';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.8;
    ctx.fillRect(altar.x - 32, altar.y - 10, 64, 34);
    ctx.strokeRect(altar.x - 32, altar.y - 10, 64, 34);

    ctx.fillStyle = '#3f2e57';
    ctx.fillRect(altar.x - 28, altar.y - 18, 56, 14);
    ctx.strokeRect(altar.x - 28, altar.y - 18, 56, 14);

    if (!altar.used) {
      ctx.fillStyle = `rgba(244, 63, 94, ${0.22 * pulse})`;
      ctx.beginPath();
      ctx.arc(altar.x, altar.y - 36 + bob, 26, 0, Math.PI * 2);
      ctx.fill();

      // Razor crimson crystal
      ctx.fillStyle = '#e11d48';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(altar.x, altar.y - 56 + bob);
      ctx.lineTo(altar.x + 12, altar.y - 35 + bob);
      ctx.lineTo(altar.x, altar.y - 18 + bob);
      ctx.lineTo(altar.x - 12, altar.y - 35 + bob);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#fef08a';
      ctx.fillRect(altar.x - 3, altar.y - 38 + bob, 6, 6);

      const near = world.isNearBonusAltar();
      ctx.font = '900 12px ui-sans-serif, system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = near ? '#fde047' : '#fda4af';
      ctx.strokeStyle = 'rgba(8, 6, 12, 0.94)';
      ctx.lineWidth = 4;
      const prompt = near ? '[E] PACTO DE SACRIFICIO (VIDA / MALDICIÓN)' : 'ALTAR DE SACRIFICIO';
      ctx.strokeText(prompt, altar.x, altar.y - 68);
      ctx.fillText(prompt, altar.x, altar.y - 68);
    } else {
      ctx.font = '800 11px ui-sans-serif, system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#94a3b8';
      ctx.fillText('PACTO SELLADO', altar.x, altar.y - 28);
    }

    ctx.restore();
  }

  private drawChallengeObelisk(ctx: CanvasRenderingContext2D, world: World): void {
    const ob = world.room.challengeObelisk;
    if (!ob) return;
    const pulse = 0.65 + 0.35 * Math.sin(this.pulseClock * 6);

    ctx.save();
    ctx.translate(ob.x, ob.y);

    ctx.fillStyle = 'rgba(0,0,0,0.48)';
    ctx.fillRect(-26, 16, 52, 12);

    // Tall sharp spiked crimson obelisk
    ctx.fillStyle = ob.state === 'completed' ? '#334155' : '#1e1b2e';
    ctx.strokeStyle = ob.state === 'active' ? '#f43f5e' : INK;
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.moveTo(0, -56);
    ctx.lineTo(18, -16);
    ctx.lineTo(22, 22);
    ctx.lineTo(-22, 22);
    ctx.lineTo(-18, -16);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Glowing rune slit down center
    ctx.fillStyle =
      ob.state === 'completed'
        ? '#10b981'
        : ob.state === 'active'
          ? `rgba(244, 63, 94, ${0.7 + pulse * 0.3})`
          : '#f43f5e';
    ctx.fillRect(-3.5, -36, 7, 40);

    const near = world.isNearChallengeObelisk();
    ctx.font = '900 12px ui-sans-serif, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.strokeStyle = 'rgba(8, 6, 12, 0.94)';
    ctx.lineWidth = 4;
    ctx.fillStyle = ob.state === 'completed' ? '#34d399' : near ? '#fde047' : '#fda4af';
    const label =
      ob.state === 'completed'
        ? 'DESAFÍO COMPLETADO'
        : ob.state === 'active'
          ? `OLEADA ${ob.currentWave}/${ob.totalWaves}`
          : near
            ? '[E] INICIAR DESAFÍO (3 OLEADAS)'
            : 'OBELISCO DE DESAFÍO';
    ctx.strokeText(label, 0, -68);
    ctx.fillText(label, 0, -68);

    ctx.restore();
  }

  private drawRoomNpc(ctx: CanvasRenderingContext2D, world: World): void {
    const npc = world.room.npc;
    if (!npc) return;

    const cleared = world.room.exitGate.unlocked;
    const near = world.isNearNpc();
    const exhausted = npc.usesLeft <= 0;
    const pulse = 0.65 + 0.35 * Math.sin(this.pulseClock * 5);

    ctx.save();
    ctx.translate(npc.x, npc.y);

    // Ground shadow & interaction ring
    ctx.fillStyle = 'rgba(0, 0, 0, 0.5)';
    ctx.fillRect(-34, 16, 68, 14);

    if (cleared && !exhausted) {
      ctx.strokeStyle =
        npc.kind === 'blacksmith'
          ? `rgba(251, 146, 60, ${near ? 0.9 : 0.35 + pulse * 0.25})`
          : `rgba(52, 211, 153, ${near ? 0.9 : 0.35 + pulse * 0.25})`;
      ctx.lineWidth = near ? 2.5 : 1.6;
      ctx.beginPath();
      ctx.arc(0, 4, npc.radius + 14 + (near ? 3 : 0), 0, Math.PI * 2);
      ctx.stroke();
    }

    if (npc.kind === 'blacksmith') {
      // Forge hearth glow behind anvil
      if (!exhausted) {
        ctx.fillStyle = `rgba(249, 115, 22, ${0.18 + pulse * 0.14})`;
        ctx.beginPath();
        ctx.arc(-14, -8, 28, 0, Math.PI * 2);
        ctx.fill();
      }

      // Ember furnace block (left)
      ctx.fillStyle = '#292524';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2.4;
      ctx.fillRect(-30, -28, 24, 42);
      ctx.strokeRect(-30, -28, 24, 42);
      ctx.fillStyle = exhausted ? '#57534e' : '#f97316';
      ctx.fillRect(-24, -14, 12, 16);
      if (!exhausted) {
        ctx.fillStyle = '#fef08a';
        ctx.fillRect(-21, -8, 6, 8);
      }

      // Heavy steel anvil (right)
      ctx.fillStyle = '#44403c';
      ctx.fillRect(-4, 4, 30, 14);
      ctx.strokeRect(-4, 4, 30, 14);
      ctx.fillStyle = '#78716c';
      ctx.beginPath();
      ctx.moveTo(-8, -4);
      ctx.lineTo(30, -4);
      ctx.lineTo(24, 6);
      ctx.lineTo(-2, 6);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Hooded angular Blacksmith figure behind anvil
      ctx.fillStyle = '#1c1917';
      ctx.fillRect(0, -34, 22, 30);
      ctx.strokeRect(0, -34, 22, 30);
      // Forge apron + glowing goggles
      ctx.fillStyle = '#7c2d12';
      ctx.fillRect(4, -22, 14, 18);
      ctx.fillStyle = exhausted ? '#78716c' : '#fbbf24';
      ctx.fillRect(5, -30, 5, 3);
      ctx.fillRect(13, -30, 5, 3);
    } else {
      // Emerald sanctuary glow
      if (!exhausted) {
        ctx.fillStyle = `rgba(16, 185, 129, ${0.18 + pulse * 0.14})`;
        ctx.beginPath();
        ctx.arc(0, -10, 32, 0, Math.PI * 2);
        ctx.fill();
      }

      // Apothecary table / shrine base
      ctx.fillStyle = '#1e293b';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2.4;
      ctx.fillRect(-26, -2, 52, 22);
      ctx.strokeRect(-26, -2, 52, 22);

      // Luminous medical cross on front of altar
      ctx.fillStyle = exhausted ? '#475569' : '#34d399';
      ctx.fillRect(-3, 2, 6, 14);
      ctx.fillRect(-7, 6, 14, 6);

      // Hooded Healer figure
      ctx.fillStyle = '#0f3f38';
      ctx.beginPath();
      ctx.moveTo(0, -44);
      ctx.lineTo(16, -22);
      ctx.lineTo(14, -2);
      ctx.lineTo(-14, -2);
      ctx.lineTo(-16, -22);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Luminous hood trim & eyes
      ctx.fillStyle = '#09090d';
      ctx.fillRect(-8, -32, 16, 10);
      ctx.fillStyle = exhausted ? '#64748b' : '#a7f3d0';
      ctx.fillRect(-5, -28, 3, 3);
      ctx.fillRect(2, -28, 3, 3);

      // Floating alchemy vial
      const vialBob = Math.sin(this.pulseClock * 4) * 2.5;
      ctx.fillStyle = '#10b981';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.6;
      ctx.fillRect(15, -18 + vialBob, 8, 12);
      ctx.strokeRect(15, -18 + vialBob, 8, 12);
    }

    // Crisp overhead label
    ctx.font = '900 11.5px ui-sans-serif, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.strokeStyle = 'rgba(8, 6, 12, 0.95)';
    ctx.lineWidth = 4;

    let label = '';
    if (exhausted) {
      label = npc.kind === 'blacksmith' ? 'FORJA AGOTADA' : 'CURANDERO AGOTADO';
      ctx.fillStyle = '#94a3b8';
    } else if (!cleared) {
      label = npc.kind === 'blacksmith' ? 'HERRERO (LIMPIA LA SALA)' : 'CURANDERO (LIMPIA LA SALA)';
      ctx.fillStyle = '#cbd5e1';
    } else if (near) {
      label =
        npc.kind === 'blacksmith'
          ? `[E] HERRERO · FORJAR ARMA (${npc.usesLeft})`
          : `[E] CURANDERO · SERVICIOS (${npc.usesLeft})`;
      ctx.fillStyle = '#fde047';
    } else {
      label = npc.kind === 'blacksmith' ? 'HERRERO · MEJORAR ARMA' : 'CURANDERO · VIDA Y CURA';
      ctx.fillStyle = npc.kind === 'blacksmith' ? '#fdba74' : '#6ee7b7';
    }

    ctx.strokeText(label, 0, -54);
    ctx.fillText(label, 0, -54);

    ctx.restore();
  }

  private drawWeaponDrop(ctx: CanvasRenderingContext2D, world: World): void {
    const drop = world.room.weaponDrop;
    if (!drop || drop.collected) return;

    const meta = WEAPON_META_MAP[drop.weaponId];
    const cleared = world.room.exitGate.unlocked;
    const near = world.isNearWeaponDrop();
    const bob = Math.sin(this.pulseClock * 4.5) * 4;
    const pulse = 0.6 + 0.4 * Math.sin(this.pulseClock * 5.5);

    ctx.save();
    ctx.translate(drop.x, drop.y);

    // Shadow & pedestal
    ctx.fillStyle = 'rgba(0, 0, 0, 0.5)';
    ctx.fillRect(-22, 10, 44, 10);

    ctx.fillStyle = '#1f192c';
    ctx.strokeStyle = cleared ? meta.color : '#475569';
    ctx.lineWidth = 2.2;
    ctx.fillRect(-20, -2, 40, 16);
    ctx.strokeRect(-20, -2, 40, 16);

    // Energy halo when room cleared
    if (cleared) {
      ctx.fillStyle = `rgba(251, 191, 36, ${0.14 + pulse * 0.14})`;
      ctx.beginPath();
      ctx.arc(0, -18 + bob, 22, 0, Math.PI * 2);
      ctx.fill();
    }

    // Floating angular weapon crate/emblem
    ctx.save();
    ctx.translate(0, -18 + bob);
    ctx.fillStyle = cleared ? meta.color : '#64748b';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(-16, -5);
    ctx.lineTo(14, -5);
    ctx.lineTo(18, 0);
    ctx.lineTo(12, 5);
    ctx.lineTo(-4, 5);
    ctx.lineTo(-8, 10);
    ctx.lineTo(-14, 10);
    ctx.lineTo(-12, 3);
    ctx.lineTo(-16, 3);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Accent strip
    ctx.fillStyle = '#fef08a';
    ctx.fillRect(-6, -2, 14, 3);
    ctx.restore();

    // Label
    ctx.font = '900 11.5px ui-sans-serif, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.strokeStyle = 'rgba(8, 6, 12, 0.95)';
    ctx.lineWidth = 4;
    ctx.fillStyle = !cleared ? '#94a3b8' : near ? '#fde047' : '#fbbf24';
    const label = !cleared
      ? `ARMA: ${meta.shortLabel.toUpperCase()} (SELLADA)`
      : near
        ? `[E] EQUIPAR ${meta.label.toUpperCase()}`
        : `ARMA: ${meta.label.toUpperCase()}`;
    ctx.strokeText(label, 0, -44);
    ctx.fillText(label, 0, -44);

    ctx.restore();
  }

  private drawStatusZones(ctx: CanvasRenderingContext2D, world: World): void {
    for (let i = 0; i < world.statusZones.length; i++) {
      const z = world.statusZones[i];
      const fade = Math.min(1, z.life / 1.2);
      const isCryo = z.kind === 'cryo';
      ctx.save();
      ctx.globalAlpha = 0.24 * fade;
      ctx.fillStyle = isCryo ? '#38bdf8' : '#84cc16';
      ctx.beginPath();
      ctx.arc(z.x, z.y, z.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 0.6 * fade;
      ctx.strokeStyle = isCryo ? '#bae6fd' : '#bef264';
      ctx.lineWidth = 2;
      ctx.setLineDash([8, 6]);
      ctx.stroke();
      ctx.restore();
    }
  }

  private drawMortarTelegraphs(ctx: CanvasRenderingContext2D, world: World): void {
    for (let i = 0; i < world.mortarTelegraphs.length; i++) {
      const m = world.mortarTelegraphs[i];
      const progress = 1 - Math.max(0, m.timer / m.maxTimer);
      ctx.save();
      ctx.strokeStyle = m.color;
      ctx.lineWidth = 2.6;
      ctx.globalAlpha = 0.9;
      ctx.beginPath();
      ctx.arc(m.x, m.y, m.radius, 0, Math.PI * 2);
      ctx.stroke();

      // Crosshair inside telegraph
      ctx.beginPath();
      ctx.moveTo(m.x - 10, m.y);
      ctx.lineTo(m.x + 10, m.y);
      ctx.moveTo(m.x, m.y - 10);
      ctx.lineTo(m.x, m.y + 10);
      ctx.stroke();

      ctx.fillStyle = m.color;
      ctx.globalAlpha = 0.16 + progress * 0.3;
      ctx.beginPath();
      ctx.arc(m.x, m.y, m.radius * progress, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  private drawHazards(ctx: CanvasRenderingContext2D, world: World): void {
    for (let i = 0; i < world.hazards.length; i++) {
      const h: HazardEntity = world.hazards[i];
      if (h.detonated) continue;
      ctx.save();
      ctx.translate(h.x, h.y);

      ctx.fillStyle = 'rgba(5, 5, 10, 0.45)';
      ctx.fillRect(-h.radius * 0.8, h.radius * 0.45, h.radius * 1.6, h.radius * 0.6);

      if (h.kind === 'crate') {
        // Destructible Tactical Supply Crate (gives Gold + Mana/Health)
        ctx.fillStyle = h.hitFlashTimer > 0 ? '#ffffff' : '#78350f';
        ctx.strokeStyle = INK;
        ctx.lineWidth = 2.6;
        ctx.fillRect(-16, -16, 32, 32);
        ctx.strokeRect(-16, -16, 32, 32);

        // Diagonal cross braces
        ctx.strokeStyle = h.hitFlashTimer > 0 ? '#ffffff' : '#b45309';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(-13, -13);
        ctx.lineTo(13, 13);
        ctx.moveTo(13, -13);
        ctx.lineTo(-13, 13);
        ctx.stroke();

        // Corner steel rivets
        ctx.fillStyle = '#fbbf24';
        ctx.fillRect(-15, -15, 5, 5);
        ctx.fillRect(10, -15, 5, 5);
        ctx.fillRect(-15, 10, 5, 5);
        ctx.fillRect(10, 10, 5, 5);
      } else if (h.kind === 'explosive') {
        // Heavy Explosive Fuel Drum
        ctx.fillStyle = h.hitFlashTimer > 0 ? '#ffffff' : '#b91c1c';
        ctx.strokeStyle = INK;
        ctx.lineWidth = 2.6;
        ctx.fillRect(-14, -17, 28, 34);
        ctx.strokeRect(-14, -17, 28, 34);

        ctx.fillStyle = '#18181b';
        ctx.fillRect(-14, -9, 28, 4);
        ctx.fillRect(-14, 6, 28, 4);

        // Amber hazard diamond
        ctx.fillStyle = '#fde047';
        ctx.beginPath();
        ctx.moveTo(0, -5);
        ctx.lineTo(6, 1);
        ctx.lineTo(0, 7);
        ctx.lineTo(-6, 1);
        ctx.closePath();
        ctx.fill();
      } else if (h.kind === 'cryo') {
        // Sharp Cryo Canister
        ctx.fillStyle = h.hitFlashTimer > 0 ? '#ffffff' : '#0284c7';
        ctx.strokeStyle = INK;
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.moveTo(0, -21);
        ctx.lineTo(15, -5);
        ctx.lineTo(11, 16);
        ctx.lineTo(-11, 16);
        ctx.lineTo(-15, -5);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#bae6fd';
        ctx.beginPath();
        ctx.moveTo(0, -14);
        ctx.lineTo(7, -2);
        ctx.lineTo(0, 8);
        ctx.lineTo(-7, -2);
        ctx.closePath();
        ctx.fill();
      } else {
        // Corrosive Bio-Vat
        ctx.fillStyle = h.hitFlashTimer > 0 ? '#ffffff' : '#1e293b';
        ctx.strokeStyle = INK;
        ctx.lineWidth = 2.6;
        ctx.fillRect(-15, -15, 30, 30);
        ctx.strokeRect(-15, -15, 30, 30);

        ctx.fillStyle = '#84cc16';
        ctx.fillRect(-11, -11, 22, 12);
        ctx.strokeRect(-11, -11, 22, 12);

        const bubbleY = -14 - ((this.pulseClock * 16 + h.id * 5) % 8);
        ctx.fillStyle = '#d9f99d';
        ctx.fillRect(-4, bubbleY, 4, 4);
        ctx.fillRect(4, bubbleY + 3, 3, 3);
      }

      ctx.restore();
    }
  }

  private drawPickups(ctx: CanvasRenderingContext2D, world: World): void {
    for (let i = 0; i < world.pickups.length; i++) {
      const p = world.pickups[i];
      const bobY = Math.sin(p.bobPhase) * 3.5;

      ctx.save();
      ctx.translate(p.x, p.y + bobY);

      ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
      ctx.fillRect(-6, 8 - bobY * 0.5, 12, 4);

      ctx.strokeStyle = INK;
      ctx.lineWidth = 2;

      if (p.kind === 'vitality') {
        ctx.fillStyle = '#ef4444';
        ctx.beginPath();
        ctx.moveTo(0, 8);
        ctx.lineTo(-9, -2);
        ctx.lineTo(-5, -8);
        ctx.lineTo(0, -4);
        ctx.lineTo(5, -8);
        ctx.lineTo(9, -2);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      } else if (p.kind === 'mana') {
        ctx.fillStyle = '#38bdf8';
        ctx.beginPath();
        ctx.moveTo(0, -9);
        ctx.lineTo(7, 1);
        ctx.lineTo(0, 8);
        ctx.lineTo(-7, 1);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      } else {
        // Sharp Gold Coin / Ingot
        ctx.fillStyle = '#fbbf24';
        ctx.beginPath();
        ctx.moveTo(0, -8);
        ctx.lineTo(7, 0);
        ctx.lineTo(0, 8);
        ctx.lineTo(-7, 0);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  private drawShockwaves(ctx: CanvasRenderingContext2D, world: World): void {
    for (let i = 0; i < world.shockwaves.length; i++) {
      const sw = world.shockwaves[i];
      const ratio = Math.max(0, sw.life / sw.maxLife);
      ctx.save();
      ctx.strokeStyle = sw.color;
      ctx.globalAlpha = ratio * 0.9;
      ctx.lineWidth = 4.5 * ratio + 1.5;
      ctx.beginPath();
      ctx.arc(sw.x, sw.y, sw.radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  private drawTrackingBeam(ctx: CanvasRenderingContext2D, world: World): void {
    for (const p of world.players) this.drawTrackingBeamFor(ctx, p);
  }

  private drawTrackingBeamFor(ctx: CanvasRenderingContext2D, p: PlayerEntity): void {
    if (!p.trackingActive || p.hp <= 0) return;

    const locked = p.trackingLockedEnemyId !== null;
    ctx.save();
    ctx.lineCap = 'butt';
    ctx.strokeStyle = locked ? 'rgba(52, 211, 153, 0.34)' : 'rgba(56, 189, 248, 0.25)';
    ctx.lineWidth = locked ? 10 : 6;
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
    ctx.lineTo(p.trackingBeamEndX, p.trackingBeamEndY);
    ctx.stroke();

    ctx.strokeStyle = locked ? '#34d399' : '#7dd3fc';
    ctx.lineWidth = locked ? 3.2 : 1.8;
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
    ctx.lineTo(p.trackingBeamEndX, p.trackingBeamEndY);
    ctx.stroke();
    ctx.restore();
  }

  private drawSlashes(ctx: CanvasRenderingContext2D, world: World): void {
    for (let i = 0; i < world.slashes.length; i++) {
      const s = world.slashes[i];
      const ratio = Math.max(0, s.life / s.maxLife);
      const half = s.arc * 0.5;
      const start = s.angle - half;
      const end = s.angle + half;

      ctx.save();
      ctx.translate(s.x, s.y);

      ctx.globalAlpha = ratio * 0.34;
      ctx.fillStyle = '#f43f5e';
      ctx.beginPath();
      ctx.arc(0, 0, s.radius, start, end);
      ctx.arc(0, 0, s.radius * 0.44, end, start, true);
      ctx.closePath();
      ctx.fill();

      ctx.globalAlpha = Math.min(1, ratio * 1.3);
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 5 * ratio + 2;
      ctx.lineCap = 'butt';
      ctx.beginPath();
      ctx.arc(0, 0, s.radius * 0.94, start + 0.05, end - 0.05);
      ctx.stroke();

      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 2.6 * ratio + 1;
      ctx.beginPath();
      ctx.arc(0, 0, s.radius * 0.78, start + 0.12, end - 0.12);
      ctx.stroke();

      ctx.restore();
    }
  }

  private drawBeamFlashes(ctx: CanvasRenderingContext2D, world: World): void {
    for (let i = 0; i < world.beamFlashes.length; i++) {
      const b = world.beamFlashes[i];
      const ratio = Math.max(0, b.life / b.maxLife);
      ctx.save();
      ctx.lineCap = 'butt';
      ctx.strokeStyle = b.color;
      ctx.globalAlpha = ratio * 0.45;
      ctx.lineWidth = b.width * 2.4 * ratio;
      ctx.beginPath();
      ctx.moveTo(b.x1, b.y1);
      ctx.lineTo(b.x2, b.y2);
      ctx.stroke();

      ctx.strokeStyle = '#ffffff';
      ctx.globalAlpha = ratio;
      ctx.lineWidth = b.width * 0.8 * ratio;
      ctx.beginPath();
      ctx.moveTo(b.x1, b.y1);
      ctx.lineTo(b.x2, b.y2);
      ctx.stroke();
      ctx.restore();
    }
  }

  private drawEnemies(ctx: CanvasRenderingContext2D, world: World, alpha: number): void {
    for (let i = 0; i < world.enemies.length; i++) {
      const e = world.enemies[i];
      const cfg = ENEMY_CONFIGS[e.archetype];
      const drawX = lerp(e.prevX, e.x, alpha);
      const drawY = lerp(e.prevY, e.y, alpha);

      if (e.dying) {
        const ratio = Math.max(0, e.deathTimer / e.maxDeathTimer);
        ctx.save();
        ctx.globalAlpha = ratio;
        ctx.translate(drawX, drawY);
        ctx.rotate((1 - ratio) * 2.2);
        ctx.fillStyle = '#ffffff';
        const sz = e.radius * ratio * 1.4;
        ctx.fillRect(-sz * 0.5, -sz * 0.5, sz, sz);
        ctx.restore();
        continue;
      }

      // High-visibility Telegraph visuals
      if (e.attackState === 'windup') {
        const progress = 1 - Math.max(0, e.attackTimer / Math.max(0.01, e.telegraphDuration));
        ctx.save();
        if (e.archetype === 'blinker') {
          ctx.strokeStyle = '#ec4899';
          ctx.lineWidth = 2.6;
          ctx.setLineDash([6, 4]);
          ctx.beginPath();
          ctx.arc(e.blinkTargetX, e.blinkTargetY, e.radius + 8 * (1 - progress), 0, Math.PI * 2);
          ctx.stroke();
          ctx.setLineDash([]);
        } else {
          ctx.strokeStyle =
            e.archetype === 'sniper' ? '#fbbf24' : e.isBoss ? '#ef4444' : e.archetype === 'bulwark' ? '#c084fc' : '#f43f5e';
          ctx.lineWidth = e.isBoss ? 4 : 2.2 + progress * 2.2;
          ctx.globalAlpha = 0.5 + progress * 0.5;
          ctx.setLineDash([10, 6]);
          const lineLen = e.archetype === 'sniper' ? 600 : e.isBoss ? 400 : 220;
          ctx.beginPath();
          ctx.moveTo(drawX, drawY);
          ctx.lineTo(drawX + Math.cos(e.telegraphAngle) * lineLen, drawY + Math.sin(e.telegraphAngle) * lineLen);
          ctx.stroke();
          ctx.setLineDash([]);
        }
        ctx.restore();
      }

      // Reflex Crit counter diamond
      if (e.reflexWindowTimer > 0) {
        ctx.save();
        ctx.translate(drawX, drawY);
        ctx.strokeStyle = '#fbbf24';
        ctx.lineWidth = 2.4;
        ctx.globalAlpha = Math.min(1, e.reflexWindowTimer * 2.4);
        const rr = e.radius + 10;
        ctx.beginPath();
        ctx.moveTo(0, -rr);
        ctx.lineTo(rr, 0);
        ctx.lineTo(0, rr);
        ctx.lineTo(-rr, 0);
        ctx.closePath();
        ctx.stroke();
        ctx.restore();
      }

      // Sharp motion afterimages for dashers
      for (let t = 0; t < e.trail.length; t++) {
        const tp = e.trail[t];
        const ratio = (t + 1) / e.trail.length;
        ctx.fillStyle = cfg.color;
        ctx.globalAlpha = ratio * 0.18;
        ctx.beginPath();
        ctx.moveTo(tp.x, tp.y - tp.r * 0.8);
        ctx.lineTo(tp.x + tp.r * 0.8, tp.y);
        ctx.lineTo(tp.x, tp.y + tp.r * 0.8);
        ctx.lineTo(tp.x - tp.r * 0.8, tp.y);
        ctx.closePath();
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      const bob = Math.sin(this.pulseClock * 8 + e.id) * (e.isBoss ? 2.5 : 1.6);

      ctx.save();
      ctx.translate(drawX, drawY);

      // Ground shadow
      ctx.fillStyle = 'rgba(4, 4, 8, 0.52)';
      ctx.beginPath();
      ctx.ellipse(0, e.radius * 0.88, e.radius * 0.92, e.radius * 0.36, 0, 0, Math.PI * 2);
      ctx.fill();

      if (e.isElite) {
        ctx.strokeStyle = '#fbbf24';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        const er = e.radius + 7;
        for (let s = 0; s < 6; s++) {
          const a = (s * Math.PI) / 3 + this.pulseClock * 1.2;
          const x = Math.cos(a) * er;
          const y = Math.sin(a) * er;
          if (s === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.closePath();
        ctx.stroke();
      }

      const bodyColor =
        e.hitFlashTimer > 0
          ? '#ffffff'
          : e.freezeTimer > 0
            ? '#38bdf8'
            : e.poisonTimer > 0
              ? '#a3e635'
              : cfg.color;

      ctx.translate(0, bob);
      this.drawAggressiveEnemy(ctx, e, bodyColor, world.player.x - drawX, world.player.y - drawY);

      // Energy Shield Hex-Dome
      if (e.shield > 0) {
        const sRatio = Math.max(0.25, e.shield / Math.max(1, e.maxShield));
        ctx.fillStyle = e.shieldFlashTimer > 0 ? 'rgba(255, 255, 255, 0.45)' : 'rgba(56, 189, 248, 0.14)';
        ctx.strokeStyle = e.shieldFlashTimer > 0 ? '#ffffff' : '#38bdf8';
        ctx.lineWidth = e.isBoss ? 3.2 : 2.2;
        ctx.beginPath();
        ctx.arc(0, 0, e.radius + 6, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.strokeStyle = '#e0f2fe';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(0, 0, e.radius + 6, -Math.PI * 0.5, -Math.PI * 0.5 + Math.PI * 2 * sRatio);
        ctx.stroke();
      }

      ctx.restore();

      // Sharp crisp enemy HP bar
      if (!e.isBoss && (e.hp < e.maxHp || e.isElite)) {
        const barW = e.radius * 2.2;
        const bx = drawX - barW * 0.5;
        const by = drawY - e.radius - 14;
        ctx.fillStyle = 'rgba(6, 6, 10, 0.9)';
        ctx.fillRect(bx - 1, by - 1, barW + 2, 6);
        ctx.fillStyle = e.isElite ? '#fbbf24' : '#f43f5e';
        ctx.fillRect(bx, by, barW * Math.max(0, e.hp / e.maxHp), 4);
      }
    }
  }

  /**
   * Aggressive, angular, adult/mature enemy silhouettes (Hades / Gungeon / Cyber-Occult fusion).
   */
  private drawAggressiveEnemy(
    ctx: CanvasRenderingContext2D,
    e: EnemyEntity,
    fill: string,
    toPlayerX: number,
    toPlayerY: number,
  ): void {
    const r = e.radius;
    const lookAng = Math.atan2(toPlayerY, toPlayerX);
    const ex = Math.cos(lookAng) * Math.min(4.2, r * 0.18);
    const ey = Math.sin(lookAng) * Math.min(3.4, r * 0.15);

    ctx.fillStyle = fill;
    ctx.strokeStyle = INK;
    ctx.lineWidth = e.isBoss ? 3.4 : 2.5;

    if (e.archetype === 'boss') {
      if (e.bossPhase === 2) {
        ctx.save();
        ctx.strokeStyle = 'rgba(244, 63, 94, 0.72)';
        ctx.lineWidth = 4;
        const rr = r + 12 + Math.sin(this.pulseClock * 16) * 3;
        ctx.beginPath();
        for (let s = 0; s < 8; s++) {
          const a = (s * Math.PI) / 4 + this.pulseClock * 1.8;
          const x = Math.cos(a) * rr;
          const y = Math.sin(a) * rr;
          if (s === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.closePath();
        ctx.stroke();
        ctx.restore();
      }

      // Massive swept steel horns
      ctx.fillStyle = '#334155';
      ctx.beginPath();
      ctx.moveTo(-r * 0.65, -r * 0.3);
      ctx.lineTo(-r * 1.32, -r * 1.02);
      ctx.lineTo(-r * 0.28, -r * 0.8);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(r * 0.65, -r * 0.3);
      ctx.lineTo(r * 1.32, -r * 1.02);
      ctx.lineTo(r * 0.28, -r * 0.8);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Faceted Octagonal Warlord Chassis
      ctx.fillStyle = fill;
      ctx.beginPath();
      for (let s = 0; s < 8; s++) {
        const a = (s * Math.PI) / 4 + Math.PI / 8;
        const rad = s % 2 === 0 ? r * 1.06 : r * 0.94;
        const px = Math.cos(a) * rad;
        const py = Math.sin(a) * rad;
        if (s === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Iron Crown Spikes
      ctx.fillStyle = '#fbbf24';
      ctx.beginPath();
      ctx.moveTo(-20, -r * 0.82);
      ctx.lineTo(-16, -r - 16);
      ctx.lineTo(-5, -r * 0.92);
      ctx.lineTo(0, -r - 22);
      ctx.lineTo(5, -r * 0.92);
      ctx.lineTo(16, -r - 16);
      ctx.lineTo(20, -r * 0.82);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Slit visor + glowing predator eyes
      ctx.fillStyle = '#09090d';
      ctx.beginPath();
      ctx.moveTo(-24 + ex * 0.4, -10 + ey * 0.4);
      ctx.lineTo(24 + ex * 0.4, -10 + ey * 0.4);
      ctx.lineTo(18 + ex * 0.4, 4 + ey * 0.4);
      ctx.lineTo(-18 + ex * 0.4, 4 + ey * 0.4);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = e.bossPhase === 2 ? '#fde047' : '#f43f5e';
      ctx.fillRect(-16 + ex, -5 + ey, 11, 5);
      ctx.fillRect(5 + ex, -5 + ey, 11, 5);
      return;
    }

    if (e.archetype === 'sniper') {
      // Diamond Optical Sniper Construct
      ctx.beginPath();
      ctx.moveTo(0, -r * 1.12);
      ctx.lineTo(r * 1.05, 0);
      ctx.lineTo(0, r * 1.12);
      ctx.lineTo(-r * 1.05, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#09090d';
      ctx.fillRect(-r * 0.52, -5, r * 1.04, 10);
      ctx.fillStyle = '#fde047';
      ctx.fillRect(-4 + ex * 1.2, -3 + ey * 0.5, 8, 6);
      return;
    }

    if (e.archetype === 'zigzag') {
      // Razor-Blade Interceptor Chevron
      ctx.save();
      ctx.rotate(e.angle);
      ctx.beginPath();
      ctx.moveTo(r * 1.25, 0);
      ctx.lineTo(-r * 0.9, -r * 0.95);
      ctx.lineTo(-r * 0.35, 0);
      ctx.lineTo(-r * 0.9, r * 0.95);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#fef08a';
      ctx.fillRect(0, -2.5, r * 0.65, 5);
      ctx.restore();
      return;
    }

    if (e.archetype === 'swarmer') {
      // Razor-Winged Stalker
      const flap = Math.sin(this.pulseClock * 22 + e.id) * 6;
      ctx.fillStyle = '#312e81';
      ctx.beginPath();
      ctx.moveTo(-r * 0.4, 0);
      ctx.lineTo(-r * 1.65, -8 + flap);
      ctx.lineTo(-r * 0.9, 9 + flap * 0.4);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(r * 0.4, 0);
      ctx.lineTo(r * 1.65, -8 + flap);
      ctx.lineTo(r * 0.9, 9 + flap * 0.4);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = fill;
      ctx.beginPath();
      ctx.moveTo(0, -r);
      ctx.lineTo(r * 0.85, 0);
      ctx.lineTo(0, r);
      ctx.lineTo(-r * 0.85, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (e.archetype === 'bulwark') {
      // Heavy Chamfered Juggernaut
      ctx.beginPath();
      ctx.moveTo(-r * 0.72, -r);
      ctx.lineTo(r * 0.72, -r);
      ctx.lineTo(r * 1.08, -r * 0.4);
      ctx.lineTo(r * 1.08, r * 0.65);
      ctx.lineTo(r * 0.65, r);
      ctx.lineTo(-r * 0.65, r);
      ctx.lineTo(-r * 1.08, r * 0.65);
      ctx.lineTo(-r * 1.08, -r * 0.4);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#09090d';
      ctx.fillRect(-r * 0.68, -5, r * 1.36, 8);
      ctx.fillStyle = '#f43f5e';
      ctx.fillRect(-9 + ex * 0.7, -2.5, 6, 3.5);
      ctx.fillRect(3 + ex * 0.7, -2.5, 6, 3.5);
      return;
    } else if (e.archetype === 'blinker') {
      // Sharp Hooded Wraith-Assassin
      ctx.beginPath();
      ctx.moveTo(0, -r * 1.25);
      ctx.lineTo(r * 0.95, 0);
      ctx.lineTo(r * 0.65, r * 0.95);
      ctx.lineTo(0, r * 0.6);
      ctx.lineTo(-r * 0.65, r * 0.95);
      ctx.lineTo(-r * 0.95, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#09090d';
      ctx.beginPath();
      ctx.moveTo(0, -r * 0.55);
      ctx.lineTo(r * 0.48, 2);
      ctx.lineTo(-r * 0.48, 2);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#00f0ff';
      ctx.fillRect(-6 + ex * 0.7, -4 + ey * 0.5, 4, 3);
      ctx.fillRect(2 + ex * 0.7, -4 + ey * 0.5, 4, 3);
      return;
    } else if (e.archetype === 'mortar') {
      // Hexagonal Heavy Artillery Turret-Beast
      ctx.beginPath();
      for (let s = 0; s < 6; s++) {
        const a = (s * Math.PI) / 3;
        const px = Math.cos(a) * r * 1.08;
        const py = Math.sin(a) * r * 0.95;
        if (s === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#fde047';
      ctx.fillRect(-6, -6, 12, 12);
      ctx.strokeRect(-6, -6, 12, 12);
    } else {
      // Feinter: Sharp Hex-Blade Sentinel
      ctx.beginPath();
      ctx.moveTo(0, -r * 1.12);
      ctx.lineTo(r * 0.95, -r * 0.35);
      ctx.lineTo(r * 0.78, r * 0.88);
      ctx.lineTo(-r * 0.78, r * 0.88);
      ctx.lineTo(-r * 0.95, -r * 0.35);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    // Glowing sharp slit eyes (serious, never cutesy)
    const eyeSep = Math.max(4.5, r * 0.34);
    ctx.fillStyle = '#09090d';
    ctx.fillRect(-eyeSep - 3 + ex, -4 + ey, 6, 4.5);
    ctx.fillRect(eyeSep - 3 + ex, -4 + ey, 6, 4.5);
    ctx.fillStyle = '#fef08a';
    ctx.fillRect(-eyeSep - 1.5 + ex, -2.5 + ey, 3.5, 2.2);
    ctx.fillRect(eyeSep - 1.5 + ex, -2.5 + ey, 3.5, 2.2);

    if (e.isElite) {
      ctx.fillStyle = '#fbbf24';
      ctx.beginPath();
      ctx.moveTo(-7, -r - 2);
      ctx.lineTo(-5, -r - 10);
      ctx.lineTo(0, -r - 5);
      ctx.lineTo(5, -r - 10);
      ctx.lineTo(7, -r - 2);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
  }

  private drawPet(ctx: CanvasRenderingContext2D, pet: PetEntity, alpha: number): void {
    const px = lerp(pet.prevX, pet.x, alpha);
    const py = lerp(pet.prevY, pet.y, alpha);
    const bob = Math.abs(Math.sin(pet.bobPhase)) * 3;
    const meta = PET_CONFIGS[pet.kind];

    ctx.save();
    ctx.translate(px, py);

    ctx.fillStyle = 'rgba(4, 4, 8, 0.42)';
    ctx.beginPath();
    ctx.ellipse(0, 10, 10, 4.2, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.translate(0, -bob);
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.2;

    if (pet.kind === 'hound') {
      // Steel Hound (angular wolf mask)
      ctx.fillStyle = meta.bodyColor;
      ctx.beginPath();
      ctx.moveTo(-10, -11);
      ctx.lineTo(-3, -6);
      ctx.lineTo(3, -6);
      ctx.lineTo(10, -11);
      ctx.lineTo(11, 5);
      ctx.lineTo(0, 11);
      ctx.lineTo(-11, 5);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (pet.kind === 'owl') {
      // Tactical Recon Drone
      ctx.fillStyle = meta.bodyColor;
      ctx.beginPath();
      ctx.moveTo(0, -11);
      ctx.lineTo(13, 0);
      ctx.lineTo(0, 9);
      ctx.lineTo(-13, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else {
      // Cryo Core Prism
      ctx.fillStyle = meta.bodyColor;
      ctx.beginPath();
      ctx.moveTo(0, -12);
      ctx.lineTo(11, -3);
      ctx.lineTo(8, 10);
      ctx.lineTo(-8, 10);
      ctx.lineTo(-11, -3);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    ctx.fillStyle = '#09090d';
    ctx.fillRect(-6, -2, 12, 4);
    ctx.fillStyle = '#fef08a';
    ctx.fillRect(-4.5, -1, 3, 2);
    ctx.fillRect(1.5, -1, 3, 2);
    ctx.restore();
  }

  /**
   * Customizable high-detail tactical hero sprite driven by world.appearance.
   */
  private drawPlayer(ctx: CanvasRenderingContext2D, world: World, alpha: number): void {
    const squad = world.players.length > 1;
    // Draw teammates first so the local hero is always on top.
    for (const p of world.players) {
      if (p.slot !== world.localSlot) this.drawOnePlayer(ctx, world, p, alpha, squad);
    }
    const me = world.players.find((p) => p.slot === world.localSlot) ?? world.player;
    this.drawOnePlayer(ctx, world, me, alpha, squad);
  }

  private drawOnePlayer(
    ctx: CanvasRenderingContext2D,
    world: World,
    p: PlayerEntity,
    alpha: number,
    squad: boolean,
  ): void {
    const isLocal = p.slot === world.localSlot;
    const appearance = isLocal ? world.appearance : p.appearance;
    const drawX = lerp(p.prevX, p.x, alpha);
    const drawY = lerp(p.prevY, p.y, alpha);

    if (p.hp <= 0) {
      if (squad) this.drawDownedHero(ctx, p, appearance.visorColor, drawX, drawY);
      return;
    }

    const walkBob = Math.abs(Math.sin(p.walkDistance * 0.085)) * 2.8;
    const invulnBlink = p.invulnTimer > 0 && Math.floor(this.pulseClock * 20) % 2 === 0;

    ctx.save();
    ctx.translate(drawX, drawY);
    if (invulnBlink) ctx.globalAlpha = 0.55;

    // Ground shadow
    ctx.fillStyle = 'rgba(4, 6, 12, 0.58)';
    ctx.beginPath();
    ctx.ellipse(0, p.radius * 0.94, p.radius * 1.05, p.radius * 0.42, 0, 0, Math.PI * 2);
    ctx.fill();

    // Squad marker ring under the feet (each hero keeps their own colour)
    if (squad) {
      ctx.strokeStyle = appearance.visorColor;
      ctx.globalAlpha = (invulnBlink ? 0.55 : 1) * (isLocal ? 0.9 : 0.6);
      ctx.lineWidth = isLocal ? 2.2 : 1.6;
      ctx.beginPath();
      ctx.ellipse(0, p.radius * 0.94, p.radius * 1.35, p.radius * 0.56, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = invulnBlink ? 0.55 : 1;
    }

    // Hiper-Reflejo / Status aura
    if (p.hyperReflexTimer > 0) {
      ctx.strokeStyle = appearance.visorColor;
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.arc(0, 0, p.radius + 9 + Math.sin(this.pulseClock * 24) * 2, 0, Math.PI * 2);
      ctx.stroke();
    } else if (p.freezeTimer > 0 || p.poisonTimer > 0) {
      ctx.strokeStyle = p.freezeTimer > 0 ? '#38bdf8' : '#a3e635';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(0, 0, p.radius + 7, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.save();
    ctx.translate(0, -walkBob);
    ctx.scale(p.scaleX, p.scaleY);
    drawCharacterSprite(ctx, {
      appearance,
      aimAngle: p.aimAngle,
      activeWeapon: p.activeWeapon,
      clock: this.pulseClock,
      hitFlash: p.hitFlashTimer > 0,
      dashing: p.dashTimer > 0,
      hyperReflex: p.hyperReflexTimer > 0,
      showWeapon: true,
    });
    ctx.restore();

    if (squad) this.drawNameTag(ctx, p, appearance.visorColor, isLocal);
    ctx.restore();
  }

  /** Name + mini health bar floating above a squad member (the local hero also gets a "you" chevron). */
  private drawNameTag(ctx: CanvasRenderingContext2D, p: PlayerEntity, color: string, isLocal: boolean): void {
    const y = -p.radius - 30;
    ctx.save();
    ctx.textAlign = 'center';
    ctx.font = '800 11px ui-sans-serif, system-ui, sans-serif';
    ctx.lineWidth = 3.4;
    ctx.strokeStyle = 'rgba(6, 6, 10, 0.92)';
    ctx.strokeText(p.name, 0, y);
    ctx.fillStyle = color;
    ctx.fillText(p.name, 0, y);

    const barW = 34;
    const ratio = Math.max(0, Math.min(1, p.hp / Math.max(1, p.maxHp)));
    ctx.fillStyle = 'rgba(6, 6, 10, 0.78)';
    ctx.fillRect(-barW / 2 - 1, y + 4, barW + 2, 6);
    ctx.fillStyle = ratio > 0.5 ? '#34d399' : ratio > 0.25 ? '#fbbf24' : '#f43f5e';
    ctx.fillRect(-barW / 2, y + 5, barW * ratio, 4);

    if (isLocal) {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(0, y - 10);
      ctx.lineTo(-5, y - 17);
      ctx.lineTo(5, y - 17);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  /** A fallen hero lies on the floor with a progress ring that fills while a teammate stands close. */
  private drawDownedHero(ctx: CanvasRenderingContext2D, p: PlayerEntity, color: string, x: number, y: number): void {
    const pulse = 0.5 + 0.5 * Math.sin(this.pulseClock * 5);
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = 'rgba(4, 6, 12, 0.55)';
    ctx.beginPath();
    ctx.ellipse(0, 4, p.radius * 1.2, p.radius * 0.55, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#334155';
    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(0, 0, p.radius * 0.95, p.radius * 0.6, 0.15, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // revive range hint + progress
    ctx.strokeStyle = `rgba(251, 191, 36, ${(0.25 + pulse * 0.3).toFixed(3)})`;
    ctx.lineWidth = 1.6;
    ctx.setLineDash([5, 5]);
    ctx.beginPath();
    ctx.arc(0, 0, 74, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    if (p.reviveProgress > 0) {
      ctx.strokeStyle = '#34d399';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(0, 0, p.radius + 12, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * p.reviveProgress);
      ctx.stroke();
    }

    ctx.textAlign = 'center';
    ctx.font = '800 11px ui-sans-serif, system-ui, sans-serif';
    ctx.lineWidth = 3.4;
    ctx.strokeStyle = 'rgba(6, 6, 10, 0.92)';
    ctx.strokeText(p.name, 0, -p.radius - 18);
    ctx.fillStyle = '#fbbf24';
    ctx.fillText(p.name, 0, -p.radius - 18);
    ctx.font = '700 9px ui-sans-serif, system-ui, sans-serif';
    ctx.strokeText('REANIMAR', 0, -p.radius - 7);
    ctx.fillStyle = '#e2e8f0';
    ctx.fillText('REANIMAR', 0, -p.radius - 7);
    ctx.restore();
  }

  private drawProjectiles(ctx: CanvasRenderingContext2D, world: World, alpha: number): void {
    world.projectiles.forEachActive((proj) => {
      const px = lerp(proj.prevX, proj.x, alpha);
      const py = lerp(proj.prevY, proj.y, alpha);

      ctx.save();
      if (proj.owner === 'enemy') {
        // Ultra high-contrast enemy bullet: dark ring + bright neon core + pure white center
        ctx.fillStyle = proj.color;
        ctx.strokeStyle = INK;
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.arc(px, py, proj.radius + 1.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(px, py, Math.max(2.2, proj.radius * 0.48), 0, Math.PI * 2);
        ctx.fill();
      } else if (proj.kind === 'slash_wave') {
        const ang = Math.atan2(proj.vy, proj.vx);
        ctx.translate(px, py);
        ctx.rotate(ang);
        ctx.strokeStyle = '#f43f5e';
        ctx.lineWidth = 6;
        ctx.beginPath();
        ctx.arc(-6, 0, 16, -0.95, 0.95);
        ctx.stroke();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.arc(-6, 0, 16, -0.8, 0.8);
        ctx.stroke();
      } else if (proj.kind === 'rocket') {
        const ang = Math.atan2(proj.vy, proj.vx);
        ctx.translate(px, py);
        ctx.rotate(ang);
        ctx.fillStyle = '#f43f5e';
        ctx.strokeStyle = INK;
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(12, 0);
        ctx.lineTo(-9, -6.5);
        ctx.lineTo(-6, 0);
        ctx.lineTo(-9, 6.5);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      } else if (proj.kind === 'plasma') {
        ctx.fillStyle = 'rgba(192, 132, 252, 0.35)';
        ctx.beginPath();
        ctx.arc(px, py, proj.radius + 4, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#e879f9';
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(px, py, proj.radius * 0.82, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      } else {
        // Sharp elongated bolt / pellet
        const ang = Math.atan2(proj.vy, proj.vx);
        ctx.translate(px, py);
        ctx.rotate(ang);
        ctx.fillStyle = proj.color;
        ctx.strokeStyle = INK;
        ctx.lineWidth = 1.8;
        ctx.fillRect(-proj.radius * 1.4, -proj.radius * 0.72, proj.radius * 2.8, proj.radius * 1.44);
        ctx.strokeRect(-proj.radius * 1.4, -proj.radius * 0.72, proj.radius * 2.8, proj.radius * 1.44);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(-proj.radius * 0.6, -proj.radius * 0.32, proj.radius * 1.4, proj.radius * 0.64);
      }
      ctx.restore();
    });
  }

  private drawParticles(ctx: CanvasRenderingContext2D, world: World): void {
    world.particles.forEachActive((pt) => {
      const ratio = Math.max(0, pt.life / pt.maxLife);
      ctx.save();
      ctx.globalAlpha = ratio;
      ctx.fillStyle = pt.color;
      const sz = pt.size * (0.45 + ratio * 0.65);
      ctx.fillRect(pt.x - sz * 0.5, pt.y - sz * 0.5, sz, sz);
      ctx.restore();
    });
  }

  private drawDynamicLighting(ctx: CanvasRenderingContext2D, world: World, palette: BiomePalette): void {
    const drawPool = (x: number, y: number, radius: number, color: string, alpha: number) => {
      if (alpha <= 0.005) return;
      ctx.save();
      ctx.globalAlpha = alpha;
      const g = ctx.createRadialGradient(x, y, 2, x, y, radius);
      g.addColorStop(0, color);
      g.addColorStop(0.55, color);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, y, radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    };

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';

    // 1. Player tactical lantern / visor aura
    for (const p of world.players) {
      if (p.hp <= 0) continue;
      const tint = p.slot === world.localSlot ? world.appearance.visorColor : p.appearance.visorColor;
      drawPool(p.x, p.y, p.hyperReflexTimer > 0 ? 185 : 138, tint, p.hyperReflexTimer > 0 ? 0.2 : 0.11);
    }

    // 2. Active weapon muzzle flash floor bounce light
    for (let i = 0; i < world.muzzleFlashes.length; i++) {
      const mf = world.muzzleFlashes[i];
      const ratio = Math.max(0, mf.life / mf.maxLife);
      drawPool(mf.x, mf.y, mf.radius * 3.8, mf.color, 0.28 * ratio);
    }

    // 3. Exit portal glow when unlocked
    if (world.room.exitGate.unlocked) {
      const g = world.room.exitGate;
      drawPool(
        g.x + g.width * 0.5,
        g.y + g.height * 0.5,
        130 + Math.sin(this.pulseClock * 5) * 14,
        palette.accent,
        0.18,
      );
    }

    // 4. NPC Forge / Healer lantern & Sanctuary landmarks
    if (world.room.npc) {
      const flicker = 0.14 + Math.sin(this.pulseClock * 9.5) * 0.03;
      drawPool(
        world.room.npc.x,
        world.room.npc.y,
        125,
        world.room.npc.kind === 'blacksmith' ? '#fb923c' : '#34d399',
        flicker,
      );
    }
    if (world.room.bonusAltar && !world.room.bonusAltar.used) {
      drawPool(world.room.bonusAltar.x, world.room.bonusAltar.y, 130, '#c084fc', 0.16);
    }
    if (world.room.gashapon && !world.room.gashapon.exploded) {
      drawPool(world.room.gashapon.x, world.room.gashapon.y, 115, '#38bdf8', 0.14);
    }
    if (world.room.challengeObelisk && world.room.challengeObelisk.state !== 'completed') {
      drawPool(world.room.challengeObelisk.x, world.room.challengeObelisk.y, 135, '#f43f5e', 0.16);
    }

    // 5. Boss intimidating ground aura
    const boss = world.getLivingBoss();
    if (boss) {
      drawPool(
        boss.x,
        boss.y,
        boss.bossPhase === 2 ? 210 : 155,
        boss.bossPhase === 2 ? '#ef4444' : '#a855f7',
        boss.bossPhase === 2 ? 0.22 + Math.sin(this.pulseClock * 11) * 0.05 : 0.15,
      );
    }

    // 6. Bright projectiles casting dynamic light onto the floor (capped for mobile 60fps)
    let projLightCount = 0;
    world.projectiles.forEachActive((proj) => {
      if (projLightCount >= 18) return;
      projLightCount += 1;
      const rad = proj.kind === 'rocket' || proj.kind === 'plasma' ? 68 : 42;
      drawPool(proj.x, proj.y, rad, proj.color, proj.owner === 'enemy' ? 0.14 : 0.12);
    });

    ctx.restore();
  }

  private drawDashGhosts(ctx: CanvasRenderingContext2D, world: World): void {
    if (world.dashGhosts.length === 0) return;
    for (let i = 0; i < world.dashGhosts.length; i++) {
      const g = world.dashGhosts[i];
      const ratio = Math.max(0, g.life / g.maxLife);
      ctx.save();
      ctx.translate(g.x, g.y);
      ctx.globalAlpha = ratio * 0.36;
      ctx.fillStyle = g.color;
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(0, 0, world.player.radius * (0.75 + ratio * 0.25), 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
  }

  private drawMuzzleFlashes(ctx: CanvasRenderingContext2D, world: World): void {
    if (world.muzzleFlashes.length === 0) return;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < world.muzzleFlashes.length; i++) {
      const mf = world.muzzleFlashes[i];
      const ratio = Math.max(0, mf.life / mf.maxLife);
      const len = mf.radius * (0.7 + ratio * 0.65);
      const spread = mf.radius * 0.42 * ratio;

      ctx.save();
      ctx.translate(mf.x, mf.y);
      ctx.rotate(mf.angle);
      ctx.globalAlpha = ratio * 0.92;

      // Directional 3-spike geometric flash
      ctx.fillStyle = mf.color;
      ctx.beginPath();
      ctx.moveTo(len * 1.15, 0);
      ctx.lineTo(0, -spread);
      ctx.lineTo(len * 0.3, 0);
      ctx.lineTo(0, spread);
      ctx.closePath();
      ctx.fill();

      // Hot white inner core
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(len * 0.14, 0, Math.max(2.5, spread * 0.55), 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
    }
    ctx.restore();
  }

  private drawAmbientMotes(ctx: CanvasRenderingContext2D, world: World, theme: AestheticThemeConfig): void {
    const biome = world.room.biomeId;
    ctx.save();
    for (let i = 0; i < world.ambientMotes.length; i++) {
      const m = world.ambientMotes[i];
      const pulse = 0.55 + 0.45 * Math.sin(m.phase);
      ctx.globalAlpha = m.alpha * pulse;

      if (biome === 'lava') {
        // Glowing volcanic embers drifting upward
        ctx.fillStyle = i % 3 === 0 ? '#fde047' : '#f97316';
        ctx.fillRect(m.x, m.y, m.size * 1.25, m.size * 1.6);
      } else if (biome === 'ice') {
        // Crystalline snow/frost diamonds
        ctx.fillStyle = i % 2 === 0 ? '#e0f2fe' : '#7dd3fc';
        ctx.save();
        ctx.translate(m.x, m.y);
        ctx.rotate(Math.PI * 0.25 + m.phase * 0.25);
        ctx.fillRect(-m.size * 0.65, -m.size * 0.65, m.size * 1.3, m.size * 1.3);
        ctx.restore();
      } else if (biome === 'toxic') {
        // Floating toxic spores with halo ring
        ctx.fillStyle = '#a3e635';
        ctx.beginPath();
        ctx.arc(m.x, m.y, m.size * 0.85, 0, Math.PI * 2);
        ctx.fill();
      } else if (biome === 'void') {
        // Purple/indigo arcane wisps
        ctx.fillStyle = i % 2 === 0 ? '#c084fc' : '#60a5fa';
        ctx.fillRect(m.x, m.y, m.size * 1.4, m.size * 0.9);
      } else {
        // Tech cyber micro-sparks
        ctx.fillStyle = i % 3 === 0 ? '#38bdf8' : theme.moteColor;
        ctx.fillRect(m.x, m.y, m.size * 1.5, m.size * 0.75);
      }
    }
    ctx.restore();
  }

  private drawFloatingTexts(ctx: CanvasRenderingContext2D, world: World): void {
    ctx.save();
    ctx.textAlign = 'center';
    world.floatingTexts.forEachActive((ft) => {
      const ratio = Math.max(0, ft.life / ft.maxLife);
      ctx.globalAlpha = Math.min(1, ratio * 1.45);
      ctx.font = `900 ${Math.round(14 * ft.scale)}px ui-sans-serif, system-ui, sans-serif`;
      ctx.strokeStyle = 'rgba(6, 6, 10, 0.96)';
      ctx.lineWidth = 4.2;
      ctx.strokeText(ft.text, ft.x, ft.y);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, ft.x, ft.y);
    });
    ctx.restore();
  }

  private drawVignette(ctx: CanvasRenderingContext2D, world: World, theme: AestheticThemeConfig): void {
    const cx = this.viewportWidth * 0.5;
    const cy = this.viewportHeight * 0.5;
    const outerR = Math.hypot(cx, cy);
    const vig = ctx.createRadialGradient(cx, cy, outerR * 0.5, cx, cy, outerR);
    vig.addColorStop(0, 'rgba(0, 0, 0, 0)');
    vig.addColorStop(1, theme.vignetteTint);
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, this.viewportWidth, this.viewportHeight);

    // Subtle dramatic low-HP heartbeat rim pulse
    if (world.player.hp > 0 && world.player.hp <= 2) {
      const beat = 0.5 + 0.5 * Math.sin(this.pulseClock * 7.2);
      const lowVig = ctx.createRadialGradient(cx, cy, outerR * 0.45, cx, cy, outerR);
      lowVig.addColorStop(0, 'rgba(0, 0, 0, 0)');
      lowVig.addColorStop(1, `rgba(225, 29, 72, ${(0.18 + beat * 0.18).toFixed(3)})`);
      ctx.fillStyle = lowVig;
      ctx.fillRect(0, 0, this.viewportWidth, this.viewportHeight);
    } else if (world.getLivingBoss()) {
      const bossBeat = 0.5 + 0.5 * Math.sin(this.pulseClock * 4.2);
      const bossVig = ctx.createRadialGradient(cx, cy, outerR * 0.56, cx, cy, outerR);
      bossVig.addColorStop(0, 'rgba(0, 0, 0, 0)');
      bossVig.addColorStop(1, `rgba(139, 92, 246, ${(0.14 + bossBeat * 0.1).toFixed(3)})`);
      ctx.fillStyle = bossVig;
      ctx.fillRect(0, 0, this.viewportWidth, this.viewportHeight);
    }
  }

  private drawReticle(
    ctx: CanvasRenderingContext2D,
    world: World,
    pointer: PointerState,
    theme: AestheticThemeConfig,
  ): void {
    const x = pointer.screenX;
    const y = pointer.screenY;
    const w = world.player.activeWeapon;
    const color =
      w === 'sniper'
        ? '#fbbf24'
        : w === 'rocket'
          ? '#f43f5e'
          : w === 'shotgun'
            ? '#fb923c'
            : w === 'plasma'
              ? '#c084fc'
              : theme.accentOverride;

    ctx.save();
    ctx.translate(x, y);
    ctx.strokeStyle = INK;
    ctx.lineWidth = 4;
    const r = w === 'shotgun' ? 14 : w === 'sniper' ? 9 : 11;

    ctx.beginPath();
    ctx.moveTo(-r - 5, 0);
    ctx.lineTo(-r + 3, 0);
    ctx.moveTo(r - 3, 0);
    ctx.lineTo(r + 5, 0);
    ctx.moveTo(0, -r - 5);
    ctx.lineTo(0, -r + 3);
    ctx.moveTo(0, r - 3);
    ctx.lineTo(0, r + 5);
    ctx.stroke();

    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(-1.5, -1.5, 3, 3);
    ctx.restore();
  }
}
