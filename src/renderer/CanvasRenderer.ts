import { ARENA_CONFIG, BIOME_PALETTES } from '../core/config';
import type { BiomePalette } from '../core/config';
import type { EnemyEntity, GamePhase, HazardEntity } from '../core/types';
import type { World } from '../core/World';
import { ENEMY_CONFIGS } from '../entities/Enemy';
import type { Camera } from '../engine/Camera';
import type { PointerState } from '../engine/InputManager';

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/**
 * Pure read-only HTML5 Canvas 2D renderer.
 * Draws non-square biome arenas, interactive elemental hazards, Cryo/Poison zones,
 * Boss & Elite auras, Energy Shields, Sniper hitscan beams, Rocket shockwaves, and all 8 enemy archetypes.
 */
export class CanvasRenderer {
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private resizeObserver: ResizeObserver | null = null;
  private width = 1280;
  private height = 720;
  private dpr = 1;
  private time = 0;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Could not initialize 2D canvas context.');
    }
    this.ctx = ctx;
    this.resize();
    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(canvas);
  }

  public get viewportWidth(): number {
    return this.width;
  }

  public get viewportHeight(): number {
    return this.height;
  }

  public destroy(): void {
    if (this.resizeObserver) {
      this.resizeObserver.disconnect();
      this.resizeObserver = null;
    }
  }

  public resize(): void {
    const rect = this.canvas.getBoundingClientRect();
    this.width = Math.max(1, Math.floor(rect.width || window.innerWidth));
    this.height = Math.max(1, Math.floor(rect.height || window.innerHeight));
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = Math.floor(this.width * this.dpr);
    this.canvas.height = Math.floor(this.height * this.dpr);
  }

  public render(
    world: World,
    camera: Camera,
    pointer: PointerState,
    phase: GamePhase,
    alpha: number,
    realDt: number,
  ): void {
    this.time += realDt;
    const ctx = this.ctx;
    const palette = BIOME_PALETTES[world.room.biomeIndex % BIOME_PALETTES.length];

    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.fillStyle = palette.voidFill;
    ctx.fillRect(0, 0, this.width, this.height);

    const camX = camera.x + camera.shakeX;
    const camY = camera.y + camera.shakeY;
    const offsetX = this.width * 0.5 - camX;
    const offsetY = this.height * 0.5 - camY;

    ctx.save();
    ctx.translate(offsetX, offsetY);

    this.drawRoomFloorAndWalls(world, palette);
    this.drawStatusZones(world);
    this.drawMortarTelegraphs(world);
    this.drawObstacles(world, palette);
    this.drawHazards(world);
    this.drawExitGate(world);
    this.drawPickups(world);
    this.drawEnemyTelegraphs(world);

    if (phase !== 'title') {
      this.drawSniperSightline(world, pointer, alpha);
      this.drawTrackingBeam(world, alpha);
    }

    this.drawBeamFlashes(world);
    this.drawShockwaves(world);
    this.drawEnemies(world, alpha);

    if (phase !== 'title') {
      this.drawPlayer(world, alpha);
    }

    this.drawProjectiles(world, alpha);
    this.drawParticles(world);
    this.drawFloatingTexts(world);

    ctx.restore();

    // Peripheral status vignettes (Low HP / Frozen / Poisoned)
    if (phase === 'playing' && world.player.hp > 0) {
      if (world.player.hp <= 2) {
        const pulse = 0.22 + Math.sin(this.time * 6) * 0.08;
        this.drawVignette(`rgba(244, 63, 94, ${pulse.toFixed(3)})`);
      } else if (world.player.poisonTimer > 0) {
        this.drawVignette('rgba(132, 204, 22, 0.22)');
      } else if (world.player.freezeTimer > 0) {
        this.drawVignette('rgba(56, 189, 248, 0.22)');
      }
    }

    if (phase === 'playing' && pointer.inside) {
      this.drawCrosshair(world, pointer);
    }
  }

  private drawVignette(edgeColor: string): void {
    const ctx = this.ctx;
    const grad = ctx.createRadialGradient(
      this.width * 0.5,
      this.height * 0.5,
      Math.min(this.width, this.height) * 0.34,
      this.width * 0.5,
      this.height * 0.5,
      Math.max(this.width, this.height) * 0.72,
    );
    grad.addColorStop(0, 'rgba(0, 0, 0, 0)');
    grad.addColorStop(1, edgeColor);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, this.width, this.height);
  }

  private drawRoomFloorAndWalls(world: World, palette: BiomePalette): void {
    const ctx = this.ctx;
    const { width, height, biomeId, wallBlocks, isBossRoom } = world.room;
    const wall = ARENA_CONFIG.wallThickness;

    // Outer architectural hull
    ctx.fillStyle = palette.wallFill;
    ctx.fillRect(0, 0, width, height);

    // Base playable floor
    ctx.fillStyle = palette.floorBase;
    ctx.fillRect(wall, wall, width - wall * 2, height - wall * 2);

    // Tactical tile grid
    ctx.strokeStyle = palette.floorGrid;
    ctx.lineWidth = 1;
    const step = ARENA_CONFIG.tileSize;
    ctx.beginPath();
    for (let x = wall + step; x < width - wall; x += step) {
      ctx.moveTo(x, wall);
      ctx.lineTo(x, height - wall);
    }
    for (let y = wall + step; y < height - wall; y += step) {
      ctx.moveTo(wall, y);
      ctx.lineTo(width - wall, y);
    }
    ctx.stroke();

    // Biome-specific atmospheric floor engravings
    ctx.save();
    if (biomeId === 'lava') {
      // Glowing magma fissures along floor edges
      ctx.strokeStyle = `rgba(249, 115, 22, ${(0.24 + Math.sin(this.time * 2.4) * 0.08).toFixed(3)})`;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(wall + 80, height * 0.32);
      ctx.lineTo(width * 0.36, height * 0.44);
      ctx.lineTo(width * 0.48, height * 0.38);
      ctx.moveTo(width - wall - 80, height * 0.68);
      ctx.lineTo(width * 0.64, height * 0.58);
      ctx.lineTo(width * 0.54, height * 0.64);
      ctx.stroke();
    } else if (biomeId === 'ice') {
      // Crystalline geometric refraction shards
      ctx.strokeStyle = 'rgba(186, 230, 253, 0.14)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(width * 0.5, wall + 60);
      ctx.lineTo(width * 0.5 + 140, height * 0.5);
      ctx.lineTo(width * 0.5, height - wall - 60);
      ctx.lineTo(width * 0.5 - 140, height * 0.5);
      ctx.closePath();
      ctx.stroke();
    } else if (biomeId === 'toxic') {
      // Bio-containment drainage channels
      ctx.fillStyle = `rgba(132, 204, 22, ${(0.07 + Math.sin(this.time * 3) * 0.025).toFixed(3)})`;
      ctx.fillRect(wall + 24, height * 0.5 - 10, width - wall * 2 - 48, 20);
    } else if (biomeId === 'void') {
      // Concentric astral glyphs
      ctx.strokeStyle = 'rgba(167, 139, 250, 0.18)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(width * 0.5, height * 0.5, 160, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Center chamber tactical reticle (or Boss Arena seal)
    ctx.strokeStyle = isBossRoom ? 'rgba(239, 68, 68, 0.28)' : palette.floorAccent;
    ctx.lineWidth = isBossRoom ? 2.5 : 1.5;
    ctx.beginPath();
    ctx.arc(width * 0.5, height * 0.5, isBossRoom ? 124 : 90, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(width * 0.5 - 118, height * 0.5);
    ctx.lineTo(width * 0.5 - 64, height * 0.5);
    ctx.moveTo(width * 0.5 + 64, height * 0.5);
    ctx.lineTo(width * 0.5 + 118, height * 0.5);
    ctx.stroke();
    ctx.restore();

    // Inner bevel outer wall border
    ctx.strokeStyle = palette.wallBorder;
    ctx.lineWidth = 2;
    ctx.strokeRect(wall, wall, width - wall * 2, height - wall * 2);

    // Non-square architectural wall cutouts (seamless hull recesses)
    for (const wb of wallBlocks) {
      ctx.fillStyle = palette.voidFill;
      ctx.fillRect(wb.x, wb.y, wb.w, wb.h);

      // Thick inner bulkhead rim
      ctx.fillStyle = palette.wallFill;
      ctx.fillRect(wb.x, wb.y, wb.w, 12);
      ctx.fillRect(wb.x, wb.y + wb.h - 12, wb.w, 12);
      ctx.fillRect(wb.x, wb.y, 12, wb.h);
      ctx.fillRect(wb.x + wb.w - 12, wb.y, 12, wb.h);

      ctx.strokeStyle = palette.wallBorder;
      ctx.lineWidth = 2.2;
      ctx.strokeRect(wb.x + 1, wb.y + 1, wb.w - 2, wb.h - 2);

      // Subtle diagonal architectural hazard hatch inside recessed void
      ctx.save();
      ctx.beginPath();
      ctx.rect(wb.x + 12, wb.y + 12, Math.max(0, wb.w - 24), Math.max(0, wb.h - 24));
      ctx.clip();
      ctx.strokeStyle = palette.floorAccent;
      ctx.lineWidth = 1;
      for (let d = -wb.h; d < wb.w + wb.h; d += 22) {
        ctx.beginPath();
        ctx.moveTo(wb.x + d, wb.y);
        ctx.lineTo(wb.x + d - wb.h, wb.y + wb.h);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  private drawStatusZones(world: World): void {
    const ctx = this.ctx;
    for (const zone of world.statusZones) {
      const fade = Math.min(1, zone.life / 1.1);
      const pulse = 0.85 + Math.sin(this.time * 5 + zone.id) * 0.12;
      ctx.save();
      ctx.globalAlpha = fade;

      const grad = ctx.createRadialGradient(zone.x, zone.y, 12, zone.x, zone.y, zone.radius);
      if (zone.kind === 'cryo') {
        grad.addColorStop(0, 'rgba(56, 189, 248, 0.34)');
        grad.addColorStop(0.75, 'rgba(14, 165, 233, 0.16)');
        grad.addColorStop(1, 'rgba(56, 189, 248, 0)');
      } else {
        grad.addColorStop(0, 'rgba(132, 204, 22, 0.36)');
        grad.addColorStop(0.75, 'rgba(77, 124, 15, 0.18)');
        grad.addColorStop(1, 'rgba(132, 204, 22, 0)');
      }
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(zone.x, zone.y, zone.radius, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = zone.kind === 'cryo' ? 'rgba(125, 211, 252, 0.6)' : 'rgba(163, 230, 53, 0.62)';
      ctx.lineWidth = 2;
      ctx.setLineDash([8, 6]);
      ctx.beginPath();
      ctx.arc(zone.x, zone.y, zone.radius * pulse, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  private drawMortarTelegraphs(world: World): void {
    const ctx = this.ctx;
    for (const m of world.mortarTelegraphs) {
      const pct = Math.max(0, Math.min(1, 1 - m.timer / Math.max(0.01, m.maxTimer)));
      ctx.save();
      ctx.fillStyle = `rgba(239, 68, 68, ${(0.1 + pct * 0.2).toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(m.x, m.y, m.radius, 0, Math.PI * 2);
      ctx.fill();

      // Filling detonation inner circle
      ctx.fillStyle = `rgba(249, 115, 22, ${(0.18 + pct * 0.25).toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(m.x, m.y, m.radius * pct, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = m.color;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(m.x, m.y, m.radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  private drawObstacles(world: World, palette: BiomePalette): void {
    const ctx = this.ctx;
    for (const obs of world.room.obstacles) {
      ctx.fillStyle = 'rgba(0, 0, 0, 0.36)';
      ctx.fillRect(obs.x + 6, obs.y + 8, obs.w, obs.h);

      ctx.fillStyle = palette.pillarFill;
      ctx.fillRect(obs.x, obs.y, obs.w, obs.h);

      ctx.fillStyle = palette.pillarHighlight;
      ctx.fillRect(obs.x, obs.y, obs.w, 5);

      ctx.strokeStyle = palette.wallBorder;
      ctx.lineWidth = 1.5;
      ctx.strokeRect(obs.x + 0.5, obs.y + 0.5, obs.w - 1, obs.h - 1);

      ctx.fillStyle = 'rgba(226, 232, 240, 0.16)';
      ctx.fillRect(obs.x + 7, obs.y + 10, 4, 4);
      ctx.fillRect(obs.x + obs.w - 11, obs.y + 10, 4, 4);
    }
  }

  private drawHazards(world: World): void {
    const ctx = this.ctx;
    for (const h of world.hazards) {
      if (h.detonated) continue;
      this.drawSingleHazard(ctx, h);
    }
  }

  private drawSingleHazard(ctx: CanvasRenderingContext2D, h: HazardEntity): void {
    const flash = h.hitFlashTimer > 0;
    const pulse = 0.5 + 0.5 * Math.sin(this.time * 4.5 + h.id);
    const r = h.radius;

    ctx.save();
    ctx.translate(h.x, h.y);

    // Shadow
    ctx.fillStyle = 'rgba(0, 0, 0, 0.38)';
    ctx.beginPath();
    ctx.arc(3, 5, r, 0, Math.PI * 2);
    ctx.fill();

    if (h.kind === 'explosive') {
      // Octagonal volatile crimson barrel
      ctx.fillStyle = flash ? '#ffffff' : '#dc2626';
      ctx.strokeStyle = '#450a0a';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      for (let k = 0; k < 8; k++) {
        const a = (k * Math.PI) / 4 + Math.PI / 8;
        const px = Math.cos(a) * r;
        const py = Math.sin(a) * r;
        if (k === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Glowing volatile warning core
      ctx.fillStyle = `rgba(254, 240, 138, ${(0.7 + pulse * 0.3).toFixed(2)})`;
      ctx.beginPath();
      ctx.moveTo(0, -8);
      ctx.lineTo(7, 5);
      ctx.lineTo(-7, 5);
      ctx.closePath();
      ctx.fill();
    } else if (h.kind === 'cryo') {
      // Faceted crystalline ice canister
      ctx.fillStyle = flash ? '#ffffff' : '#0284c7';
      ctx.strokeStyle = '#082f49';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      for (let k = 0; k < 6; k++) {
        const a = (k * Math.PI) / 3;
        const px = Math.cos(a) * r;
        const py = Math.sin(a) * r;
        if (k === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Inner snowflake cross
      ctx.strokeStyle = '#e0f2fe';
      ctx.lineWidth = 2;
      for (let k = 0; k < 3; k++) {
        const a = (k * Math.PI) / 3;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * -8, Math.sin(a) * -8);
        ctx.lineTo(Math.cos(a) * 8, Math.sin(a) * 8);
        ctx.stroke();
      }
    } else {
      // Bubbling venom containment vat
      ctx.fillStyle = flash ? '#ffffff' : '#4d7c0f';
      ctx.strokeStyle = '#14532d';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#a3e635';
      ctx.beginPath();
      ctx.arc(-4, -3, 3.8, 0, Math.PI * 2);
      ctx.arc(5, -2, 3.2, 0, Math.PI * 2);
      ctx.arc(0, 5, 4.2, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }

  private drawExitGate(world: World): void {
    const ctx = this.ctx;
    const gate = world.room.exitGate;
    const wall = ARENA_CONFIG.wallThickness;

    if (gate.unlocked) {
      const pulse = 0.65 + Math.sin(this.time * 5.2) * 0.25;
      ctx.fillStyle = `rgba(16, 185, 129, ${(0.22 * pulse).toFixed(3)})`;
      ctx.fillRect(gate.x, wall - 6, gate.width, 34);

      ctx.fillStyle = '#064e3b';
      ctx.fillRect(gate.x, 4, gate.width, wall - 2);

      ctx.strokeStyle = '#10b981';
      ctx.lineWidth = 3;
      ctx.strokeRect(gate.x + 2, 4, gate.width - 4, wall - 4);

      const cx = gate.x + gate.width * 0.5;
      const cy = wall + 18 + Math.sin(this.time * 6) * 4;
      ctx.strokeStyle = '#34d399';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(cx - 12, cy + 6);
      ctx.lineTo(cx, cy - 5);
      ctx.lineTo(cx + 12, cy + 6);
      ctx.stroke();
    } else {
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(gate.x, 4, gate.width, wall - 4);
      ctx.strokeStyle = '#475569';
      ctx.lineWidth = 2;
      ctx.strokeRect(gate.x + 1, 4, gate.width - 2, wall - 4);
      ctx.strokeStyle = 'rgba(244, 63, 94, 0.55)';
      ctx.beginPath();
      ctx.moveTo(gate.x + 24, wall - 8);
      ctx.lineTo(gate.x + gate.width - 24, wall - 8);
      ctx.stroke();
    }
  }

  private drawPickups(world: World): void {
    const ctx = this.ctx;
    for (const p of world.pickups) {
      const bob = Math.sin(p.bobPhase) * 2.5;
      ctx.save();
      ctx.translate(p.x, p.y + bob);

      if (p.kind === 'vitality') {
        ctx.fillStyle = 'rgba(16, 185, 129, 0.22)';
        ctx.beginPath();
        ctx.arc(0, 0, p.radius + 5, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#10b981';
        ctx.strokeStyle = '#052e16';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, 0, p.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#ecfdf5';
        ctx.fillRect(-2, -5.5, 4, 11);
        ctx.fillRect(-5.5, -2, 11, 4);
      } else {
        ctx.rotate(Math.PI / 4);
        ctx.fillStyle = '#f59e0b';
        ctx.strokeStyle = '#451a03';
        ctx.lineWidth = 2;
        ctx.fillRect(-6, -6, 12, 12);
        ctx.strokeRect(-6, -6, 12, 12);
        ctx.fillStyle = '#fef3c7';
        ctx.fillRect(-2.5, -2.5, 5, 5);
      }

      ctx.restore();
    }
  }

  private drawEnemyTelegraphs(world: World): void {
    const ctx = this.ctx;
    for (const e of world.enemies) {
      if (e.dying || e.attackState !== 'windup') continue;
      const pct = Math.max(0, Math.min(1, 1 - e.attackTimer / Math.max(0.01, e.telegraphDuration)));

      if (e.archetype === 'sniper' || e.archetype === 'feinter') {
        const len = e.archetype === 'sniper' ? 580 : 280;
        ctx.save();
        ctx.strokeStyle =
          e.archetype === 'sniper'
            ? `rgba(245, 158, 11, ${(0.25 + pct * 0.65).toFixed(2)})`
            : `rgba(244, 63, 94, ${(0.2 + pct * 0.5).toFixed(2)})`;
        ctx.lineWidth = 1.5 + pct * 2;
        ctx.setLineDash([8, 6]);
        ctx.beginPath();
        ctx.moveTo(e.x, e.y);
        ctx.lineTo(e.x + Math.cos(e.telegraphAngle) * len, e.y + Math.sin(e.telegraphAngle) * len);
        ctx.stroke();
        ctx.restore();
      } else if (e.archetype === 'blinker') {
        // Destination ring + phase tether line
        ctx.save();
        ctx.strokeStyle = `rgba(236, 72, 153, ${(0.3 + pct * 0.65).toFixed(2)})`;
        ctx.lineWidth = 2;
        ctx.setLineDash([6, 6]);
        ctx.beginPath();
        ctx.moveTo(e.x, e.y);
        ctx.lineTo(e.blinkTargetX, e.blinkTargetY);
        ctx.stroke();

        ctx.setLineDash([]);
        ctx.beginPath();
        ctx.arc(e.blinkTargetX, e.blinkTargetY, e.radius + (1 - pct) * 14, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      } else if (e.archetype === 'bulwark' || (e.archetype === 'boss' && e.bossPatternIndex % 3 === 1)) {
        const len = e.isBoss ? 340 : 250;
        ctx.save();
        ctx.translate(e.x, e.y);
        ctx.rotate(e.telegraphAngle);
        ctx.fillStyle = e.isBoss
          ? `rgba(239, 68, 68, ${(0.14 + pct * 0.25).toFixed(2)})`
          : `rgba(168, 85, 247, ${(0.12 + pct * 0.24).toFixed(2)})`;
        ctx.strokeStyle = e.isBoss
          ? `rgba(253, 224, 71, ${(0.4 + pct * 0.55).toFixed(2)})`
          : `rgba(216, 180, 254, ${(0.35 + pct * 0.55).toFixed(2)})`;
        ctx.lineWidth = 2;
        ctx.fillRect(0, -e.radius, len, e.radius * 2);
        ctx.strokeRect(0, -e.radius, len, e.radius * 2);
        ctx.restore();
      } else if (e.archetype === 'boss') {
        // Radial warning pulse for Boss barrage / fan volley
        ctx.save();
        ctx.strokeStyle = `rgba(253, 224, 71, ${(0.3 + pct * 0.65).toFixed(2)})`;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(e.x, e.y, e.radius + 14 + pct * 22, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
    }
  }

  private drawSniperSightline(world: World, pointer: PointerState, alpha: number): void {
    const p = world.player;
    if (p.hp <= 0 || p.activeWeapon !== 'sniper') return;
    const px = lerp(p.prevX, p.x, alpha);
    const py = lerp(p.prevY, p.y, alpha);
    const ctx = this.ctx;
    const ready = p.sniperCooldownTimer <= 0.01;

    ctx.save();
    ctx.strokeStyle = ready ? 'rgba(251, 191, 36, 0.34)' : 'rgba(251, 191, 36, 0.12)';
    ctx.lineWidth = ready ? 1.5 : 1;
    ctx.setLineDash([6, 6]);
    ctx.beginPath();
    ctx.moveTo(px, py);
    if (pointer.inside) {
      ctx.lineTo(pointer.worldX, pointer.worldY);
    } else {
      ctx.lineTo(px + Math.cos(p.aimAngle) * 520, py + Math.sin(p.aimAngle) * 520);
    }
    ctx.stroke();
    ctx.restore();
  }

  private drawBeamFlashes(world: World): void {
    const ctx = this.ctx;
    for (const b of world.beamFlashes) {
      const a = Math.max(0, Math.min(1, b.life / b.maxLife));
      ctx.save();
      ctx.globalAlpha = a;
      ctx.lineCap = 'round';

      // Outer golden rail glow
      ctx.strokeStyle = b.color;
      ctx.lineWidth = b.width * (0.6 + 0.8 * a);
      ctx.beginPath();
      ctx.moveTo(b.x1, b.y1);
      ctx.lineTo(b.x2, b.y2);
      ctx.stroke();

      // White-hot core
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = Math.max(2, b.width * 0.42 * a);
      ctx.beginPath();
      ctx.moveTo(b.x1, b.y1);
      ctx.lineTo(b.x2, b.y2);
      ctx.stroke();

      // Impact flash ring at endpoint
      ctx.beginPath();
      ctx.arc(b.x2, b.y2, 12 * (1.3 - a * 0.6), 0, Math.PI * 2);
      ctx.strokeStyle = b.color;
      ctx.lineWidth = 2.5;
      ctx.stroke();
      ctx.restore();
    }
  }

  private drawShockwaves(world: World): void {
    const ctx = this.ctx;
    for (const sw of world.shockwaves) {
      const a = Math.max(0, Math.min(1, sw.life / sw.maxLife));
      ctx.save();
      ctx.globalAlpha = a * 0.85;
      ctx.strokeStyle = sw.color;
      ctx.lineWidth = 3 + 4 * a;
      ctx.beginPath();
      ctx.arc(sw.x, sw.y, sw.radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  private drawTrackingBeam(world: World, alpha: number): void {
    const p = world.player;
    if (!p.trackingActive || p.hp <= 0) return;

    const px = lerp(p.prevX, p.x, alpha);
    const py = lerp(p.prevY, p.y, alpha);
    const locked = p.trackingLockedEnemyId !== null;
    const ctx = this.ctx;

    ctx.save();
    ctx.strokeStyle = locked ? 'rgba(16, 185, 129, 0.32)' : 'rgba(34, 211, 238, 0.22)';
    ctx.lineWidth = locked ? 10 : 6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(px, py);
    ctx.lineTo(p.trackingBeamEndX, p.trackingBeamEndY);
    ctx.stroke();

    ctx.strokeStyle = locked ? '#34d399' : '#67e8f9';
    ctx.lineWidth = locked ? 3 : 2;
    ctx.beginPath();
    ctx.moveTo(px, py);
    ctx.lineTo(p.trackingBeamEndX, p.trackingBeamEndY);
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(p.trackingBeamEndX, p.trackingBeamEndY, locked ? 8 : 5, 0, Math.PI * 2);
    ctx.fillStyle = locked ? '#a7f3d0' : '#cffafe';
    ctx.fill();
    ctx.restore();
  }

  private drawEnemies(world: World, alpha: number): void {
    const ctx = this.ctx;
    for (const e of world.enemies) {
      const ex = lerp(e.prevX, e.x, alpha);
      const ey = lerp(e.prevY, e.y, alpha);
      const cfg = ENEMY_CONFIGS[e.archetype];

      for (let i = 0; i < e.trail.length; i++) {
        const t = e.trail[i];
        const a = (i / e.trail.length) * 0.22;
        ctx.beginPath();
        ctx.arc(t.x, t.y, t.r * (0.45 + 0.45 * (i / e.trail.length)), 0, Math.PI * 2);
        ctx.fillStyle =
          e.archetype === 'zigzag'
            ? `rgba(16, 185, 129, ${a})`
            : e.archetype === 'boss'
              ? `rgba(239, 68, 68, ${a})`
              : e.archetype === 'feinter'
                ? `rgba(6, 182, 212, ${a})`
                : `rgba(168, 85, 247, ${a})`;
        ctx.fill();
      }

      ctx.save();
      ctx.translate(ex, ey);

      if (e.dying) {
        const pct = Math.max(0, e.deathTimer / e.maxDeathTimer);
        ctx.globalAlpha = pct;
        const scale = 1 + (1 - pct) * 0.45;
        ctx.scale(scale, scale);
      }

      // Elite pulsing gold aura ring
      if (!e.dying && e.isElite) {
        const pulse = 0.55 + Math.sin(this.time * 6) * 0.25;
        ctx.beginPath();
        ctx.arc(0, 0, e.radius + 9, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(251, 191, 36, ${pulse.toFixed(2)})`;
        ctx.lineWidth = 2.6;
        ctx.setLineDash([7, 4]);
        ctx.stroke();
        ctx.setLineDash([]);
      }

      // Boss Phase 2 enrage ring
      if (!e.dying && e.isBoss && e.bossPhase === 2) {
        ctx.beginPath();
        ctx.arc(0, 0, e.radius + 12 + Math.sin(this.time * 9) * 3, 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(239, 68, 68, 0.72)';
        ctx.lineWidth = 3;
        ctx.stroke();
      }

      // Reflex Crit vulnerable halo
      if (!e.dying && e.reflexWindowTimer > 0) {
        const pct = e.reflexWindowTimer / 0.52;
        ctx.beginPath();
        ctx.arc(0, 0, e.radius + 7 + (1 - pct) * 6, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(245, 158, 11, ${(0.45 + pct * 0.55).toFixed(2)})`;
        ctx.lineWidth = 2.5;
        ctx.stroke();
      }

      this.drawEnemyShape(e, cfg.color, cfg.accentColor);

      // Status effect tints (Cryo frost ring & Poison droplets)
      if (!e.dying && e.freezeTimer > 0) {
        ctx.beginPath();
        ctx.arc(0, 0, e.radius + 3, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(56, 189, 248, 0.24)';
        ctx.fill();
        ctx.strokeStyle = '#7dd3fc';
        ctx.lineWidth = 2;
        ctx.stroke();
      }
      if (!e.dying && e.poisonTimer > 0) {
        ctx.beginPath();
        ctx.arc(0, 0, e.radius + 5, 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(132, 204, 22, 0.85)';
        ctx.lineWidth = 2;
        ctx.setLineDash([4, 4]);
        ctx.stroke();
        ctx.setLineDash([]);
      }

      // Energy Shield hexagonal barrier bubble
      if (!e.dying && e.shield > 0) {
        const shieldR = e.radius + 7;
        ctx.beginPath();
        for (let k = 0; k < 6; k++) {
          const a = (k * Math.PI) / 3 + this.time * 0.8;
          const sx = Math.cos(a) * shieldR;
          const sy = Math.sin(a) * shieldR;
          if (k === 0) ctx.moveTo(sx, sy);
          else ctx.lineTo(sx, sy);
        }
        ctx.closePath();
        ctx.fillStyle = e.shieldFlashTimer > 0 ? 'rgba(186, 230, 253, 0.42)' : 'rgba(56, 189, 248, 0.16)';
        ctx.fill();
        ctx.strokeStyle = e.shieldFlashTimer > 0 ? '#ffffff' : '#38bdf8';
        ctx.lineWidth = 2.2;
        ctx.stroke();
      }

      // Compact HP & Shield bars for non-bosses (Boss uses hero top HUD bar)
      if (!e.dying && !e.isBoss && (e.hp < e.maxHp || e.shield > 0 || e.isElite)) {
        const bw = Math.max(30, e.radius * 2);
        const bh = 4;
        const bx = -bw * 0.5;
        let by = -e.radius - 12;

        ctx.fillStyle = 'rgba(8, 13, 23, 0.85)';
        ctx.fillRect(bx - 1, by - 1, bw + 2, bh + 2);
        ctx.fillStyle = e.isElite ? '#fbbf24' : cfg.color;
        ctx.fillRect(bx, by, bw * Math.max(0, e.hp / e.maxHp), bh);

        if (e.maxShield > 0 && e.shield > 0) {
          by -= 6;
          ctx.fillStyle = 'rgba(8, 13, 23, 0.85)';
          ctx.fillRect(bx - 1, by - 1, bw + 2, 3 + 2);
          ctx.fillStyle = '#38bdf8';
          ctx.fillRect(bx, by, bw * Math.max(0, e.shield / e.maxShield), 3);
        }

        if (e.isElite) {
          ctx.font = '700 9px "JetBrains Mono", ui-monospace, monospace';
          ctx.textAlign = 'center';
          ctx.fillStyle = '#fde047';
          ctx.fillText('ELITE', 0, by - 5);
        }
      }

      ctx.restore();
    }
  }

  private drawEnemyShape(e: EnemyEntity, color: string, accent: string): void {
    const ctx = this.ctx;
    const flash = e.hitFlashTimer > 0;
    const fill = flash ? '#ffffff' : color;
    const r = e.radius;

    ctx.strokeStyle = '#070b13';
    ctx.lineWidth = 2.4;

    if (e.archetype === 'feinter') {
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fillStyle = fill;
      ctx.fill();
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(0, 0, r * 0.56, 0, Math.PI * 2);
      ctx.strokeStyle = flash ? '#f8fafc' : '#083344';
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(0, 0, Math.max(3.5, r * 0.24), 0, Math.PI * 2);
      ctx.fillStyle = e.feintFlash > 0.1 ? accent : '#ffffff';
      ctx.fill();
    } else if (e.archetype === 'zigzag') {
      // Razor diamond viper chassis
      ctx.save();
      ctx.rotate(e.angle);
      ctx.beginPath();
      ctx.moveTo(r * 1.35, 0);
      ctx.lineTo(0, -r * 0.78);
      ctx.lineTo(-r * 1.05, 0);
      ctx.lineTo(0, r * 0.78);
      ctx.closePath();
      ctx.fillStyle = fill;
      ctx.fill();
      ctx.stroke();

      ctx.strokeStyle = accent;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(-r * 0.5, -r * 0.28);
      ctx.lineTo(r * 0.55, 0);
      ctx.lineTo(-r * 0.5, r * 0.28);
      ctx.stroke();
      ctx.restore();
    } else if (e.archetype === 'blinker') {
      // 4-point phase star
      ctx.save();
      ctx.rotate(this.time * 2.2);
      ctx.beginPath();
      for (let k = 0; k < 8; k++) {
        const a = (k * Math.PI) / 4;
        const rad = k % 2 === 0 ? r * 1.15 : r * 0.52;
        const px = Math.cos(a) * rad;
        const py = Math.sin(a) * rad;
        if (k === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fillStyle = fill;
      ctx.fill();
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(0, 0, 4.5, 0, Math.PI * 2);
      ctx.fillStyle = '#ffffff';
      ctx.fill();
      ctx.restore();
    } else if (e.archetype === 'mortar') {
      // Heavy octagonal artillery turret
      ctx.beginPath();
      for (let k = 0; k < 8; k++) {
        const a = (k * Math.PI) / 4;
        const px = Math.cos(a) * r;
        const py = Math.sin(a) * r;
        if (k === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fillStyle = fill;
      ctx.fill();
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(0, 0, r * 0.48, 0, Math.PI * 2);
      ctx.fillStyle = '#431407';
      ctx.fill();
      ctx.strokeStyle = accent;
      ctx.lineWidth = 2.4;
      ctx.stroke();
    } else if (e.archetype === 'boss') {
      // Multi-layered Stage Boss dreadnought core
      ctx.save();
      ctx.rotate(this.time * (e.bossPhase === 2 ? 1.5 : 0.7));
      ctx.beginPath();
      for (let k = 0; k < 10; k++) {
        const a = (k * Math.PI) / 5;
        const rad = k % 2 === 0 ? r * 1.08 : r * 0.82;
        const px = Math.cos(a) * rad;
        const py = Math.sin(a) * rad;
        if (k === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fillStyle = fill;
      ctx.fill();
      ctx.stroke();
      ctx.restore();

      // Inner armored ring
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.58, 0, Math.PI * 2);
      ctx.fillStyle = '#18181b';
      ctx.fill();
      ctx.strokeStyle = accent;
      ctx.lineWidth = 3;
      ctx.stroke();

      // Tracking boss eye
      const eyeX = Math.cos(e.angle) * (r * 0.22);
      const eyeY = Math.sin(e.angle) * (r * 0.22);
      ctx.beginPath();
      ctx.arc(eyeX, eyeY, r * 0.22, 0, Math.PI * 2);
      ctx.fillStyle = e.bossPhase === 2 ? '#fde047' : '#ffffff';
      ctx.fill();
    } else if (e.archetype === 'swarmer') {
      ctx.save();
      ctx.rotate(e.angle);
      ctx.beginPath();
      ctx.moveTo(r * 1.15, 0);
      ctx.lineTo(-r * 0.85, -r * 0.82);
      ctx.lineTo(-r * 0.42, 0);
      ctx.lineTo(-r * 0.85, r * 0.82);
      ctx.closePath();
      ctx.fillStyle = fill;
      ctx.fill();
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(r * 0.2, 0, 3, 0, Math.PI * 2);
      ctx.fillStyle = '#fff1f2';
      ctx.fill();
      ctx.restore();
    } else if (e.archetype === 'sniper') {
      ctx.save();
      ctx.rotate(e.angle);
      ctx.beginPath();
      ctx.moveTo(r * 1.25, 0);
      ctx.lineTo(-r * 0.9, -r * 0.88);
      ctx.lineTo(-r * 0.9, r * 0.88);
      ctx.closePath();
      ctx.fillStyle = fill;
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = flash ? '#ffffff' : accent;
      ctx.fillRect(-r * 0.45, -3, r * 0.9, 6);
      ctx.restore();
    } else {
      ctx.save();
      ctx.rotate(e.angle);
      ctx.beginPath();
      for (let k = 0; k < 6; k++) {
        const a = (k * Math.PI) / 3;
        const px = Math.cos(a) * r;
        const py = Math.sin(a) * r;
        if (k === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fillStyle = fill;
      ctx.fill();
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(0, 0, r * 0.65, -0.8, 0.8);
      ctx.strokeStyle = flash ? '#ffffff' : accent;
      ctx.lineWidth = 3.5;
      ctx.stroke();
      ctx.restore();
    }
  }

  private drawPlayer(world: World, alpha: number): void {
    const p = world.player;
    if (p.hp <= 0) return;

    const px = lerp(p.prevX, p.x, alpha);
    const py = lerp(p.prevY, p.y, alpha);
    const ctx = this.ctx;

    ctx.save();
    ctx.translate(px, py);

    if (p.invulnTimer > 0 && Math.floor(p.invulnTimer * 18) % 2 === 0 && p.dashTimer <= 0) {
      ctx.globalAlpha = 0.55;
    }

    const stride = Math.sin(p.walkDistance * 0.14) * 0.04;
    ctx.rotate(p.aimAngle);
    ctx.scale(p.scaleX + stride, p.scaleY - stride);

    if (p.dashTimer > 0) {
      ctx.beginPath();
      ctx.arc(0, 0, p.radius + 7, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(34, 211, 238, 0.7)';
      ctx.lineWidth = 2.5;
      ctx.stroke();
    }

    const r = p.radius;

    // Active weapon barrel attachment silhouette
    if (p.activeWeapon === 'sniper') {
      ctx.fillStyle = '#fbbf24';
      ctx.fillRect(r * 0.6, -2.6, r * 0.95, 5.2);
    } else if (p.activeWeapon === 'rocket') {
      ctx.fillStyle = '#fb7185';
      ctx.fillRect(r * 0.3, -6, r * 0.75, 12);
    }

    ctx.beginPath();
    ctx.moveTo(r * 1.25, 0);
    ctx.lineTo(-r * 0.85, -r * 0.92);
    ctx.lineTo(-r * 0.45, 0);
    ctx.lineTo(-r * 0.85, r * 0.92);
    ctx.closePath();

    ctx.fillStyle =
      p.hitFlashTimer > 0
        ? '#f43f5e'
        : p.freezeTimer > 0
          ? '#bae6fd'
          : p.poisonTimer > 0
            ? '#d9f99d'
            : '#e2e8f0';
    ctx.fill();
    ctx.strokeStyle = '#070b13';
    ctx.lineWidth = 2.5;
    ctx.stroke();

    const coreColor = p.trackingActive
      ? '#10b981'
      : p.activeWeapon === 'sniper'
        ? '#fbbf24'
        : p.activeWeapon === 'rocket'
          ? '#fb7185'
          : '#22d3ee';
    ctx.beginPath();
    ctx.arc(r * 0.18, 0, 5.2, 0, Math.PI * 2);
    ctx.fillStyle = coreColor;
    ctx.fill();

    ctx.restore();
  }

  private drawProjectiles(world: World, alpha: number): void {
    const ctx = this.ctx;
    world.projectiles.forEachActive((proj) => {
      const px = lerp(proj.prevX, proj.x, alpha);
      const py = lerp(proj.prevY, proj.y, alpha);

      if (proj.kind === 'rocket') {
        const ang = Math.atan2(proj.vy, proj.vx);
        ctx.save();
        ctx.translate(px, py);
        ctx.rotate(ang);
        // Flame tail
        ctx.fillStyle = '#fde047';
        ctx.beginPath();
        ctx.moveTo(-14, 0);
        ctx.lineTo(-6, -4.5);
        ctx.lineTo(-6, 4.5);
        ctx.closePath();
        ctx.fill();
        // Rocket body
        ctx.fillStyle = '#fb7185';
        ctx.strokeStyle = '#070b13';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(11, 0);
        ctx.lineTo(-7, -5.5);
        ctx.lineTo(-7, 5.5);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
        return;
      }

      ctx.strokeStyle = proj.color;
      ctx.lineWidth = proj.radius * 1.35;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(proj.prevX, proj.prevY);
      ctx.lineTo(px, py);
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(px, py, proj.radius * 0.65, 0, Math.PI * 2);
      ctx.fillStyle = '#ffffff';
      ctx.fill();
    });
  }

  private drawParticles(world: World): void {
    const ctx = this.ctx;
    world.particles.forEachActive((pt) => {
      const a = Math.max(0, Math.min(1, pt.life / pt.maxLife));
      ctx.globalAlpha = a;
      ctx.fillStyle = pt.color;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.size * (0.4 + 0.6 * a), 0, Math.PI * 2);
      ctx.fill();
    });
    ctx.globalAlpha = 1;
  }

  private drawFloatingTexts(world: World): void {
    const ctx = this.ctx;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    world.floatingTexts.forEachActive((ft) => {
      const a = Math.max(0, Math.min(1, ft.life / ft.maxLife));
      ctx.globalAlpha = a;
      const size = Math.round(13 * ft.scale);
      ctx.font = `700 ${size}px "JetBrains Mono", ui-monospace, monospace`;
      ctx.lineWidth = 3.5;
      ctx.strokeStyle = 'rgba(7, 11, 19, 0.9)';
      ctx.strokeText(ft.text, ft.x, ft.y);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, ft.x, ft.y);
    });
    ctx.globalAlpha = 1;
  }

  private drawCrosshair(world: World, pointer: PointerState): void {
    const ctx = this.ctx;
    const x = pointer.screenX;
    const y = pointer.screenY;
    const weapon = world.player.activeWeapon;
    const locked = world.player.trackingLockedEnemyId !== null;
    const tracking = world.player.trackingActive;
    const gap = weapon === 'sniper' ? 3 : weapon === 'rocket' ? 9 : tracking ? 5 : 6;
    const len = weapon === 'sniper' ? 13 : locked ? 10 : 8;

    ctx.save();
    if (tracking) {
      ctx.beginPath();
      ctx.arc(x, y, locked ? 14 : 11, 0, Math.PI * 2);
      ctx.strokeStyle = locked ? 'rgba(16, 185, 129, 0.85)' : 'rgba(34, 211, 238, 0.6)';
      ctx.lineWidth = 2;
      ctx.stroke();
    } else if (weapon === 'sniper') {
      ctx.beginPath();
      ctx.arc(x, y, 16, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(251, 191, 36, 0.78)';
      ctx.lineWidth = 1.6;
      ctx.stroke();
    } else if (weapon === 'rocket') {
      ctx.beginPath();
      ctx.arc(x, y, 14, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(251, 113, 133, 0.78)';
      ctx.lineWidth = 1.8;
      ctx.setLineDash([4, 4]);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    ctx.strokeStyle = locked
      ? '#10b981'
      : weapon === 'sniper'
        ? '#fbbf24'
        : weapon === 'rocket'
          ? '#fb7185'
          : '#f8fafc';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x - gap - len, y);
    ctx.lineTo(x - gap, y);
    ctx.moveTo(x + gap, y);
    ctx.lineTo(x + gap + len, y);
    ctx.moveTo(x, y - gap - len);
    ctx.lineTo(x, y - gap);
    ctx.moveTo(x, y + gap);
    ctx.lineTo(x, y + gap + len);
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(x, y, 2, 0, Math.PI * 2);
    ctx.fillStyle = locked ? '#10b981' : weapon === 'sniper' ? '#fde047' : '#f43f5e';
    ctx.fill();
    ctx.restore();
  }
}
