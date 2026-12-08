import type { Graphics } from 'pixi.js';
import type { AestheticThemeConfig } from '../../core/config';
import type { GamePhase } from '../../core/types';
import type { World } from '../../core/World';
import { getWorldTacticalProps } from '../../core/world/tacticalRoomProps';
import type { PointerState } from '../../engine/InputManager';
import { lerp } from '../layers/drawUtils';
import {
  parseColorHex,
  PIXI_BONE_HEX,
  PIXI_CRIMSON_HEX,
  PIXI_GOLD_HEX,
  PIXI_INK_HEX,
  PIXI_PARRY_HEX,
} from './pixiColorAndTextureUtils';

/**
 * Draws emissive combat elements ABOVE the 2D multiply darkness layer so projectiles,
 * 2-HP heavy telegraphs, and strict 0.16s parry arcs stay razor-sharp at <100ms contrast.
 */
export function drawPixiEmissiveCombatLayer(
  g: Graphics,
  world: World,
  alpha: number,
  maxParticles: number,
): void {
  g.clear();

  // 1. Tactical prop telegraphs (collapsible pillars, relays, conduit switches)
  const props = getWorldTacticalProps(world);
  for (let i = 0; i < props.length; i++) {
    const prop = props[i];
    if (prop.state !== 'telegraph') continue;
    const progress = 1 - Math.max(0, prop.telegraphTimer / Math.max(0.05, prop.maxTelegraphTimer));
    if (prop.kind === 'collapsible_pillar') {
      const cos = Math.cos(prop.dirAngle);
      const sin = Math.sin(prop.dirAngle);
      const nx = -sin * 34;
      const ny = cos * 34;
      const len = 148;
      g.poly([
        prop.x + nx, prop.y + ny,
        prop.x + cos * len + nx, prop.y + sin * len + ny,
        prop.x + cos * len - nx, prop.y + sin * len - ny,
        prop.x - nx, prop.y - ny,
      ])
        .fill({ color: PIXI_CRIMSON_HEX, alpha: 0.24 + progress * 0.2 })
        .stroke({ color: PIXI_GOLD_HEX, width: 2.2, alpha: 0.9 });
    } else {
      g.circle(prop.x, prop.y, prop.radius + 32 * progress)
        .stroke({ color: prop.kind === 'conduit_switch' ? 0x38bdf8 : PIXI_GOLD_HEX, width: 2.6, alpha: 0.88 });
    }
  }

  // 2. Mortar telegraphs (2-HP heavy crimson-gold double rings ABOVE darkness)
  for (let i = 0; i < world.mortarTelegraphs.length; i++) {
    const m = world.mortarTelegraphs[i];
    const progress = 1 - Math.max(0, m.timer / Math.max(0.01, m.maxTimer));
    const heavy = Boolean(m.isHeavyTelegraph || m.damage >= 2);
    const col = heavy ? PIXI_CRIMSON_HEX : parseColorHex(m.color, PIXI_CRIMSON_HEX);
    g.circle(m.x, m.y, m.radius)
      .fill({ color: col, alpha: 0.14 + progress * 0.18 })
      .stroke({ color: PIXI_INK_HEX, width: heavy ? 6 : 4.2, alpha: 0.92 })
      .circle(m.x, m.y, m.radius)
      .stroke({ color: col, width: heavy ? 3.4 : 2.2, alpha: 0.96 });
    if (heavy) {
      g.circle(m.x, m.y, m.radius + 4).stroke({ color: PIXI_GOLD_HEX, width: 2.2, alpha: 0.95 });
    }
    g.circle(m.x, m.y, Math.max(6, m.radius * progress)).stroke({ color: PIXI_BONE_HEX, width: 1.8, alpha: 0.85 });
  }

  // 3. Boss beam telegraphs (2-HP heavy crimson-gold corridors ABOVE darkness)
  for (let i = 0; i < world.bossBeams.length; i++) {
    const b = world.bossBeams[i];
    const progress = 1 - Math.max(0, b.timer / Math.max(0.01, b.maxTimer));
    const heavy = Boolean(b.isHeavyTelegraph || b.damage >= 2);
    const col = heavy ? PIXI_CRIMSON_HEX : parseColorHex(b.color, PIXI_CRIMSON_HEX);
    g.moveTo(b.x1, b.y1).lineTo(b.x2, b.y2)
      .stroke({ color: col, width: heavy ? b.width + 4 : b.width, alpha: (heavy ? 0.28 : 0.18) + progress * 0.36 })
      .moveTo(b.x1, b.y1).lineTo(b.x2, b.y2)
      .stroke({ color: heavy ? PIXI_GOLD_HEX : 0xffffff, width: (heavy ? 2.8 : 1.8) + progress * 4, alpha: 0.55 + progress * 0.45 });
  }

  // 4. Enemy windups & 2-HP heavy telegraphs ABOVE darkness
  for (let i = 0; i < world.enemies.length; i++) {
    const e = world.enemies[i];
    if (e.dying || e.attackState !== 'windup') continue;
    const progress = 1 - Math.max(0, e.attackTimer / Math.max(0.01, e.telegraphDuration));
    const heavy = Boolean(e.isHeavyTelegraph);
    const ex = lerp(e.prevX, e.x, alpha);
    const ey = lerp(e.prevY, e.y, alpha);
    const len = e.archetype === 'sniper' ? 620 : e.archetype === 'lancer' ? 320 : 220;
    const tx = ex + Math.cos(e.telegraphAngle) * len;
    const ty = ey + Math.sin(e.telegraphAngle) * len;
    g.moveTo(ex, ey).lineTo(tx, ty)
      .stroke({ color: heavy ? PIXI_CRIMSON_HEX : 0xf97316, width: (heavy ? 4.2 : 2.2) + progress * 2.2, alpha: 0.65 + progress * 0.35 });
    if (heavy) {
      g.moveTo(ex, ey).lineTo(tx, ty)
        .stroke({ color: PIXI_GOLD_HEX, width: 1.8 + progress * 1.4, alpha: 0.95 })
        .circle(ex, ey, e.radius + 14 + progress * 8)
        .stroke({ color: PIXI_GOLD_HEX, width: 2, alpha: 0.85 });
    }
  }

  // 5. Strict 0.16 s Parry Arcs + tracking beam + slashes + beam flashes + shockwaves + muzzle flashes
  for (let i = 0; i < world.players.length; i++) {
    const p = world.players[i];
    if (p.hp <= 0) continue;
    const px = lerp(p.prevX, p.x, alpha);
    const py = lerp(p.prevY, p.y, alpha);
    const parryWin = p.parryWindowTimer ?? 0;
    const parryCd = p.parryCooldown ?? 0;
    if (parryWin > 0) {
      const arcR = p.radius + 12;
      g.arc(px, py, arcR, p.aimAngle - 0.98, p.aimAngle + 0.98)
        .stroke({ color: PIXI_PARRY_HEX, width: 4.5, alpha: 0.98 })
        .arc(px, py, arcR - 3, p.aimAngle - 0.82, p.aimAngle + 0.82)
        .stroke({ color: 0xffffff, width: 2.2, alpha: 0.95 });
    } else if (parryCd > 0) {
      const ratio = Math.max(0, Math.min(1, 1 - parryCd / 0.78));
      g.arc(px + p.radius + 12, py - p.radius + 4, 5.5, -Math.PI * 0.5, -Math.PI * 0.5 + Math.PI * 2 * ratio)
        .stroke({ color: PIXI_CRIMSON_HEX, width: 2.2, alpha: 0.8 });
    } else if (world.livingEnemyCount() > 0) {
      const dx = px + p.radius + 12;
      const dy = py - p.radius + 4;
      g.poly([dx, dy - 5, dx + 4, dy, dx, dy + 5, dx - 4, dy])
        .fill({ color: 0xfde047 }).stroke({ color: PIXI_INK_HEX, width: 1.3 });
    }
    if (p.trackingActive) {
      g.moveTo(px, py).lineTo(p.trackingBeamEndX, p.trackingBeamEndY)
        .stroke({ color: p.trackingLockedEnemyId !== null ? 0xb8cc2e : PIXI_BONE_HEX, width: 3, alpha: 0.92 });
    }
  }

  for (let i = 0; i < world.slashes.length; i++) {
    const s = world.slashes[i];
    const ratio = Math.max(0, s.life / Math.max(0.01, s.maxLife));
    const half = s.arc * 0.5;
    g.arc(s.x, s.y, s.radius * 0.94, s.angle - half, s.angle + half)
      .stroke({ color: PIXI_BONE_HEX, width: 5 * ratio + 2, alpha: Math.min(1, ratio * 1.35) })
      .arc(s.x, s.y, s.radius * 0.78, s.angle - half + 0.1, s.angle + half - 0.1)
      .stroke({ color: PIXI_CRIMSON_HEX, width: 3 * ratio + 1.2, alpha: ratio * 0.9 });
  }

  for (let i = 0; i < world.beamFlashes.length; i++) {
    const b = world.beamFlashes[i];
    const ratio = Math.max(0, b.life / Math.max(0.01, b.maxLife));
    g.moveTo(b.x1, b.y1).lineTo(b.x2, b.y2)
      .stroke({ color: parseColorHex(b.color, PIXI_BONE_HEX), width: b.width * 1.5 * ratio + 2, alpha: ratio })
      .moveTo(b.x1, b.y1).lineTo(b.x2, b.y2)
      .stroke({ color: PIXI_BONE_HEX, width: Math.max(1.5, b.width * 0.65 * ratio), alpha: ratio });
  }

  for (let i = 0; i < world.shockwaves.length; i++) {
    const sw = world.shockwaves[i];
    const ratio = Math.max(0, sw.life / Math.max(0.01, sw.maxLife));
    g.circle(sw.x, sw.y, Math.max(6, sw.maxRadius * (1 - ratio)))
      .stroke({ color: parseColorHex(sw.color, PIXI_BONE_HEX), width: 3.5 * ratio + 1, alpha: ratio * 0.85 });
  }

  for (let i = 0; i < world.muzzleFlashes.length; i++) {
    const mf = world.muzzleFlashes[i];
    const ratio = Math.max(0, mf.life / Math.max(0.01, mf.maxLife));
    g.circle(mf.x, mf.y, mf.radius * (0.7 + ratio * 0.6))
      .fill({ color: parseColorHex(mf.color, PIXI_GOLD_HEX), alpha: ratio * 0.9 });
  }

  // 6. Emissive Projectiles ABOVE darkness (<100ms danger contrast)
  world.projectiles.forEachActive((proj) => {
    const px = lerp(proj.prevX, proj.x, alpha);
    const py = lerp(proj.prevY, proj.y, alpha);
    const ang = Math.atan2(proj.vy, proj.vx);
    const cos = Math.cos(ang);
    const sin = Math.sin(ang);
    const r = proj.radius + (proj.owner === 'enemy' ? 1.6 : 0.8);
    const col = parseColorHex(proj.relicTint ?? proj.color, proj.owner === 'enemy' ? PIXI_CRIMSON_HEX : PIXI_BONE_HEX);
    const speed = Math.hypot(proj.vx, proj.vy);
    if (speed > 40) {
      const trailLen = Math.min(28, speed * 0.036);
      g.moveTo(px - cos * trailLen, py - sin * trailLen)
        .lineTo(px, py)
        .stroke({ color: col, width: Math.max(2, r * 0.75), alpha: 0.45 });
    }

    if (proj.owner === 'enemy') {
      const heavy = Boolean(proj.isHeavyTelegraph || proj.damageAmount >= 2);
      if (heavy) g.circle(px, py, r * 1.5).stroke({ color: PIXI_GOLD_HEX, width: 2.2, alpha: 0.96 });
      g.poly([
        px + cos * r * 1.28, py + sin * r * 1.28,
        px - sin * r * 0.94, py + cos * r * 0.94,
        px - cos * r * 1.12, py - sin * r * 1.12,
        px + sin * r * 0.94, py - cos * r * 0.94,
      ])
        .fill({ color: heavy ? PIXI_CRIMSON_HEX : col }).stroke({ color: PIXI_INK_HEX, width: 2.4 })
        .circle(px, py, Math.max(2.2, r * 0.44)).fill({ color: PIXI_BONE_HEX });
    } else {
      g.poly([
        px + cos * r * 1.5, py + sin * r * 1.5,
        px - sin * r * 0.75, py + cos * r * 0.75,
        px - cos * r * 1.1, py - sin * r * 1.1,
        px + sin * r * 0.75, py - cos * r * 0.75,
      ])
        .fill({ color: col }).stroke({ color: PIXI_INK_HEX, width: 2.2 })
        .circle(px, py, Math.max(1.8, r * 0.38)).fill({ color: PIXI_BONE_HEX });
    }
  });

  // 7. Budgeted impact particles (capped on mobile for 60 FPS)
  let pDrawn = 0;
  world.particles.forEachActive((pt) => {
    if (pDrawn >= maxParticles) return;
    pDrawn += 1;
    const ratio = Math.max(0, pt.life / Math.max(0.01, pt.maxLife));
    g.rect(pt.x - pt.size * 0.5, pt.y - pt.size * 0.5, pt.size, pt.size)
      .fill({ color: parseColorHex(pt.color, PIXI_BONE_HEX), alpha: ratio });
  });
}

