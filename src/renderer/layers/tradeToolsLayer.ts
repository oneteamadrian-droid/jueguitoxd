/**
 * [Q] of each trade and what it leaves: marks on the floor under everybody, and the tools as objects of the room.
 * No circle of light: chalk, dust, a cable between stakes and the shadow of what is coming down.
 */
import type { ClassSkillZoneEntity } from '../../core/types';
import type { World } from '../../core/World';
import type { RpgClassId } from '../../data/classes';
import { FIGURE_HEX, PROP_GLOW_HEX, PROP_HEX } from '../../data/visualPalette';
import { TOOL_RULES } from '../../systems/skills/tradeTools';
import { drawAnchoredShadow, hashUnitFloat, SORT_SUBLAYER, type YSortableItem } from '../depth/depth25DMetrics';
import { CHARGE_HOURS, PARAPET_TURNS, TOOL_BEACON, TOOL_CHARGE, TOOL_PARAPET, TOOL_SNARE, TOOL_STAKE } from '../figures/props/tradeToolProps';
import { INK } from './drawUtils';
import { drawPropAlone, drawRegionProp } from './regionPropDraw';

type Ctx = CanvasRenderingContext2D;
const STAKES = 7;
const FULL = Math.PI * 2;

const POWDER_PX = 256;
const POWDER_KINDS = 3;
const powders = new Map<string, HTMLCanvasElement>();

/** Powder thrown on the floor, seen from above: a thin veil and a lot of grains, thicker where the bag hit. */
function getPowder(color: string, seed: number): HTMLCanvasElement | null {
  const key = `${color}:${seed}`;
  const known = powders.get(key);
  if (known) return known;
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = POWDER_PX;
  canvas.height = POWDER_PX;
  const g = canvas.getContext('2d');
  if (!g) return null;
  const mid = POWDER_PX / 2;
  g.fillStyle = color;
  const spot = (i: number, reach: number): readonly [number, number, number] => {
    const a = hashUnitFloat(seed + 11, i * 3) * FULL;
    // Tongues: the powder goes farther in some directions.
    const far = hashUnitFloat(seed + 11, i * 3 + 1) ** 0.62 * reach * (0.74 + Math.sin(a * 3 + seed) * 0.13 + Math.sin(a * 7 + seed * 2) * 0.12);
    return [mid + Math.cos(a) * far, mid + Math.sin(a) * far, hashUnitFloat(seed + 11, i * 3 + 2)];
  };
  for (let i = 0; i < 150; i++) {
    const [x, y, k] = spot(i, mid * 0.86);
    const r = 10 + k * 16;
    const veil = g.createRadialGradient(x, y, 0, x, y, r);
    veil.addColorStop(0, color);
    veil.addColorStop(1, `${color}00`);
    g.globalAlpha = 0.13;
    g.fillStyle = veil;
    g.fillRect(x - r, y - r, r * 2, r * 2);
  }
  g.fillStyle = color;
  for (let i = 200; i < 2100; i++) {
    const [x, y, k] = spot(i, mid * 0.98);
    g.globalAlpha = 0.3 + k * 0.5;
    g.fillRect(x, y, 0.8 + k * 1.5, 0.8 + k * 1.1);
  }
  powders.set(key, canvas);
  return canvas;
}

function drawPowder(ctx: Ctx, z: ClassSkillZoneEntity, color: string, alpha: number, turn = 0): void {
  const powder = getPowder(color, z.id % POWDER_KINDS);
  if (!powder) return;
  ctx.save();
  ctx.rotate(turn);
  ctx.globalAlpha = alpha;
  ctx.drawImage(powder, -z.radius, -z.radius, z.radius * 2, z.radius * 2);
  ctx.restore();
}

/** Reach of something, in short strokes of chalk. */
function drawChalkReach(ctx: Ctx, radius: number, color: string, alpha: number, strokes = 28): void {
  const step = (Math.PI * radius * 2) / strokes;
  ctx.setLineDash([step * 0.42, step * 0.58]);
  ctx.lineCap = 'round';
  ctx.globalAlpha = alpha * 0.7;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 4.6;
  ctx.beginPath();
  ctx.arc(0, 0, radius, 0, FULL);
  ctx.stroke();
  ctx.globalAlpha = alpha;
  ctx.strokeStyle = color;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.setLineDash([]);
}

