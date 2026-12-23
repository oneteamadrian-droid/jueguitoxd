/**
 * Canvas 2D layer for:
 * 1. Multi-Door Route Exits (2-3 physical doors on distinct walls with reward sigils, 0-3 skulls,
 *    Biome Fork portals after Boss #2/#4, compact proximity tooltip, and co-op vote tally).
 * 2. Isaac-style Secret Wall (subtle masonry ink crack + drifting mineral dust; blasted vault alcove when opened).
 * 3. Narrative Event Shrine (`?` monolith in event/sanctuary rooms with `[E]` prompt aura).
 */
import type { AestheticThemeConfig, BiomePalette } from '../../core/config';
import type { BiomeId } from '../../core/types';
import type { World } from '../../core/World';
import { findNearRouteDoor, type PhysicalRouteDoor } from '../../core/world/runDoors';
import { NARRATIVE_EVENT_MAP } from '../../data/narrativeEvents';
import { drawMonumentalRouteDoorFrame25D } from '../depth/allBiomesMonumental25D';
import { drawExitGate } from './arenaWallsLayer';
import { INK } from './drawUtils';
import { drawRitualSigil } from './sigilArt';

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
  biomeId: BiomeId,
  unlocked: boolean,
  isNear: boolean,
  voteCount: number,
  pulseClock: number,
): void {
  const pulse = 0.65 + 0.35 * Math.sin(pulseClock * 5.0);
  const cx = door.x + door.width * 0.5;
  const cy = door.y + door.height * 0.5;
  const color = door.accentColor;

  ctx.save();
  // Monumental 2.5D sculpted archway (stepped stanchions, lintel, portcullis & emissive status bars)
  drawMonumentalRouteDoorFrame25D(ctx, door, biomeId, unlocked, isNear, pulseClock);

  // Reward Sigil Medallion projecting slightly into the room threshold
  let mx = cx;
  let my = cy;
  if (door.direction === 'north') my = door.y + door.height + 24;
  else if (door.direction === 'south') my = door.y - 24;
  else if (door.direction === 'east') mx = door.x - 24;
  else mx = door.x + door.width + 24;

  const isBiomePortal = door.biomeForkIndex !== undefined;
  const hasMutator = Boolean(door.mutatorId && door.mutatorId !== 'none');
  const mutColor = door.mutatorColor ?? '#f97316';

  if (unlocked && isBiomePortal) {
    ctx.save();
    ctx.globalAlpha = 0.6 + pulse * 0.35;
    drawRitualSigil(ctx, mx, my, 32, pulseClock * 1.1, color, 2.2);
    ctx.restore();
  }

  // Mutator warning tint halo around medallion before entry
  if (hasMutator) {
    ctx.save();
    ctx.globalAlpha = unlocked ? 0.28 + pulse * 0.32 : 0.22;
    ctx.fillStyle = mutColor;
    ctx.beginPath();
    ctx.arc(mx, my, 21, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = unlocked ? 0.85 : 0.55;
    ctx.strokeStyle = mutColor;
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.arc(mx, my, 19.5, 0, Math.PI * 2);
    ctx.stroke();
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

  // Always-visible promised reward label pill on combat doors (clear in hybrid mode)
  const pillText = door.label.toUpperCase();
  ctx.font = 'bold 9px monospace';
  const measuredPillW =
    typeof ctx.measureText === 'function' ? Math.ceil(ctx.measureText(pillText).width) : pillText.length * 6;
  const pillW = Math.max(54, Math.min(118, measuredPillW + 12));
  const pillH = 14;
  let px = mx;
  let py = my + (isBiomePortal ? 27 : 23);
  if (door.direction === 'south') py = my - 24;
  else if (door.direction === 'east') {
    px = mx - pillW * 0.5 - 16;
    py = my;
  } else if (door.direction === 'west') {
    px = mx + pillW * 0.5 + 16;
    py = my;
  }
  ctx.fillStyle = unlocked ? 'rgba(9, 10, 15, 0.88)' : 'rgba(9, 10, 15, 0.68)';
  ctx.strokeStyle = unlocked ? color : '#4a4e59';
  ctx.lineWidth = 1.25;
  traceChamfer(ctx, px - pillW * 0.5, py - pillH * 0.5, pillW, pillH, 3);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = unlocked ? '#f3efe6' : '#94a3b8';
  ctx.fillText(pillText, px, py + 0.5);

  // Mutator warning badge (risk/reward indicator before entry)
  if (hasMutator) {
    const bonusTag =
      door.promisedReward === 'relic' || door.promisedReward === 'weapon' ? '+1★' : '+35%';
    const badgeText = `⚠ ${door.mutatorIcon ?? '!'} ${bonusTag}`;
    ctx.font = 'bold 9px monospace';
    const measuredBadgeW =
      typeof ctx.measureText === 'function' ? Math.ceil(ctx.measureText(badgeText).width) : badgeText.length * 6;
    const bw = Math.max(54, measuredBadgeW + 10);
    const bh = 14;
    const bx = px;
    const by = door.direction === 'south' ? py - 16 : py + 16;
    ctx.fillStyle = 'rgba(20, 10, 12, 0.92)';
    ctx.strokeStyle = mutColor;
    ctx.lineWidth = 1.4;
    traceChamfer(ctx, bx - bw * 0.5, by - bh * 0.5, bw, bh, 3);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = mutColor;
    ctx.fillText(badgeText, bx, by + 0.5);
  }

  // Risk skull pips (0-3) cleanly rendered beneath the reward/mutator pills
  if (door.riskSkulls > 0) {
    const skulls = '☠'.repeat(door.riskSkulls);
    ctx.font = 'bold 10px monospace';
    ctx.fillStyle = door.riskSkulls >= 3 ? '#f43f5e' : '#eab308';
    const skullY =
      door.direction === 'south'
        ? (hasMutator ? py - 30 : py - 15)
        : (hasMutator ? py + 30 : py + 15);
    ctx.fillText(skulls, px, skullY);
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

  const hasMutator = Boolean(door.mutatorId && door.mutatorId !== 'none');
  const boxW = hasMutator ? 236 : 204;
  const boxH = world.doorVote?.active ? (hasMutator ? 66 : 54) : hasMutator ? 52 : 42;
  tx = Math.max(boxW * 0.5 + 56, Math.min(world.room.width - boxW * 0.5 - 56, tx));
  ty = Math.max(boxH * 0.5 + 56, Math.min(world.room.height - boxH * 0.5 - 56, ty));

  ctx.save();
  ctx.fillStyle = 'rgba(8, 9, 13, 0.92)';
  ctx.strokeStyle = hasMutator ? (door.mutatorColor ?? door.accentColor) : door.accentColor;
  ctx.lineWidth = 2;
  traceChamfer(ctx, tx - boxW * 0.5, ty - boxH * 0.5, boxW, boxH, 6);
  ctx.fill();
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 11px monospace';
  ctx.fillStyle = '#e5dfd2';
  const topOffset = world.doorVote?.active ? (hasMutator ? -20 : -13) : hasMutator ? -14 : -8;
  ctx.fillText(`${door.glyph} ${door.label}`, tx, ty + topOffset);

  ctx.font = '10px monospace';
  ctx.fillStyle = hasMutator ? (door.mutatorColor ?? door.accentColor) : door.accentColor;
  ctx.fillText(door.sublabel, tx, ty + topOffset + 15);

  if (hasMutator) {
    ctx.fillStyle = '#fde047';
    ctx.font = 'bold 9px monospace';
    const boostLine =
      door.promisedReward === 'relic' || door.promisedReward === 'weapon'
        ? 'RIESGO/BOTÍN: +1 RAREZA · +35% ORO/XP'
        : 'RIESGO/BOTÍN: +35% ORO Y XP';
    ctx.fillText(boostLine, tx, ty + topOffset + 29);
  }

  if (world.doorVote?.active) {
    ctx.fillStyle = '#fde047';
    ctx.font = 'bold 10px monospace';
    ctx.fillText(`VOTACIÓN CO-OP · ${world.doorVote.timeLeftSec.toFixed(1)}s`, tx, ty + boxH * 0.5 - 10);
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
  if (!doors || doors.length === 0 || (world.room.isBonusRoom && !world.runtime.stageGraph)) {
    drawExitGate(ctx, world, palette, theme, pulseClock);
    return;
  }

  const unlocked = world.room.exitGate.unlocked;
  const localPlayer = world.getLocalPlayer();
  const nearDoor = unlocked ? findNearRouteDoor(localPlayer, doors, 155) : null;

  const voteCounts: Record<string, number> = {};
  if (world.doorVote?.active) {
    for (const votedId of Object.values(world.doorVote.votesBySlot)) {
      voteCounts[votedId] = (voteCounts[votedId] ?? 0) + 1;
    }
  }

  for (let i = 0; i < doors.length; i++) {
    const d = doors[i];
    drawSingleRouteDoor(ctx, d, world.room.biomeId, unlocked, nearDoor?.id === d.id, voteCounts[d.id] ?? 0, pulseClock);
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
