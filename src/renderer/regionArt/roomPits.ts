/**
 * What opens in the floor: pits of molten metal, dark water, frost or night, the bridges over them, and the live rails
 * and gates of the citadel. They follow the cells of the map one by one, since falling in or burning depends on them.
 */
import { REGION_CELL } from '../../core/worldRegion/worldRegionTypes';
import type { PitKind, TileKind } from '../../data/regionThemes';
import { PIT_HEX, PROP_GLOW_HEX, PROP_HEX, YARD_HEX } from '../../data/visualPalette';
import { hashUnitFloat } from '../depth/depth25DMetrics';
import { softSpot } from './groundShapes';
import { FACE_SOUTH, FLAT, INK, LIP_NORTH, fillTile, type Painter } from './yardPainter';

const WALL_OF: Readonly<Record<PitKind, TileKind>> = { trench: 'concrete', melt: 'firebrick', flood: 'ashlar', frostvoid: 'shard', night: 'marble' };
const FACE_PX = 40;

function eachCell(p: Painter, code: number, visit: (c: number, r: number, x: number, y: number) => void): void {
  const { cols, rows, tileSize: ts } = p.sector;
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) if (p.cell(c, r) === code) visit(c, r, c * ts, r * ts);
}

/** Bottom of the pit, the same drawing across all its cells. */
function paintBottom(p: Painter, kind: PitKind): void {
  const { ctx, sector, seed } = p;
  const ts = sector.tileSize;
  const isPit = (c: number, r: number): boolean => p.cell(c, r) === REGION_CELL.PIT;
  ctx.save();
  ctx.beginPath();
  eachCell(p, REGION_CELL.PIT, (_c, _r, x, y) => ctx.rect(x, y, ts, ts));
  ctx.clip();
  const all = [0, 0, sector.widthPx, sector.heightPx] as const;
  if (kind === 'melt') {
    ctx.fillStyle = p.channel === 'glow' ? PIT_HEX.meltDark : PIT_HEX.melt;
    ctx.fillRect(...all);
    fillTile(p, 'slag', all, p.channel === 'glow' ? 1 : 0.8);
    eachCell(p, REGION_CELL.PIT, (c, r, x, y) => {
      if (hashUnitFloat(seed + 51, r * 97 + c) < 0.4) return;
      softSpot(ctx, PROP_GLOW_HEX.flame, x + ts * hashUnitFloat(seed + 52, c + r * 31), y + ts * 0.6, 52, 26, 0.6);
      softSpot(ctx, PROP_GLOW_HEX.flameCore, x + ts * hashUnitFloat(seed + 52, c + r * 31), y + ts * 0.6, 22, 9, 0.7);
    });
  } else {
    ctx.fillStyle = kind === 'flood' ? PIT_HEX.flood : kind === 'frostvoid' ? PIT_HEX.frost : kind === 'trench' ? YARD_HEX.trench : PIT_HEX.night;
    ctx.fillRect(...all);
    if (kind === 'trench') fillTile(p, 'mud', all, 0.45);
    eachCell(p, REGION_CELL.PIT, (c, r, x, y) => {
      const n = r * 97 + c;
      if (kind === 'flood') {
        ctx.strokeStyle = PROP_HEX.rim;
        ctx.lineWidth = 1.6;
        for (let k = 0; k < 2; k++) {
          const px = x + hashUnitFloat(seed + 53 + k, n) * ts;
          const py = y + hashUnitFloat(seed + 55 + k, n) * ts;
          ctx.globalAlpha = 0.14 + hashUnitFloat(seed + 57, n) * 0.18;
          ctx.beginPath();
          ctx.moveTo(px - 17, py);
          ctx.quadraticCurveTo(px, py - 4, px + 17, py);
          ctx.stroke();
        }
      } else if (kind === 'frostvoid') {
        // Needles far below, with their points up.
        softSpot(ctx, PIT_HEX.frostLight, x + ts / 2, y + ts / 2, 70, 46, 0.2);
        for (let k = 0; k < 2; k++) {
          const px = x + hashUnitFloat(seed + 61 + k, n) * ts;
          const tall = 20 + hashUnitFloat(seed + 63 + k, n) * 34;
          ctx.globalAlpha = 0.24;
          ctx.fillStyle = PIT_HEX.frostLight;
          ctx.beginPath();
          ctx.moveTo(px - 4, y + ts);
          ctx.lineTo(px, y + ts - tall);
          ctx.lineTo(px + 4, y + ts);
          ctx.fill();
        }
      } else if (kind === 'night' && hashUnitFloat(seed + 65, n) > 0.45) {
        // Windows of a town a long way down.
        ctx.fillStyle = PROP_GLOW_HEX.flame;
        ctx.globalAlpha = 0.35 + hashUnitFloat(seed + 66, n) * 0.4;
        ctx.fillRect(x + hashUnitFloat(seed + 67, n) * 56, y + hashUnitFloat(seed + 68, n) * 56, 2.4, 3);
      }
      ctx.globalAlpha = 1;
    });
  }
  ctx.restore();
  ctx.globalAlpha = 1;
  if (p.channel === 'glow') return;
  // The far side of the hole and the shade its edges throw.
  eachCell(p, REGION_CELL.PIT, (c, r, x, y) => {
    if (!isPit(c, r - 1)) {
      fillTile(p, WALL_OF[kind], [x, y, ts, FACE_PX]);
      const g = ctx.createLinearGradient(0, y, 0, y + ts);
      g.addColorStop(0, `${INK}30`);
      g.addColorStop(0.6, `${INK}b8`);
      g.addColorStop(0.64, `${INK}${kind === 'melt' ? '50' : 'd8'}`);
      g.addColorStop(1, `${INK}00`);
      ctx.fillStyle = g;
      ctx.fillRect(x, y, ts, ts);
      if (kind === 'melt') softSpot(ctx, PROP_GLOW_HEX.flame, x + ts / 2, y + FACE_PX, 56, 26, 0.5);
    }
    for (const [dc, from] of [[-1, x], [1, x + ts]] as const) {
      if (isPit(c + dc, r)) continue;
      const g = ctx.createLinearGradient(from, 0, from - dc * 34, 0);
      g.addColorStop(0, `${INK}d8`);
      g.addColorStop(1, `${INK}00`);
      ctx.fillStyle = g;
      ctx.fillRect(dc < 0 ? x : x + ts - 34, y, 34, ts);
    }
  });
}

