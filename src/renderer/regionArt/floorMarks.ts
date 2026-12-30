/** What people and machines left on the floor: rails, craters, drains, cables, ruts, footprints, rugs and inlays. */
import type { FloorMark, FloorMarkKind } from '../../data/regionThemes';
import { PROP_HEX, TILE_ACCENT_HEX, TILE_HEX } from '../../data/visualPalette';
import { hashUnitFloat } from '../depth/depth25DMetrics';
import { mixHex } from '../figures/figureColor';
import { softSpot } from './groundShapes';
import { isInBreach } from './roomLook';
import { FACE_SOUTH, FLAT, INK, fillTile, type GroundPainter } from './yardPainter';

type Draw = (p: GroundPainter, x: number, y: number, x2: number, y2: number, m: FloorMark) => void;

function along(p: GroundPainter, x: number, y: number, x2: number, y2: number, paint: (len: number) => void): void {
  const { ctx } = p;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(Math.atan2(y2 - y, x2 - x));
  paint(Math.hypot(x2 - x, y2 - y));
  ctx.restore();
  ctx.globalAlpha = 1;
}

const rails: Draw = (p, x, y, x2, y2) => along(p, x, y, x2, y2, (len) => {
  const { ctx } = p;
  if (p.channel === 'normal') {
    ctx.fillStyle = FLAT;
    ctx.fillRect(0, -24, len, 4);
    ctx.fillRect(0, 20, len, 4);
    return;
  }
  for (let s = 6; s < len - 14; s += 32) {
    ctx.fillStyle = INK;
    ctx.globalAlpha = 0.55;
    ctx.fillRect(s + 1, -33, 17, 70);
    ctx.globalAlpha = 0.9;
    ctx.fillStyle = hashUnitFloat(p.seed, s) > 0.5 ? PROP_HEX.woodDark : TILE_HEX.plank;
    ctx.fillRect(s, -34, 15, 67);
  }
  for (const ry of [-24, 20]) {
    ctx.fillStyle = INK;
    ctx.fillRect(0, ry + 2, len, 6);
    ctx.fillStyle = PROP_HEX.iron;
    ctx.fillRect(0, ry, len, 5);
    ctx.fillStyle = PROP_HEX.rim;
    ctx.fillRect(0, ry, len, 1.4);
  }
});

