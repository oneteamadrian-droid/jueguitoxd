/**
 * Paints the machine of the room (`systems/roomMachines.ts`): what is pulled, the load over the floor or on it, the beam,
 * the water that crosses and the gas. Its danger is marked by the collector of the telegraphs, like every other one.
 */
import type { EnemyEntity, Vec2 } from '../../core/types';
import type { World } from '../../core/World';
import type { WorldSectorIR } from '../../core/worldRegion/worldRegionTypes';
import { MACHINE_LABELS, MACHINE_RULES, type RoomMachineKind } from '../../data/roomMachines';
import { FIGURE_HEX, PROP_HEX, PROP_GLOW_HEX, TILE_ACCENT_HEX, UI_ROLE_HEX, YARD_HEX } from '../../data/visualPalette';
import { gasShare, getRoomMachine, isInBeam, isMachineInReach, isSearchlightOn, searchlightAngle, sluiceFront, type ActiveRoomMachine } from '../../systems/roomMachines';
import type { Figure } from '../atlas/figureBodies';
import { enemyTopPx, restingFill } from '../atlas/enemyBodies';
import { drawAnchoredShadow, hashUnitFloat, SORT_SUBLAYER, type YSortableItem } from '../depth/depth25DMetrics';
import type { PropLook } from '../figures/props/propKit';
import { FALLEN_LOAD, GAS_TAP, HANGING_LOAD, LOAD_BRAKE, SEARCHLIGHT, SHIFT_BELL, SLUICE_WHEEL } from '../figures/props/roomMachineProps';
import { inkText } from './drawUtils';
import { drawRegionProp, FOOT_PX } from './regionPropDraw';
import { drawSmokePuff } from './smokePuff';
import type { PooledDynamicLightBuffer } from './dynamicLightPool';
import type { WritePooledLightFn } from './worldRegionLayer';

const LEVERS: Readonly<Record<Exclude<RoomMachineKind, 'searchlight'>, Figure<PropLook>>> = { load: LOAD_BRAKE, sluice: SLUICE_WHEEL, caller: SHIFT_BELL, gas: GAS_TAP };
const LOAD_HEIGHT_PX = 150;
/** Not a blue: the lamp gas of the works, which stains. */
const GAS_HEX = PROP_HEX.lampGas;
const FOAM_HEX = TILE_ACCENT_HEX.frost!;
const LABEL_REACH_PX = 190;

/** 0 up there, 1 on the floor: it waits, slips, and then nothing stops it. */
function fallShare({ run }: ActiveRoomMachine): number {
  if (run.clock < 0) return 0;
  const t = Math.min(1, run.clock / MACHINE_RULES.load.warnSec);
  return t < 0.55 ? t * 0.12 : 0.066 + ((t - 0.55) / 0.45) ** 2 * 0.934;
}

export function appendRoomMachineYSortItems(queue: YSortableItem[], world: World, clock: number): void {
  const m = getRoomMachine(world);
  if (!m) return;
  const { plan, run } = m;
  const { lever, at, kind } = plan;
  const used = run.clock >= 0;
  const footY = lever.y + FOOT_PX;
  queue.push({
    footY,
    subLayer: SORT_SUBLAYER.prop,
    stableId: 760,
    draw: (ctx) => {
      drawAnchoredShadow(ctx, lever.x, footY - 1, 36, 11, 0, 0.62);
      if (kind === 'searchlight') {
        const lit = isSearchlightOn(m);
        const dir = ((Math.round(searchlightAngle(m) / (Math.PI / 4)) % 8) + 8) % 8;
        drawRegionProp(ctx, SEARCHLIGHT, { lit, dir }, `${dir}${lit ? 1 : 0}`, lever.x, footY);
        return;
      }
      const moves = kind === 'caller' && used && !run.over;
      drawRegionProp(ctx, LEVERS[kind], { used: used && !(kind === 'caller' && run.over) }, `${used ? 1 : 0}`, lever.x, footY, moves ? clock * 5 : 0);
    },
  });
  if (isSearchlightOn(m)) for (const e of world.enemies) if (!e.dying && !e.isBoss && isInBeam(m, e)) queue.push(shieldedEyes(e, lever));
  if (kind === 'gas' && used && !run.over) {
    queue.push({ footY: world.room.height, subLayer: SORT_SUBLAYER.overhead, stableId: 764, draw: (ctx) => drawGas(ctx, m, clock) });
  }
  if (kind !== 'load') return;
  if (run.over) {
    queue.push({
      footY: at.y + 26,
      subLayer: SORT_SUBLAYER.solid,
      stableId: 761,
      draw: (ctx) => {
        drawAnchoredShadow(ctx, at.x, at.y + 24, 78, 18, 0, 0.72);
        drawRegionProp(ctx, FALLEN_LOAD, null, '', at.x, at.y + 26);
      },
    });
    return;
  }
  const fall = fallShare(m);
  const y = at.y + 22 - LOAD_HEIGHT_PX * (1 - fall);
  queue.push({
    footY: 2,
    subLayer: SORT_SUBLAYER.rubble,
    stableId: 762,
    draw: (ctx) => drawAnchoredShadow(ctx, at.x, at.y + 12, 46 + fall * 34, 17 + fall * 8, 0, 0.5 + fall * 0.3),
  });
  queue.push({
    footY: at.y + 40,
    subLayer: SORT_SUBLAYER.overhead,
    stableId: 763,
    draw: (ctx) => {
      ctx.save();
      if (!used && world.players.some((p) => Math.abs(p.x - at.x) < 66 && p.y > y - 74 && p.y < y + 26)) ctx.globalAlpha = 0.45;
      drawRegionProp(ctx, HANGING_LOAD, null, '', at.x + (used ? Math.sin(run.clock * 40) * 1.6 * (1 - fall) : Math.sin(clock * 0.6) * 2), y);
      ctx.restore();
    },
  });
}

