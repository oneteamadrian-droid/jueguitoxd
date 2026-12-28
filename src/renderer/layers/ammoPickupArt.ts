import { AMMO_TABLE } from '../../data/ammoTable';
import { MUZZLE_WARM_WHITE_HEX } from '../../data/visualPalette';
import type { AmmoKind } from '../../data/weaponImpactTable';
import { INK } from './drawUtils';

/** Two slim pointed cartridges. */
function traceLight(ctx: CanvasRenderingContext2D): void {
  for (const x of [-7.5, 1.5]) {
    ctx.moveTo(x, 8);
    ctx.lineTo(x, -3);
    ctx.lineTo(x + 3, -9);
    ctx.lineTo(x + 6, -3);
    ctx.lineTo(x + 6, 8);
    ctx.closePath();
  }
}

/** One thick, flat-topped shell. */
function traceHeavy(ctx: CanvasRenderingContext2D): void {
  ctx.rect(-6.5, -9, 13, 17);
}

/** A round charge with its neck. */
function traceExplosive(ctx: CanvasRenderingContext2D): void {
  ctx.moveTo(8, 1.5);
  ctx.arc(0, 1.5, 8, 0, Math.PI * 2);
  ctx.rect(-2.5, -11, 5, 5);
}

const TRACE: Readonly<Record<AmmoKind, (ctx: CanvasRenderingContext2D) => void>> = {
  light: traceLight,
  heavy: traceHeavy,
  explosive: traceExplosive,
};

/** Draws an ammo pickup centred on the origin. Shape says the calibre; colour only confirms it. */
export function drawAmmoPickup(ctx: CanvasRenderingContext2D, calibre: AmmoKind): void {
  ctx.fillStyle = AMMO_TABLE[calibre].color;
  ctx.strokeStyle = INK;
  ctx.beginPath();
  TRACE[calibre](ctx);
  ctx.stroke();
  ctx.fill();

  if (calibre === 'heavy') {
    ctx.fillStyle = INK;
    ctx.fillRect(-6.5, 2.5, 13, 2);
  } else if (calibre === 'explosive') {
    ctx.fillStyle = MUZZLE_WARM_WHITE_HEX;
    ctx.fillRect(-4.5, -1.5, 3, 3);
  }
}
