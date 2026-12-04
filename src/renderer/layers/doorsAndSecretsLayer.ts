/**
 * Canvas 2D layer for:
 * 1. Multi-Door Route Exits (2-3 physical doors on distinct walls with reward sigils, 0-3 skulls,
 *    Biome Fork portals after Boss #2/#4, compact proximity tooltip, and co-op vote tally).
 * 2. Isaac-style Secret Wall (subtle masonry ink crack + drifting mineral dust; blasted vault alcove when opened).
 * 3. Narrative Event Shrine (`?` monolith in event/sanctuary rooms with `[E]` prompt aura).
 */
import type { AestheticThemeConfig, BiomePalette } from '../../core/config';
import type { World } from '../../core/World';
import { findNearRouteDoor, type PhysicalRouteDoor } from '../../core/world/runDoors';
import { NARRATIVE_EVENT_MAP } from '../../data/narrativeEvents';
import { drawExitGate } from './arenaWallsLayer';
import { INK } from './drawUtils';
import { drawRitualSigil } from './sigilArt';
import { getComicHatchPattern } from './surfaceCache';

function traceChamfer(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, c: number): void {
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
}

function drawSingleRouteDoor(
  ctx: CanvasRenderingContext2D,
  door: PhysicalRouteDoor,
  unlocked: boolean,
  isNear: boolean,
  voteCount: number,
  pulseClock: number,
  hatchPattern: CanvasPattern | null,
): void {
  const pulse = 0.65 + 0.35 * Math.sin(pulseClock * 5.0);
  const isHoriz = door.direction === 'north' || door.direction === 'south';
  const cx = door.x + door.width * 0.5;
  const cy = door.y + door.height * 0.5;
  const color = door.accentColor;

  ctx.save();
  // Heavy beveled bulkhead frame
  ctx.fillStyle = isNear && unlocked ? '#242733' : '#181a20';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 3.2;
  traceChamfer(ctx, door.x - 6, door.y - 6, door.width + 12, door.height + 12, 7);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = unlocked ? color : '#0b0c10';
  ctx.globalAlpha = unlocked ? (isNear ? 0.42 : 0.22 + pulse * 0.2) : 0.96;
  ctx.fillRect(door.x + 3, door.y + 3, door.width - 6, door.height - 6);
  ctx.globalAlpha = 1;

  if (!unlocked) {
    if (hatchPattern) {
      ctx.fillStyle = hatchPattern;
      ctx.fillRect(door.x + 4, door.y + 4, door.width - 8, door.height - 8);
    }
    ctx.strokeStyle = '#5f6573';
    ctx.lineWidth = 3.6;
    for (let b = 1; b <= 4; b++) {
      ctx.beginPath();
      if (isHoriz) {
        const bx = door.x + (door.width / 5) * b;
        ctx.moveTo(bx, door.y + 5);
        ctx.lineTo(bx, door.y + door.height - 5);
      } else {
        const by = door.y + (door.height / 5) * b;
        ctx.moveTo(door.x + 5, by);
        ctx.lineTo(door.x + door.width - 5, by);
      }
      ctx.stroke();
    }
    ctx.strokeStyle = '#7f1d1d';
    ctx.lineWidth = 1.8;
    ctx.strokeRect(door.x + 4, door.y + 4, door.width - 8, door.height - 8);
  } else {
    ctx.strokeStyle = isNear ? '#fef08a' : color;
    ctx.lineWidth = isNear ? 3.2 : 2.4;
    ctx.strokeRect(door.x + 3, door.y + 3, door.width - 6, door.height - 6);
  }

  // Reward Sigil Medallion projecting slightly into the room threshold
  let mx = cx;
  let my = cy;
  if (door.direction === 'north') my = door.y + door.height + 24;
  else if (door.direction === 'south') my = door.y - 24;
  else if (door.direction === 'east') mx = door.x - 24;
  else mx = door.x + door.width + 24;

  const isBiomePortal = door.biomeForkIndex !== undefined;
  if (unlocked && isBiomePortal) {
    ctx.save();
    ctx.globalAlpha = 0.6 + pulse * 0.35;
    drawRitualSigil(ctx, mx, my, 32, pulseClock * 1.1, color, 2.2);
    ctx.restore();
  }

  // Medallion plate
  ctx.fillStyle = unlocked ? '#0c0d12' : 'rgba(12, 13, 18, 0.72)';
  ctx.strokeStyle = unlocked ? color : '#4a4e59';
  ctx.lineWidth = isNear && unlocked ? 2.6 : 1.8;
  ctx.beginPath();
  ctx.arc(mx, my, isBiomePortal ? 18 : 15, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Visible reward glyph
  ctx.font = `bold ${isBiomePortal ? 17 : 15}px monospace`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = unlocked ? color : '#8d887d';
  ctx.fillText(door.glyph, mx, my + 0.5);

  // Risk skull pips (0-3) cleanly rendered beneath the medallion
  if (door.riskSkulls > 0) {
    const skulls = '☠'.repeat(door.riskSkulls);
    ctx.font = 'bold 10px monospace';
    ctx.fillStyle = door.riskSkulls >= 3 ? '#f43f5e' : '#eab308';
    ctx.fillText(skulls, mx, my + (isBiomePortal ? 26 : 22));
  }

  // Co-op vote badge on door when players are voting
  if (voteCount > 0) {
    ctx.fillStyle = '#060609';
    ctx.strokeStyle = '#fde047';
    ctx.lineWidth = 1.6;
    ctx.fillRect(mx - 18, my - 30, 36, 15);
    ctx.strokeRect(mx - 18, my - 30, 36, 15);
    ctx.fillStyle = '#fde047';
    ctx.font = 'bold 10px monospace';
    ctx.fillText(`★ ${voteCount}`, mx, my - 22);
  }

  ctx.restore();
}

function drawDoorTooltip(
  ctx: CanvasRenderingContext2D,
  door: PhysicalRouteDoor,
  world: World,
): void {
  const cx = door.x + door.width * 0.5;
  const cy = door.y + door.height * 0.5;
  let tx = cx;
  let ty = cy;
  if (door.direction === 'north') ty = door.y + door.height + 64;
  else if (door.direction === 'south') ty = door.y - 68;
  else if (door.direction === 'east') tx = door.x - 118;
  else tx = door.x + door.width + 118;

  const boxW = 204;
  const boxH = world.doorVote?.active ? 54 : 42;
  tx = Math.max(boxW * 0.5 + 56, Math.min(world.room.width - boxW * 0.5 - 56, tx));
  ty = Math.max(boxH * 0.5 + 56, Math.min(world.room.height - boxH * 0.5 - 56, ty));

  ctx.save();
  ctx.fillStyle = 'rgba(8, 9, 13, 0.92)';
  ctx.strokeStyle = door.accentColor;
  ctx.lineWidth = 2;
  traceChamfer(ctx, tx - boxW * 0.5, ty - boxH * 0.5, boxW, boxH, 6);
  ctx.fill();
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 11px monospace';
  ctx.fillStyle = '#e5dfd2';
  ctx.fillText(`${door.glyph} ${door.label}`, tx, ty - (world.doorVote?.active ? 13 : 8));

  ctx.font = '10px monospace';
  ctx.fillStyle = door.accentColor;
  ctx.fillText(door.sublabel, tx, ty + (world.doorVote?.active ? 2 : 8));

  if (world.doorVote?.active) {
    ctx.fillStyle = '#fde047';
    ctx.font = 'bold 10px monospace';
    ctx.fillText(`VOTACIÓN CO-OP · ${world.doorVote.timeLeftSec.toFixed(1)}s`, tx, ty + 16);
  }
  ctx.restore();
}

export function drawRouteDoorsAndTooltips(
  ctx: CanvasRenderingContext2D,
  world: World,
  palette: BiomePalette,
  theme: AestheticThemeConfig,
  pulseClock: number,
): void {
  const doors = world.room.routeDoors;
  if (!doors || doors.length === 0 || world.room.isBonusRoom) {
    drawExitGate(ctx, world, palette, theme, pulseClock);
    return;
  }

  const unlocked = world.room.exitGate.unlocked;
  const localPlayer = world.getLocalPlayer();
  const nearDoor = unlocked ? findNearRouteDoor(localPlayer, doors, 155) : null;
  const hatch = getComicHatchPattern(ctx, '#060609', 6, 1.5);

  const voteCounts: Record<string, number> = {};
  if (world.doorVote?.active) {
    for (const votedId of Object.values(world.doorVote.votesBySlot)) {
      voteCounts[votedId] = (voteCounts[votedId] ?? 0) + 1;
    }
  }

  for (let i = 0; i < doors.length; i++) {
    const d = doors[i];
    drawSingleRouteDoor(ctx, d, unlocked, nearDoor?.id === d.id, voteCounts[d.id] ?? 0, pulseClock, hatch);
  }

  if (nearDoor && unlocked) {
    drawDoorTooltip(ctx, nearDoor, world);
  }
}

export function drawSecretWallAndDust(
  ctx: CanvasRenderingContext2D,
  world: World,
  pulseClock: number,
): void {
  const sw = world.room.secretWall;
  if (!sw) return;

  ctx.save();
  const cx = sw.x + sw.w * 0.5;
  const cy = sw.y + sw.h * 0.5;

  if (!sw.opened) {
    // Subtle dark masonry seam + ink fracture line (Isaac-style visual clue)
    ctx.fillStyle = 'rgba(6, 6, 9, 0.34)';
    ctx.fillRect(sw.x, sw.y, sw.w, sw.h);

    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(cx - 14, cy - 11);
    ctx.lineTo(cx - 3, cy - 2);
    ctx.lineTo(cx + 11, cy - 8);
    ctx.moveTo(cx - 3, cy - 2);
    ctx.lineTo(cx + 5, cy + 12);
    ctx.moveTo(cx - 3, cy - 2);
    ctx.lineTo(cx - 12, cy + 8);
    ctx.stroke();

    // Faint warm mineral dust glint along the fissure
    ctx.strokeStyle = `rgba(201, 151, 62, ${(0.25 + 0.2 * Math.sin(pulseClock * 2.4)).toFixed(2)})`;
    ctx.lineWidth = 1.2;
    ctx.stroke();

    // Deterministic occasional mineral dust motes drifting off the cracked wall
    for (let i = 0; i < 3; i++) {
      const phase = (pulseClock * 0.65 + i * 0.33) % 1;
      const driftX = (i - 1) * 14 + Math.sin(pulseClock * 2 + i * 2) * 3;
      const driftY = phase * 22;
      const alpha = (1 - phase) * 0.45;
      ctx.fillStyle = `rgba(218, 213, 199, ${alpha.toFixed(2)})`;
      ctx.fillRect(cx + driftX, cy - 6 + driftY, 2.2, 2.2);
    }
  } else {
    // Breached secret chamber alcove + golden vault trim
    ctx.fillStyle = '#07060a';
    ctx.fillRect(sw.x + 2, sw.y + 2, sw.w - 4, sw.h - 4);
    ctx.strokeStyle = '#c9973e';
    ctx.lineWidth = 2.6;
    ctx.strokeRect(sw.x + 2, sw.y + 2, sw.w - 4, sw.h - 4);
    ctx.strokeStyle = '#fde047';
    ctx.lineWidth = 1.4;
    ctx.strokeRect(sw.x + 8, sw.y + 8, sw.w - 16, sw.h - 16);
  }
  ctx.restore();
}

export function drawNarrativeShrine(
  ctx: CanvasRenderingContext2D,
  world: World,
  pulseClock: number,
): void {
  const lm = world.room.narrativeLandmark;
  if (!lm) return;

  const ev = NARRATIVE_EVENT_MAP[lm.eventId];
  const color = lm.used ? '#5a5f6b' : ev.accentColor;
  const pulse = 0.6 + 0.4 * Math.sin(pulseClock * 4.2);

  ctx.save();
  ctx.translate(lm.x, lm.y);

  // Rotating occult floor seal
  if (!lm.used) {
    ctx.globalAlpha = 0.35 + pulse * 0.35;
    drawRitualSigil(ctx, 0, 0, lm.radius + 14, pulseClock * 0.7, color, 1.8);
    ctx.globalAlpha = 1;
  }

  // Monolith octagon body
  ctx.fillStyle = '#11131a';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 3;
  traceChamfer(ctx, -20, -24, 40, 48, 8);
  ctx.fill();
  ctx.stroke();

  ctx.strokeStyle = color;
  ctx.lineWidth = 2;
  traceChamfer(ctx, -15, -19, 30, 38, 6);
  ctx.stroke();

  // Event glyph / `?` badge
  ctx.font = 'bold 18px monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = color;
  ctx.fillText(lm.used ? '✓' : '?', 0, 1);

  if (!lm.used && world.livingEnemyCount() === 0) {
    const p = world.getLocalPlayer();
    const near = Math.hypot(p.x - lm.x, p.y - lm.y) <= lm.radius + p.radius + 64;
    ctx.font = 'bold 10px monospace';
    ctx.fillStyle = near ? '#fde047' : '#e5dfd2';
    ctx.fillText(near ? `[E] ${ev.title.toUpperCase()}` : 'EVENTO [?]', 0, -34);
  }
  ctx.restore();
}