/** Whoever is caught in the light covers their eyes with an arm. */
function shieldedEyes(e: EnemyEntity, lamp: Vec2): YSortableItem {
  const side = lamp.x < e.x ? -1 : 1;
  const top = e.y - enemyTopPx(e);
  return {
    footY: e.y + e.radius + 1,
    subLayer: SORT_SUBLAYER.prop,
    stableId: 80500 + e.id,
    draw: (ctx) => {
      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      for (const [color, width] of [[FIGURE_HEX.ink, 9], [restingFill(e), 5.6]] as const) {
        ctx.strokeStyle = color;
        ctx.lineWidth = width;
        ctx.beginPath();
        ctx.moveTo(e.x - side * 7, top + 21);
        ctx.lineTo(e.x + side * 12, top + 15);
        ctx.lineTo(e.x - side * 3, top + 7);
        ctx.stroke();
      }
      ctx.restore();
    },
  };
}

/** Under everybody's feet: the beam on the floor, the water and the gas. */
export function drawRoomMachineFloor(ctx: CanvasRenderingContext2D, world: World, sector: WorldSectorIR, clock: number): void {
  const m = getRoomMachine(world);
  if (!m || m.run.over || m.run.clock < 0) return;
  if (isSearchlightOn(m)) {
    drawBeam(ctx, m);
    for (const e of world.enemies) if (!e.dying && isInBeam(m, e)) drawLongShadow(ctx, m.plan.lever, e);
  }
  const front = sluiceFront(m, sector.widthPx);
  if (front !== null) drawWater(ctx, sector, front, m.plan.dir, clock);
}