/** A shell fell here: burnt bowl, a lip of thrown earth and lines outwards. */
const crater: Draw = (p, x, y) => {
  const { ctx, seed } = p;
  if (p.channel === 'normal') {
    for (const [dy, tone] of [[-12, FACE_SOUTH], [12, 'rgb(128, 60, 226)']] as const) {
      ctx.fillStyle = tone;
      ctx.globalAlpha = 0.7;
      ctx.beginPath();
      ctx.ellipse(x, y + dy, 56, 20, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    return;
  }
  softSpot(ctx, INK, x, y, 125, 96, 0.85);
  for (let i = 0; i < 26; i++) {
    const a = (i / 26) * Math.PI * 2;
    const far = 58 + hashUnitFloat(seed + 81, i) * 26;
    const s = 5 + hashUnitFloat(seed + 82, i) * 11;
    ctx.save();
    ctx.translate(x + Math.cos(a) * far, y + Math.sin(a) * far * 0.72);
    ctx.rotate(a * 3);
    ctx.globalAlpha = 0.95;
    ctx.fillStyle = INK;
    ctx.fillRect(-s * 0.6, -s * 0.3, s * 1.3, s);
    ctx.fillStyle = mixHex(TILE_HEX.mud, PROP_HEX.stone, hashUnitFloat(seed + 83, i));
    ctx.fillRect(-s * 0.6, -s * 0.5, s * 1.2, s * 0.8);
    ctx.restore();
  }
  ctx.fillStyle = INK;
  ctx.globalAlpha = 0.72;
  ctx.beginPath();
  ctx.ellipse(x, y, 47, 32, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = TILE_HEX.mud;
  ctx.globalAlpha = 0.6;
  ctx.beginPath();
  ctx.ellipse(x, y + 9, 36, 19, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 3;
  ctx.globalAlpha = 0.4;
  for (let i = 0; i < 13; i++) {
    const a = i * 0.483 + hashUnitFloat(seed + 84, i) * 0.3;
    const far = 88 + hashUnitFloat(seed + 85, i) * 52;
    ctx.beginPath();
    ctx.moveTo(x + Math.cos(a) * 62, y + Math.sin(a) * 46);
    ctx.lineTo(x + Math.cos(a) * far, y + Math.sin(a) * far * 0.8);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
};

const drain: Draw = (p, x, y) => {
  const { ctx } = p;
  if (p.channel === 'normal') return;
  ctx.fillStyle = INK;
  ctx.globalAlpha = 0.5;
  ctx.fillRect(x - 52, y - 32, 108, 72);
  ctx.globalAlpha = 1;
  ctx.fillStyle = PROP_HEX.iron;
  ctx.fillRect(x - 50, y - 34, 100, 68);
  ctx.fillStyle = PROP_HEX.rim;
  ctx.fillRect(x - 50, y - 34, 100, 2);
  ctx.fillStyle = INK;
  ctx.fillRect(x - 43, y - 27, 86, 54);
  for (let i = 0; i < 8; i++) {
    ctx.fillStyle = PROP_HEX.ironDark;
    ctx.fillRect(x - 41 + i * 11, y - 27, 6, 54);
    ctx.fillStyle = PROP_HEX.stone;
    ctx.globalAlpha = 0.6;
    ctx.fillRect(x - 41 + i * 11, y - 27, 1.4, 54);
    ctx.globalAlpha = 1;
  }
  softSpot(ctx, INK, x, y + 44, 90, 34, 0.45);
};

const cables: Draw = (p, x, y, x2, y2) => {
  const { ctx, seed } = p;
  if (p.channel === 'normal') return;
  const bend = (i: number): number => (hashUnitFloat(seed + 91, i) - 0.5) * 260;
  for (let i = 0; i < 3; i++) {
    const trace = (dy: number): void => {
      ctx.beginPath();
      ctx.moveTo(x + i * 9, y + dy);
      ctx.bezierCurveTo(x + (x2 - x) * 0.3 + bend(i), y + bend(i + 3) + dy, x + (x2 - x) * 0.7 + bend(i + 6), y2 + bend(i + 9) + dy, x2 + i * 9, y2 + dy);
      ctx.stroke();
    };
    ctx.lineCap = 'round';
    ctx.strokeStyle = INK;
    ctx.globalAlpha = 0.6;
    ctx.lineWidth = 8;
    trace(3);
    ctx.globalAlpha = 1;
    ctx.strokeStyle = [PROP_HEX.ironDark, PROP_HEX.drum, PROP_HEX.canvasDark][i];
    ctx.lineWidth = 4.6;
    trace(0);
    ctx.strokeStyle = PROP_HEX.rim;
    ctx.globalAlpha = 0.35;
    ctx.lineWidth = 1;
    trace(-1.4);
  }
  ctx.globalAlpha = 1;
};

/** Two wheels that have passed for years. */
const ruts: Draw = (p, x, y, x2, y2) => {
  if (p.channel === 'normal') return;
  const { ctx, seed } = p;
  ctx.strokeStyle = INK;
  ctx.lineCap = 'round';
  for (let cart = 0; cart < 2; cart++) {
    const off = (hashUnitFloat(seed + 95, cart) - 0.5) * 70;
    const flat = Math.abs(x2 - x) > Math.abs(y2 - y);
    for (const side of [-36, 36]) {
      const [ox, oy] = flat ? [0, side + off] : [side + off, 0];
      const [bx, by] = flat ? [0, off * 1.6] : [off * 1.6, 0];
      for (const [width, alpha] of [[20, 0.18], [10, 0.3]] as const) {
        ctx.lineWidth = width;
        ctx.globalAlpha = alpha;
        ctx.beginPath();
        ctx.moveTo(x + ox, y + oy);
        ctx.quadraticCurveTo((x + x2) / 2 + ox + bx, (y + y2) / 2 + oy + by, x2 + ox, y2 + oy);
        ctx.stroke();
      }
    }
  }
  ctx.globalAlpha = 1;
};

/** Bare feet, one after the other. At the dike there are seventy-one. */
const footprints: Draw = (p, x, y, x2, y2) => along(p, x, y, x2, y2, (len) => {
  if (p.channel === 'normal') return;
  const { ctx, seed } = p;
  const count = 71;
  for (let i = 0; i < count; i++) {
    const s = (i / count) * len;
    const sway = Math.sin(i * 0.16) * 40;
    ctx.save();
    ctx.translate(s, sway + (i % 2 ? 9 : -9));
    ctx.rotate(Math.cos(i * 0.16) * 0.3 + (hashUnitFloat(seed + 97, i) - 0.5) * 0.3);
    ctx.fillStyle = INK;
    ctx.globalAlpha = 0.5;
    ctx.beginPath();
    ctx.ellipse(-4, 0, 5, 3.4, 0, 0, Math.PI * 2);
    ctx.ellipse(5, 0, 5.4, 4.2, 0, 0, Math.PI * 2);
    for (let t = 0; t < 4; t++) ctx.rect(11, -4 + t * 2.4, 2, 1.7);
    ctx.fill();
    ctx.fillStyle = PROP_HEX.rim;
    ctx.globalAlpha = 0.16;
    ctx.fillRect(-7, 3, 15, 1.2);
    ctx.restore();
  }
});

/** Young corn in rows, trodden here and there. */
const rows: Draw = (p, x, y) => {
  if (p.channel === 'normal') return;
  const { ctx, seed } = p;
  for (let r = 0; r < 4; r++) {
    for (let i = 0; i < 9; i++) {
      if (hashUnitFloat(seed + 101, r * 9 + i) < 0.25) continue;
      const sx = x + i * 27 + (hashUnitFloat(seed + 102, r * 9 + i) - 0.5) * 12;
      const sy = y + r * 34;
      ctx.lineCap = 'round';
      for (const [color, dy, width] of [[INK, 2, 4], [r % 2 ? TILE_HEX.corn : TILE_HEX.stalks, 0, 2.6]] as const) {
        ctx.strokeStyle = color;
        ctx.lineWidth = width;
        ctx.beginPath();
        for (const bend of [-11, -4, 6, 12]) {
          ctx.moveTo(sx, sy + dy);
          ctx.quadraticCurveTo(sx + bend * 0.3, sy - 11 + dy, sx + bend, sy - 8 - Math.abs(6 - Math.abs(bend)) + dy);
        }
        ctx.stroke();
      }
    }
  }
};

/** `to` is the size of the rug in cells. */
const rug: Draw = (p, x, y, _x2, _y2, m) => {
  const { ctx, sector } = p;
  const w = (m.to?.[0] ?? 5) * sector.tileSize;
  const h = (m.to?.[1] ?? 4) * sector.tileSize;
  const [rx, ry] = [x - w / 2, y - h / 2];
  if (p.channel === 'color') {
    ctx.fillStyle = INK;
    ctx.globalAlpha = 0.45;
    ctx.fillRect(rx + 1, ry + 4, w + 4, h + 3);
    ctx.globalAlpha = 0.9;
    ctx.fillStyle = PROP_HEX.sand;
    for (let i = 0; i < h; i += 7) {
      ctx.fillRect(rx - 7, ry + i, 7, 2.4);
      ctx.fillRect(rx + w, ry + i, 7, 2.4);
    }
    ctx.globalAlpha = 1;
  }
  fillTile(p, 'carpet', [rx, ry, w, h]);
  if (p.channel === 'normal') return;
  const gold = TILE_ACCENT_HEX.carpet ?? PROP_HEX.shell;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 26;
  ctx.globalAlpha = 0.34;
  ctx.strokeRect(rx + 15, ry + 15, w - 30, h - 30);
  ctx.strokeStyle = gold;
  ctx.globalAlpha = 0.7;
  ctx.lineWidth = 3;
  ctx.strokeRect(rx + 5, ry + 5, w - 10, h - 10);
  ctx.lineWidth = 1.6;
  ctx.strokeRect(rx + 30, ry + 30, w - 60, h - 60);
  ctx.globalAlpha = 1;
};

const number: Draw = (p, x, y, _x2, _y2, m) => {
  if (p.channel === 'normal') return;
  const { ctx, seed } = p;
  ctx.save();
  ctx.translate(x, y);
  ctx.textAlign = 'center';
  ctx.font = 'bold 104px monospace';
  ctx.fillStyle = PROP_HEX.paper;
  ctx.globalAlpha = 0.34;
  ctx.fillText(m.text ?? '', 0, 36);
  ctx.fillStyle = TILE_HEX[p.look.ground];
  for (let i = 0; i < 46; i++) {
    ctx.globalAlpha = 0.6;
    ctx.fillRect((hashUnitFloat(seed + 105, i) - 0.5) * 170, (hashUnitFloat(seed + 106, i) - 0.5) * 100, 3 + hashUnitFloat(seed + 107, i) * 14, 2 + hashUnitFloat(seed + 108, i) * 4);
  }
  ctx.restore();
  ctx.globalAlpha = 1;
};

/** Metal let into the floor: a ring with nine marks, one for each kilometre and each chair. */
const inlay: Draw = (p, x, y) => {
  const { ctx } = p;
  if (p.channel === 'normal') return;
  const metal = mixHex(TILE_HEX[p.look.ground], PROP_HEX.shell, 0.55);
  const ring = (r: number, width: number): void => {
    for (const [color, dy, extra, alpha] of [[INK, 2, 3, 0.6], [metal, 0, 0, 0.85]] as const) {
      ctx.strokeStyle = color;
      ctx.globalAlpha = alpha;
      ctx.lineWidth = width + extra;
      ctx.beginPath();
      ctx.ellipse(x, y + dy, r, r * 0.82, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
  };
  ring(150, 7);
  ring(128, 2);
  ring(52, 4);
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2 - Math.PI / 2;
    const [c, s] = [Math.cos(a), Math.sin(a) * 0.82];
    ctx.strokeStyle = metal;
    ctx.globalAlpha = 0.8;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(x + c * 62, y + s * 62);
    ctx.lineTo(x + c * 118, y + s * 118);
    ctx.stroke();
    ctx.fillStyle = metal;
    ctx.beginPath();
    ctx.arc(x + c * 139, y + s * 139, 6, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
};

const DRAW: Readonly<Record<FloorMarkKind, Draw>> = { rails, crater, drain, cables, ruts, footprints, rows, rug, number, inlay };

export function paintFloorMarks(p: GroundPainter): void {
  const ts = p.sector.tileSize;
  for (const m of p.look.marks) {
    // The place that got in covers what was painted or laid there.
    if (isInBreach(p.sector, p.look, (m.at[0] + 0.5) * p.sector.tileSize, (m.at[1] + 0.5) * p.sector.tileSize)) continue;
    const [c, r] = m.at;
    const [c2, r2] = m.to ?? m.at;
    DRAW[m.kind](p, (c + 0.5) * ts, (r + 0.5) * ts, (c2 + 0.5) * ts, (r2 + 0.5) * ts, m);
  }
}