/** Stone lip around the hole, so its edge reads at a glance. */
function paintLip(p: Painter, kind: PitKind): void {
  const { ctx } = p;
  const ts = p.sector.tileSize;
  const open = (c: number, r: number): boolean => p.cell(c, r) !== REGION_CELL.PIT && p.cell(c, r) !== REGION_CELL.BRIDGE;
  eachCell(p, REGION_CELL.PIT, (c, r, x, y) => {
    const sides: readonly (readonly [boolean, number, number, number, number])[] = [
      [open(c, r - 1), x - 10, y - 12, ts + 20, 12],
      [open(c, r + 1), x - 10, y + ts, ts + 20, 11],
      [open(c - 1, r), x - 11, y - 10, 11, ts + 20],
      [open(c + 1, r), x + ts, y - 10, 11, ts + 20],
    ];
    for (const [has, lx, ly, lw, lh] of sides) {
      if (!has) continue;
      if (p.channel === 'normal') {
        ctx.fillStyle = FLAT;
        ctx.fillRect(lx, ly, lw, lh);
        continue;
      }
      fillTile(p, kind === 'melt' ? 'plate' : p.look.trim, [lx, ly, lw, lh]);
      ctx.fillStyle = INK;
      ctx.globalAlpha = 0.6;
      ctx.fillRect(lx, ly + lh - 2, lw, 2);
      ctx.fillStyle = PROP_HEX.rim;
      ctx.globalAlpha = 0.5;
      ctx.fillRect(lx, ly, lw, 1.6);
      ctx.globalAlpha = 1;
    }
  });
}

function paintBridges(p: Painter): void {
  const { ctx } = p;
  const ts = p.sector.tileSize;
  const hole = (c: number, r: number): boolean => p.cell(c, r) === REGION_CELL.PIT;
  eachCell(p, REGION_CELL.BRIDGE, (c, r, x, y) => {
    fillTile(p, p.look.bridge, [x, y, ts, ts]);
    if (p.channel === 'normal') return;
    ctx.fillStyle = INK;
    ctx.globalAlpha = 0.5;
    for (const [dc, dr, lx, ly, lw, lh] of [[-1, 0, x, y, 3, ts], [1, 0, x + ts - 3, y, 3, ts], [0, -1, x, y, ts, 3], [0, 1, x, y + ts - 3, ts, 3]] as const) {
      if (p.cell(c + dc, r + dr) !== REGION_CELL.BRIDGE) ctx.fillRect(lx, ly, lw, lh);
    }
    ctx.globalAlpha = 1;
    // Beam and handrail where the bridge flies over the hole.
    for (const dr of [-1, 1]) {
      if (!hole(c, r + dr)) continue;
      const ry = dr < 0 ? y - 3 : y + ts - 6;
      if (dr > 0) {
        ctx.fillStyle = PROP_HEX.ironDark;
        ctx.fillRect(x, y + ts, ts, 13);
        ctx.fillStyle = INK;
        ctx.globalAlpha = 0.5;
        ctx.fillRect(x, y + ts + 10, ts, 12);
        ctx.globalAlpha = 1;
      }
      ctx.fillStyle = PROP_HEX.iron;
      ctx.fillRect(x, ry, ts, 7);
      ctx.fillStyle = PROP_HEX.rim;
      ctx.fillRect(x, ry, ts, 1.6);
      for (const px of [x + 5, x + ts - 13]) {
        ctx.fillStyle = PROP_HEX.ironDark;
        ctx.fillRect(px, ry - 4, 8, 14);
      }
    }
    for (const dc of [-1, 1]) {
      if (!hole(c + dc, r)) continue;
      ctx.fillStyle = PROP_HEX.iron;
      ctx.fillRect(dc < 0 ? x - 2 : x + ts - 5, y, 7, ts);
      ctx.fillStyle = PROP_HEX.rim;
      ctx.fillRect(dc < 0 ? x - 2 : x + ts - 5, y, 1.6, ts);
    }
  });
}