/** Coordinates in chalk, and the shadow of the shell that is already on its way. */
function drawIncoming(ctx: Ctx, z: ClassSkillZoneEntity, progress: number): void {
  drawChalkReach(ctx, z.radius, z.color, 0.95);
  ctx.strokeStyle = z.color;
  ctx.lineWidth = 2.4;
  ctx.globalAlpha = 0.9;
  ctx.beginPath();
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2;
    ctx.moveTo(Math.cos(a) * z.radius * 0.72, Math.sin(a) * z.radius * 0.72);
    ctx.lineTo(Math.cos(a) * z.radius * 1.08, Math.sin(a) * z.radius * 1.08);
  }
  ctx.stroke();
  ctx.globalAlpha = 0.25 + progress * 0.45;
  ctx.fillStyle = INK;
  ctx.beginPath();
  ctx.ellipse(0, 0, 10 + progress * 26, 7 + progress * 18, 0, 0, FULL);
  ctx.fill();
  const height = (1 - progress) * 380;
  ctx.globalAlpha = 1;
  ctx.strokeStyle = FIGURE_HEX.noiseBone;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-height * 0.12, -height - 74);
  ctx.lineTo(0, -height - 14);
  ctx.stroke();
  ctx.fillStyle = z.kind === 'pyre_seal' ? PROP_GLOW_HEX.flame : PROP_HEX.shell;
  ctx.beginPath();
  ctx.ellipse(0, -height - 8, 4.6, 11, -0.12, 0, FULL);
  ctx.fill();
}