/** Draws viewport-space corner registration ticks, low-HP tension border, and tactical crosshair. */
export function drawPixiScreenOverlay(
  g: Graphics,
  world: World,
  pointer: PointerState,
  theme: AestheticThemeConfig,
  phase: GamePhase,
  vw: number,
  vh: number,
): void {
  g.clear();
  const m = 10;
  const t = 14;
  g.moveTo(m, m + t).lineTo(m, m).lineTo(m + t, m)
    .moveTo(vw - m - t, m).lineTo(vw - m, m).lineTo(vw - m, m + t)
    .moveTo(m, vh - m - t).lineTo(m, vh - m).lineTo(m + t, vh - m)
    .moveTo(vw - m - t, vh - m).lineTo(vw - m, vh - m).lineTo(vw - m, vh - m - t)
    .stroke({ color: 0xe5dfd2, width: 1, alpha: 0.16 });

  if (world.player.hp > 0 && world.player.hp <= 2 && phase === 'playing') {
    g.rect(2, 2, vw - 4, vh - 4).stroke({ color: PIXI_CRIMSON_HEX, width: 6, alpha: 0.28 });
  }

  if ((phase === 'playing' || phase === 'hub') && pointer.inside) {
    const rx = pointer.screenX;
    const ry = pointer.screenY;
    const col = parseColorHex(theme.trimStroke, PIXI_BONE_HEX);
    g.circle(rx, ry, 7).stroke({ color: PIXI_INK_HEX, width: 3 })
      .circle(rx, ry, 7).stroke({ color: col, width: 1.6 })
      .moveTo(rx - 12, ry).lineTo(rx - 4, ry)
      .moveTo(rx + 4, ry).lineTo(rx + 12, ry)
      .moveTo(rx, ry - 12).lineTo(rx, ry - 4)
      .moveTo(rx, ry + 4).lineTo(rx, ry + 12)
      .stroke({ color: col, width: 1.6 });
  }
}