function drawBeam(ctx: CanvasRenderingContext2D, m: ActiveRoomMachine): void {
  const { lengthPx, halfAngle } = MACHINE_RULES.searchlight;
  const { x, y } = m.plan.lever;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(searchlightAngle(m));
  ctx.globalCompositeOperation = 'lighter';
  const light = ctx.createRadialGradient(0, 0, 20, 0, 0, lengthPx);
  light.addColorStop(0, `${PROP_GLOW_HEX.flameCore}66`);
  light.addColorStop(0.55, `${PROP_GLOW_HEX.flameCore}30`);
  light.addColorStop(1, `${PROP_GLOW_HEX.flameCore}00`);
  ctx.fillStyle = light;
  // Two cones, one inside the other: a lens has a hard heart and a soft edge.
  for (const k of [1, 0.72]) {
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, lengthPx, -halfAngle * k, halfAngle * k);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

/** What the light throws behind whoever stands in it. */
function drawLongShadow(ctx: CanvasRenderingContext2D, lamp: Vec2, e: EnemyEntity): void {
  const a = Math.atan2(e.y - lamp.y, e.x - lamp.x);
  const long = 190;
  ctx.save();
  ctx.translate(e.x, e.y + e.radius * 0.6);
  ctx.rotate(a);
  const dark = ctx.createLinearGradient(0, 0, long, 0);
  dark.addColorStop(0, `${FIGURE_HEX.ink}d0`);
  dark.addColorStop(1, `${FIGURE_HEX.ink}00`);
  ctx.fillStyle = dark;
  ctx.beginPath();
  ctx.moveTo(0, -e.radius * 0.6);
  ctx.lineTo(long, -e.radius * 1.7);
  ctx.lineTo(long, e.radius * 1.7);
  ctx.lineTo(0, e.radius * 0.6);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawWater(ctx: CanvasRenderingContext2D, sector: WorldSectorIR, front: number, dir: 1 | -1, clock: number): void {
  const { tileSize: ts, heightPx, widthPx } = sector;
  const back = MACHINE_RULES.sluice.bandPx * 1.9;
  const edge = (y: number): number => front + (Math.sin(y * 0.021 + clock * 5) * 14 + Math.sin(y * 0.06 - clock * 7) * 6) * dir;
  const [top, bottom] = [ts, heightPx - ts];
  ctx.save();
  ctx.beginPath();
  ctx.rect(ts, top, widthPx - ts * 2, bottom - top);
  ctx.clip();
  const sheet = ctx.createLinearGradient(front, 0, front - back * dir, 0);
  sheet.addColorStop(0, `${YARD_HEX.water}f0`);
  sheet.addColorStop(0.6, `${YARD_HEX.water}b8`);
  sheet.addColorStop(1, `${YARD_HEX.water}00`);
  ctx.fillStyle = sheet;
  ctx.beginPath();
  ctx.moveTo(front - back * dir, top);
  for (let y = top; y <= bottom; y += 16) ctx.lineTo(edge(y), y);
  ctx.lineTo(front - back * dir, bottom);
  ctx.closePath();
  ctx.fill();
  // The crest: broken foam with a ragged back, and the lines the water leaves behind it.
  ctx.fillStyle = FOAM_HEX;
  for (const [deep, alpha, seed] of [[64, 0.2, 51], [40, 0.34, 52], [18, 0.6, 53]] as const) {
    ctx.globalAlpha = alpha;
    ctx.beginPath();
    for (let y = top; y <= bottom; y += 10) ctx.lineTo(edge(y), y);
    for (let y = bottom; y >= top; y -= 10) {
      const torn = hashUnitFloat(seed, Math.floor(y / 10) + Math.floor(clock * 9));
      ctx.lineTo(edge(y) - deep * (0.35 + torn * 0.9) * dir, y);
    }
    ctx.closePath();
    ctx.fill();
  }
  ctx.strokeStyle = FOAM_HEX;
  for (const [dx, width, alpha] of [[-86, 2.4, 0.34], [-130, 1.8, 0.24], [-190, 1.4, 0.16]] as const) {
    ctx.globalAlpha = alpha;
    ctx.lineWidth = width;
    ctx.beginPath();
    for (let y = top; y <= bottom; y += 12) ctx.lineTo(edge(y) + (dx + Math.sin(y * 0.13 + dx) * 4) * dir, y);
    ctx.stroke();
  }
  ctx.fillStyle = FOAM_HEX;
  for (let i = 0; i < 60; i++) {
    const y = top + hashUnitFloat(31, i) * (bottom - top);
    const hop = (clock * 2.2 + hashUnitFloat(32, i)) % 1;
    ctx.globalAlpha = 0.6 * (1 - hop);
    ctx.fillRect(edge(y) + hop * 34 * dir, y - Math.sin(hop * Math.PI) * 18, 3, 3);
  }
  ctx.restore();
}

/** Over everybody: gas hides whoever is inside, and that is the point. */
function drawGas(ctx: CanvasRenderingContext2D, m: ActiveRoomMachine, clock: number): void {
  const share = gasShare(m);
  const { at } = m.plan;
  const { radiusPx, onSec } = MACHINE_RULES.gas;
  const leaving = Math.min(1, Math.max(0, (onSec - m.run.clock) / 2));
  ctx.save();
  for (let i = 0; i < 22; i++) {
    const a = hashUnitFloat(41, i) * Math.PI * 2 + clock * (i % 2 ? 0.05 : -0.04);
    const far = Math.sqrt(hashUnitFloat(42, i)) * radiusPx * 0.86 * share;
    ctx.globalAlpha = 0.85 * share * leaving;
    drawSmokePuff(ctx, at.x + Math.cos(a) * far, at.y + Math.sin(a) * far * 0.86, 52 + hashUnitFloat(43, i) * 40, GAS_HEX, i, 1);
  }
  ctx.restore();
}

/** Name and key, only when somebody is near. */
export function drawRoomMachineName(ctx: CanvasRenderingContext2D, world: World): void {
  const m = getRoomMachine(world);
  if (!m || m.run.clock >= 0) return;
  const { lever, kind } = m.plan;
  const local = world.getLocalPlayer();
  const d = Math.hypot(local.x - lever.x, local.y - lever.y);
  if (d > LABEL_REACH_PX) return;
  const near = isMachineInReach(m.plan, local);
  ctx.fillStyle = UI_ROLE_HEX;
  ctx.globalAlpha = near ? 1 : 0.7;
  // Against the wall of the north there is no screen left over it.
  const [dx, dy] = lever.y < 220 ? [100, -34] : [0, -90];
  inkText(ctx, near ? `[E] ${MACHINE_LABELS[kind].use}` : MACHINE_LABELS[kind].name, lever.x + dx, lever.y + dy);
  ctx.globalAlpha = 1;
}

/** A searchlight lights what it looks at: a few pools of light along the beam. */
export function injectRoomMachineLights(world: World, pool: PooledDynamicLightBuffer, writeLight: WritePooledLightFn): void {
  const m = getRoomMachine(world);
  if (!m || !isSearchlightOn(m)) return;
  const a = searchlightAngle(m);
  const { lever } = m.plan;
  for (const [d, r] of [[60, 120], [210, 190], [430, 260]] as const) {
    writeLight(pool, lever.x + Math.cos(a) * d, lever.y + Math.sin(a) * d, r, PROP_GLOW_HEX.flameCore, 0.3, 61, 'brazier');
  }
}