/** Cable between stakes: what is inside stays inside. */
function drawFence(ctx: Ctx, z: ClassSkillZoneEntity, clock: number): void {
  drawPowder(ctx, z, FIGURE_HEX.noiseSteelPale, 0.35);
  const posts = Array.from({ length: STAKES }, (_, i) => {
    const a = (i / STAKES) * FULL + 0.3;
    return [Math.cos(a) * z.radius, Math.sin(a) * z.radius] as const;
  }).sort((p, q) => p[1] - q[1]);
  const hum = Math.sin(clock * 46) * 0.9;
  for (const [width, color] of [[4, INK], [1.7, z.color]] as const) {
    ctx.globalAlpha = 0.95;
    ctx.lineWidth = width;
    ctx.strokeStyle = color;
    ctx.beginPath();
    for (let i = 0; i <= STAKES; i++) {
      const a = (i / STAKES) * FULL + 0.3;
      const x = Math.cos(a) * z.radius;
      const y = Math.sin(a) * z.radius - 15;
      if (i === 0) ctx.moveTo(x, y);
      else {
        const mid = a - Math.PI / STAKES;
        ctx.quadraticCurveTo(Math.cos(mid) * z.radius * 0.93, Math.sin(mid) * z.radius * 0.93 - 9 + hum, x, y);
      }
    }
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  for (const [x, y] of posts) drawRegionProp(ctx, TOOL_STAKE, null, '', x, y);
}

/** The cut that comes behind you, scored in the floor. */
function drawCut(ctx: Ctx, z: ClassSkillZoneEntity, progress: number): void {
  ctx.lineCap = 'round';
  for (const [width, color] of [[6, INK], [2.4, z.color]] as const) {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath();
    for (const [a, from, to] of [[-0.7, 0.8, 0.9], [0.5, 0.6, 0.7], [2.2, 0.5, 0.75]] as const) {
      const r = z.radius * (0.4 + progress * 0.6);
      ctx.moveTo(-Math.cos(a) * r * from, -Math.sin(a) * r * from);
      ctx.lineTo(Math.cos(a) * r * to, Math.sin(a) * r * to);
    }
    ctx.stroke();
  }
}

/** Marks on the floor, under bodies and objects. */
export function drawClassSkillZones(ctx: Ctx, world: World, clock: number): void {
  for (const z of world.classSkillZones) {
    const progress = 1 - Math.max(0, Math.min(1, z.timer / Math.max(0.05, z.maxTimer)));
    const fade = Math.min(1, z.timer / 0.5);
    ctx.save();
    ctx.translate(z.x, z.y);
    switch (z.kind) {
      case 'convergence_seal':
      case 'pyre_seal':
        drawIncoming(ctx, z, progress);
        break;
      case 'blade_echo':
        drawCut(ctx, z, progress);
        break;
      case 'alchemist_cloud':
        drawPowder(ctx, z, z.color, 0.75 * fade, clock * 0.16);
        drawPowder(ctx, z, z.color, 0.4 * fade, 2 - clock * 0.24);
        drawChalkReach(ctx, z.radius, z.color, 0.6 * fade);
        break;
      case 'stasis_dome':
        drawFence(ctx, z, clock);
        break;
      case 'lime':
        drawPowder(ctx, z, PROP_HEX.linen, 0.95 * fade);
        drawChalkReach(ctx, z.radius, PROP_HEX.linen, 0.55 * fade, 40);
        break;
      case 'beacon': {
        const wave = (clock * 0.8) % 1;
        drawChalkReach(ctx, z.radius, z.color, 0.4 * fade, 44);
        ctx.globalAlpha = (1 - wave) * 0.35 * fade;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(0, 0, z.radius * wave, 0, FULL);
        ctx.stroke();
        break;
      }
      case 'charge':
        drawChalkReach(ctx, z.radius, z.color, 0.45 + progress * 0.4, 32);
        break;
      default:
        break;
    }
    ctx.restore();
  }
}

function drawTool(ctx: Ctx, z: ClassSkillZoneEntity, clock: number): void {
  if (z.kind === 'parapet') {
    const half = PARAPET_TURNS;
    const turn = ((Math.round((((z.angle ?? 0) + Math.PI / 2) / Math.PI) * half) % half) + half) % half;
    const worn = Math.min(3, Math.floor(Math.max((z.accumDamage ?? 0) / TOOL_RULES.parapet.bulletsHeld, 1 - z.timer / z.maxTimer) * 4));
    drawAnchoredShadow(ctx, z.x + 6, z.y + 3, 26 + Math.abs(Math.cos((turn * Math.PI) / half)) * 26, 12, 0, 0.6);
    drawRegionProp(ctx, TOOL_PARAPET, { turn, worn }, `${turn}:${worn}`, z.x, z.y + 4);
  } else if (z.kind === 'beacon') {
    const on = (clock * 2) % 1 < 0.5;
    drawAnchoredShadow(ctx, z.x + 2, z.y + 2, 14, 5, 0, 0.6);
    drawRegionProp(ctx, TOOL_BEACON, { on }, on ? 'on' : 'off', z.x, z.y);
  } else if (z.kind === 'snare') {
    const armed = z.maxTimer - z.timer >= TOOL_RULES.snare.armSec;
    drawAnchoredShadow(ctx, z.x + 1, z.y + 2, 20, 8, 0, 0.5);
    drawRegionProp(ctx, TOOL_SNARE, { armed }, armed ? 'armed' : 'folded', z.x, z.y);
  } else if (z.kind === 'charge') {
    const hour = Math.min(CHARGE_HOURS - 1, Math.floor((1 - z.timer / z.maxTimer) * CHARGE_HOURS));
    drawAnchoredShadow(ctx, z.x + 2, z.y + 2, 17, 6, 0, 0.6);
    drawRegionProp(ctx, TOOL_CHARGE, { hour }, `${hour}`, z.x, z.y);
  }
}

/** The tools stand in the room with everybody else. */
export function appendTradeTools(queue: YSortableItem[], world: World, clock: number): void {
  for (const z of world.classSkillZones) {
    if (z.kind !== 'parapet' && z.kind !== 'beacon' && z.kind !== 'snare' && z.kind !== 'charge') continue;
    queue.push({
      footY: z.kind === 'snare' ? z.y - 20 : z.y + 6,
      subLayer: SORT_SUBLAYER.prop,
      stableId: 9500 + (z.id % 400),
      draw: (ctx) => drawTool(ctx, z, clock),
    });
  }
}

/** The tool of a trade alone at the origin, for a menu. The parapet looks at whoever reads. */
export function drawTradeTool(ctx: Ctx, classId: RpgClassId): void {
  if (classId === 'iron_vanguard') drawPropAlone(ctx, TOOL_PARAPET, { turn: 0, worn: 0 });
  else if (classId === 'sigil_acolyte') drawPropAlone(ctx, TOOL_BEACON, { on: true });
  else if (classId === 'abyss_stalker') drawPropAlone(ctx, TOOL_SNARE, { armed: true });
  else if (classId === 'chrono_warden') drawPropAlone(ctx, TOOL_CHARGE, { hour: 4 });
  else {
    const powder = getPowder(PROP_HEX.linen, 1);
    if (powder) ctx.drawImage(powder, -40, -42, 80, 56);
  }
}
