import { ARENA_CONFIG, type AestheticThemeConfig, type BiomePalette } from '../../core/config';
import type { RoomLayout } from '../../core/types';
import { areRoomLampsOut } from '../../data/roomLight';
import { drawGothicArchFloorMark, drawRitualSigil } from './sigilArt';

export type RoomLightingMood = 'bright_atrium' | 'balanced' | 'dramatic';

/**
 * Pure deterministic lighting mood per room/biome (zero RNG mutations).
 * Produces cohesive macro-scale biome variation: luminous clean atriums and labs
 * in Ice/Tech/Sanctuary, warm balanced workfloors in Foundry/Toxic/Elite chambers,
 * and deep chiaroscuro drama reserved for Bosses, Void Cathedrals, and cursed ambushes.
 */
export function resolveRoomLightingMood(room: RoomLayout): RoomLightingMood {
  if (!room.isBossRoom && !room.isBonusRoom && room.lightKind) {
    if (room.lightKind === 'penumbra') return 'balanced';
    if (room.lightKind === 'clara') return 'bright_atrium';
    return areRoomLampsOut(room) ? 'dramatic' : 'bright_atrium';
  }
  if (
    room.isBossRoom ||
    room.biomeId === 'void' ||
    room.mutator === 'ambush_waves' ||
    room.mutator === 'cursed_bounty'
  ) {
    return 'dramatic';
  }
  if (room.isBonusRoom) {
    return 'bright_atrium';
  }
  if (room.biomeId === 'ice') {
    return room.isEliteRoom ? 'balanced' : 'bright_atrium';
  }
  if (room.biomeId === 'tech') {
    return room.isEliteRoom ? 'balanced' : 'bright_atrium';
  }
  if (room.biomeId === 'toxic') {
    return room.isEliteRoom ? 'balanced' : room.roomNumber % 2 === 1 ? 'bright_atrium' : 'balanced';
  }
  // Lava foundry: warm hearth illumination (balanced, never pitch-black except Boss)
  return 'balanced';
}

/**
 * Distinguishes rooms that deliberately carry occult/cathedral iconography
 * from sober industrial, glacial-lab, foundry, or bio-containment sectors.
 */
export function isOccultRoomStyle(room: RoomLayout, _theme: AestheticThemeConfig): boolean {
  return room.biomeId === 'void' || room.isBossRoom;
}

/**
 * Draws overhead skylight washes & tonal floor ambience matching the room's lighting mood.
 * Keeps bright rooms genuinely airy and legible without washing out bullets.
 */