/** Rail of the citadel: a channel in the floor with a cold light inside. */
function paintConduits(p: Painter): void {
  const { ctx } = p;
  const ts = p.sector.tileSize;
  eachCell(p, REGION_CELL.VOLTAIC_CONDUIT, (c, r, x, y) => {
    const live = (dc: number, dr: number): boolean => p.cell(c + dc, r + dr) === REGION_CELL.VOLTAIC_CONDUIT;
    const arms = [[-1, 0], [1, 0], [0, -1], [0, 1]].filter(([dc, dr]) => live(dc, dr));
    const [cx, cy] = [x + ts / 2, y + ts / 2];
    const lay = (width: number, color: string, alpha = 1): void => {
      ctx.fillStyle = color;
      ctx.globalAlpha = alpha;
      const h = width / 2;
      ctx.fillRect(cx - h, cy - h, width, width);
      for (const [dc, dr] of arms) ctx.fillRect(dc < 0 ? x : cx - (dc ? 0 : h), dr < 0 ? y : cy - (dr ? 0 : h), dc ? ts / 2 : width, dr ? ts / 2 : width);
      ctx.globalAlpha = 1;
    };
    if (p.channel === 'normal') return lay(30, FLAT);
    if (p.channel === 'color') {
      lay(42, INK, 0.45);
      lay(36, PROP_HEX.iron);
      lay(30, PROP_HEX.ironDark);
      lay(20, INK);
    }
    lay(12, PROP_GLOW_HEX.rune, 0.75);
    lay(4, PIT_HEX.frostLight);
  });
}

/** Threshold of the gates that come and go: a sill of metal with its two prisms. */
function paintPhaseSills(p: Painter): void {
  const { ctx } = p;
  const ts = p.sector.tileSize;
  eachCell(p, REGION_CELL.PHASE_GATE, (_c, _r, x, y) => {
    if (p.channel === 'normal') return;
    if (p.channel === 'color') {
      ctx.fillStyle = INK;
      ctx.globalAlpha = 0.5;
      ctx.fillRect(x + 1, y + 3, ts - 2, ts - 3);
      ctx.globalAlpha = 1;
      fillTile(p, 'plate', [x + 3, y + 3, ts - 6, ts - 6]);
      ctx.strokeStyle = PROP_HEX.rim;
      ctx.globalAlpha = 0.5;
      ctx.strokeRect(x + 4, y + 4, ts - 8, ts - 8);
      ctx.globalAlpha = 1;
    }
    for (const [px, py] of [[x + 12, y + 12], [x + ts - 12, y + 12], [x + 12, y + ts - 12], [x + ts - 12, y + ts - 12]]) {
      ctx.fillStyle = PROP_GLOW_HEX.rift;
      ctx.beginPath();
      ctx.moveTo(px, py - 6);
      ctx.lineTo(px + 4, py);
      ctx.lineTo(px, py + 6);
      ctx.lineTo(px - 4, py);
      ctx.fill();
    }
  });
}

export function paintOpenings(p: Painter): void {
  const kind = p.look.pit;
  if (p.channel === 'normal') {
    const ts = p.sector.tileSize;
    eachCell(p, REGION_CELL.PIT, (c, r, x, y) => {
      p.ctx.fillStyle = FLAT;
      p.ctx.fillRect(x, y, ts, ts);
      if (p.cell(c, r - 1) !== REGION_CELL.PIT) {
        p.ctx.fillStyle = FACE_SOUTH;
        p.ctx.fillRect(x, y, ts, FACE_PX);
      }
      if (p.cell(c, r + 1) !== REGION_CELL.PIT) {
        p.ctx.fillStyle = LIP_NORTH;
        p.ctx.fillRect(x, y + ts - 4, ts, 6);
      }
    });
  } else if (p.channel === 'color' || kind === 'melt') paintBottom(p, kind);
  if (p.channel !== 'glow') {
    paintLip(p, kind);
    paintBridges(p);
  }
  paintConduits(p);
  paintPhaseSills(p);
}
