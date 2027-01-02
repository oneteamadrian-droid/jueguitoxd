/**
 * The dial of the radio round Tres while [T] is held (`systems/radioDial.ts`): a ring of marks that turns with nothing,
 * a needle where he looks, and over it the last seconds of the channel. A breath is a swell on that line: whoever is
 * alive never draws the same one twice.
 */
import type { World } from '../../core/World';
import { ACT1_LAMP_AMBER_HEX, ACT1_LAMP_HOT_HEX, UI_ROLE_HEX } from '../../data/visualPalette';
import { getReduceMotionPreference } from '../../systems/atmosphereAndCamera';
import { getDialView, type DialView } from '../../systems/radioDial';
import { INK, lerp } from './drawUtils';

const RING = 74;
const MARKS = 72;
/** Steps of light on the marks: each one is one stroke. */
const LEVELS = 5;
/** Half of the arc that the line of the channel takes. */
const SWEEP = 0.86;
const SWELL = 17;

function strokeTrace(ctx: CanvasRenderingContext2D, d: DialView): void {
  const { trace, head, aim } = d;
  ctx.beginPath();
  for (let i = 0; i < trace.length; i++) {
    // From the oldest on the left to now on the right.
    const v = trace[(head + 1 + i) % trace.length];
    const t = i / (trace.length - 1);
    const a = aim - SWEEP + t * SWEEP * 2;
    const r = RING + 13 + v * SWELL;
    if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  ctx.stroke();
}

export function drawRadioDial(ctx: CanvasRenderingContext2D, world: World, alpha: number): void {
  const d = getDialView(world);
  if (!d) return;
  const me = world.getLocalPlayer();
  const { raised, aim, clarity } = d;
  ctx.save();
  ctx.translate(lerp(me.prevX, me.x, alpha), lerp(me.prevY, me.y, alpha));
  // The line of the channel always moves: it is what there is to read.
  const size = getReduceMotionPreference() ? 1 : 0.86 + raised * 0.14;
  ctx.scale(size, size);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // The night behind the channel: the line reads the same over tiles, mud or snow.
  ctx.strokeStyle = INK;
  for (const [width, share] of [[62, 0.16], [44, 0.24]] as const) {
    ctx.globalAlpha = raised * share;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.arc(0, 0, RING + 9, aim - SWEEP - 0.04, aim + SWEEP + 0.04);
    ctx.stroke();
  }

  // The ring: marks every five degrees, longer at the quarters, and only lit near the needle.
  for (const [width, color, share] of [[3.6, INK, 0.5], [1.3, UI_ROLE_HEX, 1]] as const) {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    for (let level = 0; level < LEVELS; level++) {
      ctx.globalAlpha = raised * share * (0.22 + (level / (LEVELS - 1)) * 0.74);
      ctx.beginPath();
      for (let i = 0; i < MARKS; i++) {
        const a = (i / MARKS) * Math.PI * 2;
        const near = Math.max(0, 1 - Math.abs(Math.atan2(Math.sin(a - aim), Math.cos(a - aim))) / 1.1);
        if (Math.round(near * (LEVELS - 1)) !== level) continue;
        const long = i % 18 === 0 ? 9 : i % 6 === 0 ? 6 : 3.4;
        ctx.moveTo(Math.cos(a) * (RING - long), Math.sin(a) * (RING - long));
        ctx.lineTo(Math.cos(a) * RING, Math.sin(a) * RING);
      }
      ctx.stroke();
    }
  }

  ctx.globalAlpha = raised * 0.62;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 4.6;
  strokeTrace(ctx, d);
  ctx.globalAlpha = raised * (0.5 + clarity * 0.5);
  ctx.strokeStyle = clarity > 0.5 ? ACT1_LAMP_HOT_HEX : ACT1_LAMP_AMBER_HEX;
  ctx.lineWidth = 1.5 + clarity * 0.8;
  strokeTrace(ctx, d);

  // The set in his other hand, with its whip up.
  ctx.globalAlpha = raised;
  for (const [width, color] of [[4.4, INK], [1.7, UI_ROLE_HEX]] as const) {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.moveTo(-21, -14);
    ctx.lineTo(-24, -44);
    ctx.stroke();
  }
  ctx.fillStyle = INK;
  ctx.fillRect(-27, -19, 12, 17);
  ctx.fillStyle = UI_ROLE_HEX;
  ctx.fillRect(-25, -10, 8, 1.4);
  ctx.fillRect(-25, -7, 8, 1.4);
  ctx.fillStyle = clarity > 0.5 ? ACT1_LAMP_HOT_HEX : ACT1_LAMP_AMBER_HEX;
  ctx.fillRect(-24, -16, 3, 3);

  // The needle.
  ctx.rotate(aim);
  ctx.globalAlpha = raised;
  for (const [width, color] of [[5.4, INK], [2.2, clarity > 0.5 ? ACT1_LAMP_HOT_HEX : ACT1_LAMP_AMBER_HEX]] as const) {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.moveTo(RING - 21, 0);
    ctx.lineTo(RING + 4, 0);
    ctx.stroke();
  }
  ctx.restore();
}