export function drawRoomAtmosphereWash(
  ctx: CanvasRenderingContext2D,
  room: RoomLayout,
  mood: RoomLightingMood,
): void {
  const wall = ARENA_CONFIG.wallThickness;
  const innerW = room.width - wall * 2;
  const innerH = room.height - wall * 2;

  if (mood === 'bright_atrium') {
    // Crisp daylight / cool skylight ambient lift across floor slabs
    const tint =
      room.biomeId === 'ice'
        ? 'rgba(205, 236, 248, 0.085)'
        : room.biomeId === 'toxic'
          ? 'rgba(222, 240, 192, 0.065)'
          : room.isBonusRoom
            ? 'rgba(246, 234, 206, 0.07)'
            : 'rgba(228, 234, 242, 0.075)';
    ctx.fillStyle = tint;
    ctx.fillRect(wall, wall, innerW, innerH);

    // Diagonal overhead skylight beams crossing the atrium floor
    ctx.save();
    ctx.fillStyle =
      room.biomeId === 'ice'
        ? 'rgba(218, 244, 255, 0.055)'
        : 'rgba(244, 240, 228, 0.05)';
    const bands = room.shape === 'gallery' ? 4 : 3;
    const step = innerW / (bands + 0.5);
    for (let i = 0; i < bands; i++) {
      const bx = wall + step * (i + 0.35);
      const bw = Math.min(148, step * 0.42);
      ctx.beginPath();
      ctx.moveTo(bx, wall);
      ctx.lineTo(bx + bw, wall);
      ctx.lineTo(bx + bw - 110, room.height - wall);
      ctx.lineTo(bx - 110, room.height - wall);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  } else if (mood === 'balanced') {
    // Warm overhead work-lamp wash along the central combat corridor
    ctx.save();
    ctx.fillStyle =
      room.biomeId === 'lava'
        ? 'rgba(251, 168, 92, 0.045)'
        : 'rgba(229, 223, 210, 0.035)';
    ctx.fillRect(wall + innerW * 0.14, wall + innerH * 0.12, innerW * 0.72, innerH * 0.76);
    ctx.restore();
  }
}

/**
 * Draws biome-specific sober architectural inlays (industrial bays, cryo conduits,
 * bio drainage lines, foundry walkways) while reserving gothic arches & ritual sigils
 * exclusively for Void, Gothic, and Boss Cathedral arenas.
 */
export function drawArchitecturalFloorMotifs(
  ctx: CanvasRenderingContext2D,
  room: RoomLayout,
  palette: BiomePalette,
  theme: AestheticThemeConfig,
  pulseClock: number,
): void {
  const wall = ARENA_CONFIG.wallThickness;
  const innerW = room.width - wall * 2;
  const innerH = room.height - wall * 2;
  const cx = room.width * 0.5;
  const cy = room.height * 0.5;
  const occult = isOccultRoomStyle(room, theme);

  ctx.save();

  if (occult) {
    // Gothic pointed arches in the 4 nave quadrants (reserved for Void / Gothic / Bosses)
    const archW = Math.min(220, innerW * 0.2);
    const archH = Math.min(190, innerH * 0.26);
    const qx = innerW * 0.26;
    const qy = innerH * 0.25;
    ctx.globalAlpha = 0.1;
    drawGothicArchFloorMark(ctx, cx - qx, cy - qy, archW, archH, '#e5dfd2');
    drawGothicArchFloorMark(ctx, cx + qx, cy - qy, archW, archH, '#e5dfd2');
    drawGothicArchFloorMark(ctx, cx - qx, cy + qy, archW, archH, '#e5dfd2');
    drawGothicArchFloorMark(ctx, cx + qx, cy + qy, archW, archH, '#e5dfd2');

    if (room.isBossRoom) {
      ctx.globalAlpha = 0.28;
      drawRitualSigil(ctx, cx, cy, 152, 0, palette.accent, 3);
    }
    ctx.restore();
    return;
  }

  ctx.globalAlpha = 0.56;

  if (room.biomeId === 'tech') {
    // Wet slate concrete clean-bay markings + lone warm lamp-amber accent
    ctx.strokeStyle = 'rgba(176, 196, 214, 0.14)';
    ctx.lineWidth = 1.6;
    ctx.strokeRect(wall + 24, wall + 24, innerW - 48, innerH - 48);

    // Painted bay lane dashes in muted amber
    ctx.strokeStyle = 'rgba(224, 159, 62, 0.22)';
    ctx.lineWidth = 3;
    ctx.setLineDash([28, 18]);
    ctx.beginPath();
    ctx.moveTo(wall + 90, cy);
    ctx.lineTo(room.width - wall - 90, cy);
    ctx.stroke();
    ctx.setLineDash([]);

    // Corner lamp-amber caution stripes
    ctx.strokeStyle = 'rgba(224, 159, 62, 0.26)';
    ctx.lineWidth = 4;
    for (let k = 0; k < 4; k++) {
      const off = k * 18;
      ctx.beginPath();
      ctx.moveTo(wall + 26 + off, wall + 44);
      ctx.lineTo(wall + 44 + off, wall + 26);
      ctx.moveTo(room.width - wall - 26 - off, room.height - wall - 44);
      ctx.lineTo(room.width - wall - 44 - off, room.height - wall - 26);
      ctx.stroke();
    }
  } else if (room.biomeId === 'ice') {
    // Glacial research atrium: recessed coolant channels & hexagonal inspection plate
    const shimmer = 0.14 + 0.05 * Math.sin(pulseClock * 2.2);
    ctx.strokeStyle = `rgba(125, 211, 252, ${shimmer.toFixed(3)})`;
    ctx.lineWidth = 2;
    ctx.strokeRect(wall + 28, wall + 28, innerW - 56, innerH - 56);
    ctx.beginPath();
    ctx.moveTo(wall + 28, cy);
    ctx.lineTo(cx - 88, cy);
    ctx.moveTo(cx + 88, cy);
    ctx.lineTo(room.width - wall - 28, cy);
    ctx.moveTo(cx, wall + 28);
    ctx.lineTo(cx, cy - 72);
    ctx.moveTo(cx, cy + 72);
    ctx.lineTo(cx, room.height - wall - 28);
    ctx.stroke();

    // Clean hexagonal steel laboratory inspection hatch (no pentagram)
    ctx.strokeStyle = 'rgba(216, 232, 240, 0.22)';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    for (let s = 0; s < 6; s++) {
      const a = (s * Math.PI) / 3;
      const hx = cx + Math.cos(a) * 76;
      const hy = cy + Math.sin(a) * 76;
      if (s === 0) ctx.moveTo(hx, hy);
      else ctx.lineTo(hx, hy);
    }
    ctx.closePath();
    ctx.stroke();
  } else if (room.biomeId === 'toxic') {
    // Bio-industrial conservatory: recessed drainage gutters & containment bay markings
    ctx.strokeStyle = 'rgba(163, 210, 62, 0.2)';
    ctx.lineWidth = 2;
    ctx.strokeRect(wall + 22, wall + 22, innerW - 44, innerH - 44);
    ctx.strokeStyle = 'rgba(148, 174, 34, 0.18)';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(wall + 72, wall + innerH * 0.28);
    ctx.lineTo(room.width - wall - 72, wall + innerH * 0.28);
    ctx.moveTo(wall + 72, wall + innerH * 0.72);
    ctx.lineTo(room.width - wall - 72, wall + innerH * 0.72);
    ctx.stroke();
  } else if (room.biomeId === 'lava') {
    // Obsidian Foundry: heavy riveted steel plate walkway & rail tracks
    ctx.strokeStyle = 'rgba(217, 119, 54, 0.24)';
    ctx.lineWidth = 2.2;
    ctx.strokeRect(wall + 20, wall + 20, innerW - 40, innerH - 40);
    ctx.strokeStyle = 'rgba(201, 151, 62, 0.2)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(wall + 20, cy - 36);
    ctx.lineTo(room.width - wall - 20, cy - 36);
    ctx.moveTo(wall + 20, cy + 36);
    ctx.lineTo(room.width - wall - 20, cy + 36);
    ctx.stroke();
    // Cross-ties along foundry rail
    for (let rx = wall + 64; rx < room.width - wall - 48; rx += 56) {
      ctx.beginPath();
      ctx.moveTo(rx, cy - 40);
      ctx.lineTo(rx, cy + 40);
      ctx.stroke();
    }
  }

  ctx.restore();
}
